-- SpinRoll UF: automatisk gallring enligt integritetspolicyn. Körs dagligen.
begin;

-- Räkenskapsårets slutdatum styr när bokföringsunderlag får raderas.
-- Så länge värdet är null raderas inga ordrar, bara kontakt- och leveransuppgifter.
create table public.retention_settings (
    id boolean primary key default true check (id),
    fiscal_year_end date
);
insert into public.retention_settings default values;
alter table public.retention_settings enable row level security;
revoke all on public.retention_settings from public, anon, authenticated;
grant all on public.retention_settings to service_role;

-- Leveranstidpunkten behövs för "3 år efter leverans".
alter table public.orders add column shipped_at timestamptz;
update public.orders set shipped_at = updated_at where fulfillment_status = 'shipped';

create function public.set_order_shipped_at()
returns trigger language plpgsql set search_path = '' as $$
begin
    if new.fulfillment_status = 'shipped' and new.shipped_at is null then
        new.shipped_at := now();
    end if;
    return new;
end $$;
create trigger orders_set_shipped_at
    before insert or update on public.orders
    for each row execute function public.set_order_shipped_at();

create function public.purge_expired_personal_data()
returns void language plpgsql security definer set search_path = '' as $$
declare v_end date; v_orders uuid[]; v_res uuid[];
begin
    -- 1. Reservationer som aldrig blev en order: högst 12 månader.
    select coalesce(array_agg(r.id), '{}') into v_res
    from public.storefront_stock_reservations r
    where r.created_at < now() - interval '12 months' + interval '2 days'
      and r.status = 'released'
      and not exists (select 1 from public.orders o
          where o.stripe_checkout_session_id = r.stripe_checkout_session_id);
    delete from public.storefront_stock_reservation_lines where reservation_id = any(v_res);
    delete from public.storefront_stock_reservations where id = any(v_res);

    -- 2. Tre år efter leverans (annars efter köpet): ta bort det som inte
    --    behövs för bokföringen. Namn, belopp, datum och referenser sparas.
    update public.orders set
        customer_email = null, shipping_name = null,
        shipping_address_line1 = null, shipping_address_line2 = null,
        shipping_postal_code = null, shipping_city = null,
        shipping_country = null
    where coalesce(shipped_at, created_at) < now() - interval '3 years'
      and fulfillment_status in ('shipped', 'cancelled')
      and coalesce(customer_email, shipping_name, shipping_address_line1,
           shipping_address_line2, shipping_postal_code, shipping_city,
           shipping_country) is not null;

    -- 3. Efter sjunde året efter räkenskapsårets slut: radera hela ordern.
    select fiscal_year_end into v_end from public.retention_settings;
    if v_end is null or current_date <= make_date(extract(year from v_end)::int + 7, 12, 31) then
        return;
    end if;
    select coalesce(array_agg(id), '{}') into v_orders from public.orders
    where created_at < v_end + 1
      and coalesce(shipped_at, created_at) < now() - interval '3 years';
    select coalesce(array_agg(r.id), '{}') into v_res
    from public.storefront_stock_reservations r
    join public.orders o on o.stripe_checkout_session_id = r.stripe_checkout_session_id
    where o.id = any(v_orders);
    delete from public.order_delivery_cost_allocations where order_id = any(v_orders);
    delete from public.order_stock_location_changes where order_id = any(v_orders);
    delete from public.storefront_stock_reservation_lines where reservation_id = any(v_res);
    delete from public.storefront_stock_reservations where id = any(v_res);
    delete from public.orders where id = any(v_orders); -- order_items följer med
end $$;
revoke all on function public.purge_expired_personal_data() from public, anon, authenticated;
grant execute on function public.purge_expired_personal_data() to service_role;

create extension if not exists pg_cron;
select cron.schedule('spinroll-gallring', '15 3 * * *',
    'select public.purge_expired_personal_data()');

commit;
