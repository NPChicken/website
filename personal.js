// SpinRoll UF – publik Supabase-nyckel. Inga hemliga nycklar får användas här.
// Riktig åtkomstkontroll för framtida data måste ske med RLS/serverkontroller.
import { createClient } from "./vendor/supabase-2.120.0.js";
import "./news-richtext.js";
import { initNewsletter } from "./newsletter/editor.js?v=20261212-button";

const SUPABASE_URL = "https://bevemgjmcdkcbtsxezsa.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_oOX7KHJwEIGkdiy9ZwMsgw_UlMpW6fA";
// Default to tab storage; persistent login requires an explicit choice.
const staffSessionKey = "spinroll-staff-session";
const rememberKey = "spinroll-staff-remember";
const legacyRememberKey = "spinroll-staff-remember-until";
const recoveryEntry = new URLSearchParams(location.search).get("recovery") === "1" || new URLSearchParams(location.hash.slice(1)).get("type") === "recovery";
let rememberStaff = false;
try {
    localStorage.removeItem("sb-bevemgjmcdkcbtsxezsa-auth-token");
    const legacyValid = Number(localStorage.getItem(legacyRememberKey)) > Date.now();
    rememberStaff = !recoveryEntry && !!localStorage.getItem(staffSessionKey) && (localStorage.getItem(rememberKey) === "1" || legacyValid);
    if (rememberStaff) {
        localStorage.setItem(rememberKey,"1");
        sessionStorage.removeItem(staffSessionKey);
    } else {
        localStorage.removeItem(staffSessionKey);
        localStorage.removeItem(rememberKey);
    }
    localStorage.removeItem(legacyRememberKey);
} catch {}
function clearPersistentStaffSession() {
    rememberStaff = false;
    try { localStorage.removeItem(staffSessionKey); localStorage.removeItem(rememberKey); localStorage.removeItem(legacyRememberKey); } catch {}
}
const staffStorage = {
    getItem(key) {
        try {
            if (rememberStaff && key === staffSessionKey) return localStorage.getItem(key);
            return sessionStorage.getItem(key);
        } catch { return null; }
    },
    setItem(key, value) {
        if (key === staffSessionKey && rememberStaff) {
            try {
                localStorage.setItem(rememberKey,"1");
                localStorage.setItem(key,value);
                sessionStorage.removeItem(key);
                return;
            } catch { clearPersistentStaffSession(); }
        }
        try { sessionStorage.setItem(key,value); } catch {}
    },
    removeItem(key) {
        if (key === staffSessionKey) clearPersistentStaffSession();
        try { sessionStorage.removeItem(key); } catch {}
    }
};
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {auth:{storage:staffStorage,storageKey:staffSessionKey,persistSession:true,autoRefreshToken:true}});

// Supabase Auth identifierar användaren, men medlemskap och orderåtkomst
// kontrolleras av RLS i databasen. Ingen lista med mejladresser i klientkoden.
async function getActiveStaffMembership(userId) {
    const { data, error } = await supabase
        .from("staff_members")
        .select("role, active")
        .eq("user_id", userId)
        .eq("active", true)
        .maybeSingle();
    if (error) throw error;
    return data;
}

const $ = id => document.getElementById(id);
const views = ["login-view", "forgot-view", "recovery-view"];
// En återställningslänk har en egen URL så att initial inloggningshändelse
// aldrig får ta över och öppna personalpanelen av misstag.
const recoveryRedirectUrl = new URL("personal.html?recovery=1", window.location.origin).href;
const recoveryIntent = new URLSearchParams(window.location.search).get("recovery") === "1" ||
    new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";
let recoveryMode = recoveryIntent;
let recoveryVerified = false;
let renderSequence = 0;

function clearRecoveryUrl() {
    const url = new URL(window.location.href);
    url.searchParams.delete("recovery");
    url.hash = "";
    window.history.replaceState(null, "", url.pathname + url.search);
}

function showMessage(message = "", kind = "error") {
    const node = $("auth-message");
    node.textContent = message;
    node.className = "form-message " + (kind === "success" ? "is-success" : "is-error");
    node.hidden = !message;
}

function showAuthView(id) {
    newsletterEditor.clear();
    staffNewsToken++;
    staffNewsArticles = [];
    resetNewsForm();
    $("staff-news-list").replaceChildren();
    staffCalendarLoadToken++;
    staffCalendarEvents = [];
    calendarResetForm();
    $("staff-calendar-list").replaceChildren();
    stockFetchSequence++;
    stockItems = [];
    stockLocations = [];
    stockLevels = [];
    stockIncoming = [];
    catalogPrices = [];
    $("tile-stock-overview").replaceChildren();
    $("tile-stock-overview").appendChild(element("span", "tile-stock-placeholder", "Hämtar lagersaldon…"));
    $("stock-count").textContent = "Laddar…";
    $("stock-prices-list").replaceChildren();
    $("stock-list").replaceChildren();
    $("incoming-list").replaceChildren();
    $("received-list").replaceChildren();
    $("stock-locations-list").replaceChildren();
    $("stock-summary").replaceChildren();
    orderFetchSequence++;
    cachedOrders = [];
    orderCostSelections = [];
    orderCostFeatureAvailable = false;
    analyticsSequence++;
    analyticsProductRows = [];
    analyticsDailyRows = [];
    analyticsPosts = [];
    analyticsSocialStatus = [];
    $("analytics-chart").replaceChildren();
    $("analytics-products").replaceChildren();
    $("analytics-posts-list").replaceChildren();
    $("tile-order-overview").replaceChildren();
    $("tile-order-overview").appendChild(element("span", "tile-stock-placeholder", "Hämtar beställningar…"));
    $("order-count").textContent = "Laddar…";
    $("auth-layout").hidden = false;
    $("staff-dashboard").hidden = true;
    $("auth-loading").hidden = true;
    views.forEach(view => { $(view).hidden = view !== id; });
    showMessage();
}

function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = String(text);
    return node;
}

function kronor(ore, currency = "sek") {
    try {
        return new Intl.NumberFormat("sv-SE", {
            style: "currency", currency: String(currency).toUpperCase(),
            maximumFractionDigits: 2
        }).format((Number(ore) || 0) / 100);
    } catch {
        return String(ore) + " öre";
    }
}

function safeDate(date) {
    if (!date) return "Okänt datum";
    return new Intl.DateTimeFormat("sv-SE", {
        dateStyle: "medium", timeStyle: "short"
    }).format(new Date(date));
}

const STATUS_LABELS = { new: "Ny", packing: "Packad", shipped: "Skickad", cancelled: "Avbruten" };
let cachedOrders = [];
let orderStockAllocations = [];
let orderCostSelections = [];
let orderCostFeatureAvailable = false;
let orderLocationsFeatureAvailable = false;
let activeOrderFilter = "all";
let orderFetchSequence = 0;

function orderNotice(message, isError = false) {
    const node = $("order-action-message");
    node.textContent = message;
    node.className = "order-action-message" + (isError ? " is-error" : "");
    node.hidden = !message;
}

function buildOrderCard(order) {
    const card = element("article", "order-card");
    const heading = element("div", "order-card-top");
    const summary = element("div", "order-summary");
    const id = element("strong", "order-reference", "Order · " +
        String(order.stripe_checkout_session_id).slice(-10).toUpperCase());
    const date = element("span", "order-date", safeDate(order.stripe_created_at || order.created_at));
    summary.append(id, date);

    const meta = element("div", "order-meta");
    const name = element("strong", "", order.customer_name || "Namn saknas");
    const amount = element("strong", "order-amount", kronor(order.amount_total, order.currency));
    meta.append(name, amount);
    const statusBadge = element("span", "fulfillment-badge status-" + order.fulfillment_status,
        STATUS_LABELS[order.fulfillment_status] || order.fulfillment_status);
    meta.append(statusBadge);
    heading.append(summary, meta);

    const details = element("details", "order-details");
    const toggle = element("summary", "", "Visa kunduppgifter och hantera order");
    const content = element("div", "order-detail-content");
    const emailRow = element("p", "", "E-post: ");
    if (order.customer_email) {
        const mail = element("a", "", order.customer_email);
        mail.href = "mailto:" + order.customer_email;
        emailRow.appendChild(mail);
    } else {
        emailRow.appendChild(document.createTextNode("Saknas"));
    }
    const status = element("p", "", "Betalning: " +
        (order.payment_status === "paid" ? "Betald" : order.payment_status) +
        " · Leverans: " + (STATUS_LABELS[order.fulfillment_status] || order.fulfillment_status));
    const shipping = [
        order.shipping_name, order.shipping_address_line1,
        order.shipping_address_line2,
        [order.shipping_postal_code, order.shipping_city].filter(Boolean).join(" "),
        order.shipping_country
    ].filter(Boolean).join(", ");
    const shippingRow = element("p", "", "Leveransadress: " + (shipping || "Ej angiven av kassan"));
    const products = element("ul", "order-products");
    for (const item of order.order_items || []) {
        products.appendChild(element("li", "",
            (item.quantity || 1) + " × " + item.product_name +
            " · " + kronor(item.unit_amount, item.currency) + "/st"));
    }
    content.append(emailRow, shippingRow, status, products);

    // Platslösa reservationer spärrar bara global tillgänglighet.
    // Fysiska lagerplatser påverkas först när personal väljer plockplats.
    if (order.payment_status === "paid" && order.stripe_mode === "test" &&
        orderLocationsFeatureAvailable) {
        const allocations = orderStockAllocations.filter(row => row.order_id === order.id);
        if (allocations.length) {
            const total = allocations.reduce((sum, row) => sum + row.quantity, 0);
            const isAllocated = allocations.every(row => row.allocated);
            const section = element("div", "order-location-controls");
            section.appendChild(element("strong", "", "Lagerplats för order"));
            const description = isAllocated
                ? (order.fulfillment_status === "shipped"
                    ? "Skickad – slutligt uttag från: "
                    : "Packad – uttaget från: ") + allocations.map(row =>
                    stockName(row.location_id, stockLocations) + " (" + row.quantity + " st)").join(", ")
                : allocations[0].location_id
                    ? "Planerat från: " + stockName(allocations[0].location_id, stockLocations) +
                      " · " + total + " exemplar reserverade centralt. Inget lageravdrag ännu."
                    : total + " exemplar reserverade centralt – välj lagerplats innan packning.";
            section.appendChild(element("p", "order-location-current", description));
            if (order.fulfillment_status === "new" && !isAllocated) {
                const label = element("label", "", "Välj lagerplats för " + total + " exemplar");
                const select = element("select", "order-location-select");
                select.id = "order-location-" + order.id;
                label.htmlFor = select.id;
                const blank = element("option", "", "Välj lagerplats…");
                blank.value = "";
                select.appendChild(blank);
                const itemId = allocations[0].item_id;
                for (const location of stockLocations.filter(loc => !loc.archived_at)) {
                    const physical = stockLevels.find(row =>
                        row.item_id === itemId && row.location_id === location.id)?.quantity ?? 0;
                    const eligible = physical >= total;
                    const opt = element("option", "",
                        location.name + " · " + physical + " fysiska exemplar" +
                        (eligible ? "" : " (för få)"));
                    opt.value = location.id;
                    opt.disabled = !eligible;
                    select.appendChild(opt);
                }
                const current = allocations[0].location_id || "";
                select.value = current;
                const save = element("button", "save-order-status", "Spara lagerplats");
                save.type = "button";
                const updateSave = () => {
                    save.disabled = !select.value || select.value === current;
                };
                select.addEventListener("change", updateSave);
                updateSave();
                save.addEventListener("click", async () => {
                    if (save.disabled) return;
                    select.disabled = true;
                    save.disabled = true;
                    save.textContent = "Sparar…";
                    orderNotice();
                    try {
                        const { error } = await supabase.rpc("assign_paid_order_stock_location", {
                            p_order_id: order.id,
                            p_location_id: select.value
                        });
                        if (error) throw error;
                        await loadStock();
                        await loadOrders({ keepNotice: true });
                        orderNotice("Lagerplatsen har sparats. Det fysiska lagret ändras först när ordern markeras Packad.");
                    } catch (error) {
                        orderNotice("Kunde inte välja lagerplats: " +
                            (error.message || "Okänt fel") + ". Uppdatera sidan och försök igen.", true);
                        console.error("Order stock assignment failed:", error);
                        select.disabled = false;
                        save.textContent = "Spara lagerplats";
                        updateSave();
                    }
                });
                section.append(label, select, save);
            } else {
                section.appendChild(element("p", "stock-muted",
                    isAllocated ? "Varorna är redan uttagna ur det fysiska lagret." : "Lagerplatsen kan inte ändras efter att ordern packats."));
            }
            if (order.fulfillment_status === "new" && !isAllocated &&
                allocations[0].location_id && orderCostFeatureAvailable) {
                const batchInfo = element("div", "order-batch-picker");
                batchInfo.appendChild(element("strong", "", "Vilken leverans kommer exemplaren från?"));
                const explanation = element("p", "stock-muted",
                    "Välj exakt inköpsparti för korrekt vinstberäkning. Olika leveranser kan ha olika styckkostnad.");
                const selected = orderCostSelections.find(entry => entry.order_id === order.id);
                const batchSelect = element("select", "order-location-select");
                batchSelect.id = "order-batch-" + order.id;
                const batchLabel = element("label", "", "Inköpsparti");
                batchLabel.htmlFor = batchSelect.id;
                const blank = element("option", "", "Inget parti valt – kostnad okänd");
                blank.value = "";
                batchSelect.appendChild(blank);
                const candidates = stockIncoming.filter(delivery =>
                    delivery.status === "received" &&
                    delivery.total_cost_ore !== null &&
                    Number.isFinite(Number(delivery.total_cost_ore)) &&
                    delivery.item_id === allocations[0].item_id &&
                    delivery.location_id === allocations[0].location_id);
                for (const delivery of candidates) {
                    const option = element("option", "",
                        (delivery.is_test ? "TEST · " : "") + (delivery.supplier || "Leverans") + " · " + delivery.quantity +
                        " st · " + kronor(delivery.total_cost_ore / delivery.quantity) + "/st" +
                        (delivery.received_at ? " · " + safeDate(delivery.received_at) : ""));
                    option.value = delivery.id;
                    batchSelect.appendChild(option);
                }
                batchSelect.value = selected?.selected_delivery_id || "";
                const batchSave = element("button", "save-order-status", "Spara inköpsparti");
                batchSave.type = "button";
                batchSave.disabled = !batchSelect.value ||
                    batchSelect.value === selected?.selected_delivery_id;
                batchSelect.addEventListener("change", () => {
                    batchSave.disabled = !batchSelect.value ||
                        batchSelect.value === selected?.selected_delivery_id;
                });
                batchSave.addEventListener("click", async () => {
                    if (batchSave.disabled) return;
                    batchSave.disabled = true;
                    batchSelect.disabled = true;
                    try {
                        const { error } = await supabase.rpc("select_order_cost_delivery", {
                            p_order_id: order.id,
                            p_delivery_id: batchSelect.value
                        });
                        if (error) throw error;
                        await loadOrders({ keepNotice: true });
                        orderNotice("Inköpspartiet är sparat. Exakt styckkostnad bokförs när ordern markeras Packad.");
                    } catch (error) {
                        orderNotice("Inköpsparti kunde inte väljas: " +
                            (error.message || "Okänt fel"), true);
                        batchSelect.disabled = false;
                        batchSave.disabled = false;
                    }
                });
                batchInfo.append(explanation,batchLabel,batchSelect,batchSave);
                section.appendChild(batchInfo);
            }
            content.appendChild(section);
        }
    }

    // Skrivning görs enbart med en autentiserad RPC med behörighetskontroll i databasen.
    if (order.payment_status === "paid" && order.stripe_mode === "test" &&
        ["new", "packing"].includes(order.fulfillment_status)) {
        const controls = element("div", "order-status-controls");
        const label = element("label", "", "Ändra leveransstatus");
        const select = element("select", "order-status-select");
        const selectId = "order-status-" + order.id;
        select.id = selectId;
        label.htmlFor = selectId;
        for (const [value, text] of (order.fulfillment_status === "new"
            ? [["new", "Ny"], ["packing", "Packad"]]
            : [["packing", "Packad"], ["shipped", "Skickad"]])) {
            const option = element("option", "", text);
            option.value = value;
            option.selected = value === order.fulfillment_status;
            select.appendChild(option);
        }
        const save = element("button", "save-order-status", "Spara status");
        save.type = "button";
        save.disabled = true;
        select.addEventListener("change", () => {
            save.disabled = select.value === order.fulfillment_status;
        });
        save.addEventListener("click", async () => {
            if (save.disabled || select.value === order.fulfillment_status) return;
            const nextStatus = select.value;
            select.disabled = true;
            save.disabled = true;
            save.textContent = "Sparar…";
            orderNotice();
            try {
                const { error } = await supabase.rpc("set_order_fulfillment_status", {
                    p_order_id: order.id,
                    p_new_status: nextStatus,
                    p_expected_status: order.fulfillment_status
                });
                if (error) throw error;
                await loadStock();
                await loadOrders({ keepNotice: true });
                orderNotice("Orderns status har ändrats till " + STATUS_LABELS[nextStatus] +
                    (nextStatus === "packing" ? ". Lagret har nu dragits från vald lagerplats." : "."));
            } catch (error) {
                orderNotice("Status kunde inte sparas: " + (error.message || "Okänt fel") +
                    ". Kontrollera att lagerplats är vald och att SQL-migrationen är installerad.", true);
                console.error("Could not update fulfillment status:", error.message);
                select.disabled = false;
                save.disabled = select.value === order.fulfillment_status;
                save.textContent = "Spara status";
            }
        });
        controls.append(label, select, save);
        content.appendChild(controls);
    }

    details.append(toggle, content);
    card.append(heading, details);
    return card;
}

function renderDashboardOrderOverview() {
    const overview = $("tile-order-overview");
    overview.replaceChildren();

    // Samma högst 50 testordrar som visas under "Senaste beställningarna".
    const newOrders = cachedOrders.filter(order =>
        order.payment_status === "paid" && order.fulfillment_status === "new");
    const packing = cachedOrders.filter(order =>
        order.payment_status === "paid" && order.fulfillment_status === "packing").length;

    const metrics = element("div", "tile-stock-metrics");
    for (const [label, value] of [["Nya", newOrders.length], ["Packade", packing]]) {
        const metric = element("div", "tile-stock-metric");
        metric.append(element("strong", "", value), element("span", "", label));
        metrics.appendChild(metric);
    }
    overview.appendChild(metrics);

    if (!newOrders.length) {
        overview.appendChild(element("span", "tile-stock-placeholder", "Inga nya beställningar just nu."));
        return;
    }

    const list = element("div", "tile-stock-rows");
    for (const order of newOrders.slice(0, 3)) {
        const entry = element("div", "tile-order-entry");
        const row = element("div", "tile-stock-row");
        const shortRef = String(order.stripe_checkout_session_id || "").slice(-8).toUpperCase();
        row.append(
            element("span", "tile-stock-item-name", order.customer_name || "Order " + shortRef),
            element("strong", "", kronor(order.amount_total, order.currency))
        );
        const productNames = (order.order_items || []).map(item =>
            (item.quantity || 1) + " × " + item.product_name).join(", ");
        const details = element("span", "tile-order-meta",
            (productNames || "Produkter ej angivna") + " · " +
            safeDate(order.stripe_created_at || order.created_at));
        entry.append(row, details);
        list.appendChild(entry);
    }
    overview.appendChild(list);
    if (newOrders.length > 3) {
        overview.appendChild(element("span", "tile-stock-more",
            "+" + (newOrders.length - 3) + " nya beställningar längre ned"));
    }
    if (cachedOrders.length === 50) {
        overview.appendChild(element("span", "tile-stock-more",
            "Visar endast de 50 senaste testordrarna."));
    }
}

function renderOrderList() {
    const counts = { all: cachedOrders.length, new: 0, packing: 0, shipped: 0 };
    cachedOrders.forEach(order => {
        if (Object.hasOwn(counts, order.fulfillment_status)) {
            counts[order.fulfillment_status] += 1;
        }
    });
    for (const button of document.querySelectorAll("[data-order-filter]")) {
        const selected = button.dataset.orderFilter === activeOrderFilter;
        button.classList.toggle("is-active", selected);
        button.setAttribute("aria-pressed", String(selected));
    }
    for (const count of document.querySelectorAll("[data-count-for]")) {
        count.textContent = String(counts[count.dataset.countFor] ?? 0);
    }
    $("order-count").textContent = cachedOrders.length +
        (cachedOrders.length === 50 ? "+ ordrar" : " ordrar");
    renderDashboardOrderOverview();

    const visible = activeOrderFilter === "all"
        ? cachedOrders
        : cachedOrders.filter(order => order.fulfillment_status === activeOrderFilter);
    const message = $("orders-message");
    $("orders-list").replaceChildren();
    if (!visible.length) {
        message.hidden = false;
        message.textContent = cachedOrders.length
            ? "Inga beställningar har den valda statusen."
            : "Inga testordrar än. När en testbetalning görs visas den här.";
        return;
    }
    message.hidden = true;
    const fragment = document.createDocumentFragment();
    visible.forEach(order => fragment.appendChild(buildOrderCard(order)));
    $("orders-list").appendChild(fragment);
}

async function loadOrders({ keepNotice = false } = {}) {
    const seq = ++orderFetchSequence;
    const button = $("refresh-orders");
    const message = $("orders-message");
    button.disabled = true;
    if (!keepNotice) orderNotice();
    message.hidden = false;
    message.textContent = "Hämtar beställningar…";
    $("orders-list").replaceChildren();
    try {
        const { data, error } = await supabase.from("orders")
            .select("id, stripe_checkout_session_id, stripe_created_at, created_at, customer_name, customer_email, shipping_name, shipping_address_line1, shipping_address_line2, shipping_postal_code, shipping_city, shipping_country, amount_total, currency, payment_status, fulfillment_status, stripe_mode, order_items (product_name, quantity, unit_amount, currency)")
            .eq("stripe_mode", "test")
            .order("created_at", { ascending: false })
            .range(0, 49);
        if (error) throw error;
        if (seq !== orderFetchSequence || $("staff-dashboard").hidden) return;
        cachedOrders = data || [];
        // Treat missing RPC as a migration not yet installed, not as empty data.
        // Never show an editable allocation based on incomplete information.
        const allocations = await supabase.rpc("list_paid_order_stock_allocations");
        if (seq !== orderFetchSequence || $("staff-dashboard").hidden) return;
        orderLocationsFeatureAvailable = !allocations.error;
        orderStockAllocations = allocations.error ? [] : (allocations.data || []);
        if (allocations.error) {
            console.warn("Order stock locations unavailable (migration missing?):", allocations.error.message);
        }
        const batches = await supabase.rpc("list_order_cost_selections");
        if (seq !== orderFetchSequence || $("staff-dashboard").hidden) return;
        orderCostFeatureAvailable = !batches.error;
        orderCostSelections = batches.error ? [] : (batches.data || []);
        renderOrderList();
    } catch (error) {
        if (seq !== orderFetchSequence) return;
        message.textContent = "Kunde inte hämta beställningar. Kontrollera behörigheten och försök igen.";
        $("order-count").textContent = "Ej tillgängligt";
        $("tile-order-overview").replaceChildren();
        $("tile-order-overview").appendChild(element("span", "tile-stock-placeholder",
            "Orderöversikten kunde inte hämtas."));
        console.error("Order list request failed:", error.message);
    } finally {
        if (seq === orderFetchSequence) button.disabled = false;
    }
}

$("refresh-orders").addEventListener("click", () => { void loadOrders(); });
document.querySelectorAll("[data-order-filter]").forEach(button => {
    button.addEventListener("click", () => {
        activeOrderFilter = button.dataset.orderFilter;
        renderOrderList();
    });
});

// Lagerhantering: klienten kan endast läsa RLS-skyddade tabeller och anropa
// begränsade RPC-funktioner för ändringar. Ingen direkt INSERT/UPDATE från webbläsaren.
let stockItems = [];
let stockLocations = [];
let stockLevels = [];
let stockIncoming = [];
let catalogPrices = [];
let stockFetchSequence = 0;

function stockMessage(message, error = false) {
    const node = $("stock-message");
    node.textContent = message;
    node.classList.toggle("is-error", error);
    node.hidden = !message;
}

function stockOptionList(id, entries, placeholder) {
    const select = $(id);
    const previous = select.value;
    select.replaceChildren();
    const blank = element("option", "", placeholder);
    blank.value = "";
    select.appendChild(blank);
    for (const entry of entries) {
        const opt = element("option", "", entry.name);
        opt.value = entry.id;
        select.appendChild(opt);
    }
    if (entries.some(e => e.id === previous)) select.value = previous;
}

function stockName(id, list) {
    return list.find(entry => entry.id === id)?.name || "Okänd";
}

// Ta bort från det aktiva lagret genom arkivering. Historiska leveranser behålls.
async function archiveStockEntry(kind, entry, button) {
    const isItem = kind === "item";
    const description = isItem ? "artikeln" : "lagerplatsen";
    if (!window.confirm("Vill du ta bort " + description + ' "' + entry.name +
        '"? Historiken sparas. Saldo måste vara 0 och inga leveranser får vänta.')) return;

    button.disabled = true;
    const oldLabel = button.textContent;
    button.textContent = "Tar bort…";
    stockMessage();
    try {
        const { error } = await supabase.rpc(isItem ? "archive_stock_item" : "archive_stock_location",
            isItem ? { p_item_id: entry.id } : { p_location_id: entry.id });
        if (error) throw error;
        await loadStock();
        stockMessage((isItem ? "Artikeln" : "Lagerplatsen") + " har tagits bort från det aktiva lagret.");
    } catch (error) {
        stockMessage("Kunde inte ta bort " + description + ": " + (error.message || "Okänt fel"), true);
        console.error("Archive stock failed:", error.message);
        button.disabled = false;
        button.textContent = oldLabel;
    }
}

function stockArchiveButton(kind, entry, reason = "") {
    const button = element("button", "stock-archive-button",
        kind === "item" ? "Ta bort artikel" : "Ta bort lagerplats");
    button.type = "button";
    if (reason) {
        button.disabled = true;
        button.title = reason;
    } else {
        button.addEventListener("click", () => { void archiveStockEntry(kind, entry, button); });
    }
    return button;
}

// Butikspriser – visas i personalpanelen och lagras med personalbehörighet.
// Kassans Stripe Worker måste hämta effective_price_ore på serversidan.
function priceToInput(ore) {
    return ore == null ? "" : (ore / 100).toFixed(2);
}

function inputToOre(value) {
    const text = String(value).trim().replace(",", ".");
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(text)) return null;
    const [whole, fractional = ""] = text.split(".");
    return Number(whole) * 100 + Number(fractional.padEnd(2, "0"));
}

function renderCatalogPriceForms() {
    const list = $("stock-prices-list");
    list.replaceChildren();
    const active = stockItems.filter(x => !x.archived_at);
    if (!active.length) {
        list.appendChild(element("p", "stock-muted", "Skapa först en artikel i lagret."));
        return;
    }
    for (const item of active) {
        const saved = catalogPrices.find(p => p.item_id === item.id);
        const form = element("form", "stock-price-form");
        const heading = element("h4", "", item.name);
        const info = element("p", "stock-muted", item.sku
            ? "Artikelnummer: " + item.sku : "Inget artikelnummer");
        const label = (input, text) => {
            const l = element("label", "", text);
            l.htmlFor = input.id;
            return l;
        };
        const regular = element("input");
        regular.id = "regular-price-" + item.id;
        regular.type = "number";
        regular.step = "0.01";
        regular.min = "0.01";
        regular.max = "1000000";
        regular.required = true;
        regular.value = priceToInput(saved?.regular_price_ore);
        regular.placeholder = "249,00";

        const sale = element("input");
        sale.id = "sale-price-" + item.id;
        sale.type = "number";
        sale.step = "0.01";
        sale.min = "0.01";
        sale.max = "1000000";
        sale.value = priceToInput(saved?.sale_price_ore);
        sale.placeholder = "199,00 (valfritt)";

        // Svensk datumordning oavsett webbläsarens regionala inställningar.
        const until = element("input");
        until.id = "sale-until-" + item.id;
        until.type = "text";
        until.inputMode = "numeric";
        until.placeholder = "ÅÅÅÅ-MM-DD";
        until.maxLength = 10;
        until.pattern = "[0-9]{4}-[0-9]{2}-[0-9]{2}";

        const untilTime = element("input");
        untilTime.id = "sale-until-time-" + item.id;
        untilTime.type = "text";
        untilTime.inputMode = "numeric";
        untilTime.placeholder = "HH:MM";
        untilTime.maxLength = 5;
        untilTime.pattern = "[0-9]{2}:[0-9]{2}";
        if (saved?.sale_ends_at) {
            const end = new Date(saved.sale_ends_at);
            const local = new Date(end.getTime() - end.getTimezoneOffset() * 60000);
            const [date, time] = local.toISOString().slice(0, 16).split("T");
            until.value = date;
            untilTime.value = time;
        }

        const key = element("select");
        key.id = "storefront-key-" + item.id;
        for (const [value, title] of [
            ["", "Ingen webbkoppling"],
            ["website", "website – hemsidan och kassan"]
        ]) {
            const option = element("option", "", title);
            option.value = value;
            key.appendChild(option);
        }
        // Acceptera också tidigare inställningar innan SQL-migrationen körts.
        key.value = saved?.storefront_key === "exile" ? "website" : (saved?.storefront_key || "");

        const fields = element("div", "stock-price-fields");
        const field = (node, title) => {
            const wrapper = element("div", "stock-price-field");
            wrapper.append(label(node, title), node);
            fields.appendChild(wrapper);
        };
        field(regular, "Ordinarie pris (kr)");
        field(sale, "Kampanjpris (kr)");
        field(until, "Kampanjen slutar – datum (ÅÅÅÅ-MM-DD)");
        field(untilTime, "Kampanjen slutar – klockslag (HH:MM)");
        field(key, "Website (butikskoppling)");
        const hint = element("p", "stock-muted",
            "Kampanjpris och slutdatum ska fyllas i tillsammans. Lämna båda tomma för att ta bort kampanjen. " +
            "Välj website för artikeln som ska styra priset på startsidan, Exile-sidan, i kundvagnen och Stripe-kassan.");
        const status = element("p", "stock-cost", saved?.sale_price_ore && saved?.sale_ends_at &&
            new Date(saved.sale_ends_at) > new Date()
            ? "Aktuellt pris: " + kronor(saved.sale_price_ore)
            : saved ? "Aktuellt pris: " + kronor(saved.regular_price_ore)
                : "Inget pris registrerat");
        const save = element("button", "stock-submit", "Spara pris");
        save.type = "submit";
        const feedback = element("p", "stock-muted");
        feedback.setAttribute("role", "status");
        feedback.setAttribute("aria-live", "polite");
        form.append(heading, info, fields, hint, status, save, feedback);
        form.addEventListener("submit", async event => {
            event.preventDefault();
            const regularOre = inputToOre(regular.value);
            const saleOre = sale.value.trim() ? inputToOre(sale.value) : null;
            const hasDate = until.value.trim() !== "";
            const hasTime = untilTime.value.trim() !== "";
            const datetime = hasDate && hasTime ? until.value.trim() + "T" + untilTime.value.trim() : "";
            const saleDate = datetime ? new Date(datetime) : null;
            const validDate = !datetime || (
                /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(datetime) &&
                Number.isFinite(saleDate.getTime()) &&
                [saleDate.getFullYear(), String(saleDate.getMonth() + 1).padStart(2, "0"),
                 String(saleDate.getDate()).padStart(2, "0")].join("-") +
                 "T" + String(saleDate.getHours()).padStart(2, "0") +
                 ":" + String(saleDate.getMinutes()).padStart(2, "0") === datetime
            );
            if (regularOre == null || regularOre < 1 || regularOre > 100000000 ||
                hasDate !== hasTime ||
                Boolean(sale.value.trim()) !== hasDate || !validDate ||
                (saleOre != null && (saleOre < 1 || saleOre >= regularOre)) ||
                (saleDate && saleDate <= new Date())) {
                const msg = "Kontrollera priset och skriv slutdatum som ÅÅÅÅ-MM-DD och klockslag som HH:MM. Kampanjpriset måste vara lägre än ordinarie pris.";
                feedback.textContent = msg;
                stockMessage(msg, true);
                return;
            }
            save.disabled = true;
            save.textContent = "Sparar…";
            feedback.textContent = "Sparar pris…";
            stockMessage();
            try {
                const { error } = await supabase.rpc("save_catalog_price", {
                    p_item_id: item.id,
                    p_regular_price_ore: regularOre,
                    p_sale_price_ore: saleOre,
                    p_sale_ends_at: saleDate?.toISOString() || null,
                    p_storefront_key: key.value.trim() || null
                });
                if (error) throw error;
                await loadStock({ throwOnError: true });
                stockMessage("Priset för " + item.name + " är sparat. Obs: Stripe Workern måste också använda pris-API:et.");
            } catch (error) {
                const msg = "Kunde inte spara pris: " + (error.message || "Okänt fel");
                feedback.textContent = msg;
                stockMessage(msg, true);
                console.error("Price save failed:", error);
            } finally {
                save.disabled = false;
                save.textContent = "Spara pris";
            }
        });
        list.appendChild(form);
    }
}

function renderDashboardStockOverview() {
    const overview = $("tile-stock-overview");
    overview.replaceChildren();

    const activeItems = stockItems.filter(item => !item.archived_at);
    if (!activeItems.length) {
        overview.appendChild(element("span", "tile-stock-placeholder", "Inga artiklar registrerade ännu."));
        return;
    }

    const perItem = activeItems.map(item => ({
        item,
        quantity: stockLevels.filter(level => level.item_id === item.id)
            .reduce((total, level) => total + level.quantity, 0),
        incoming: stockIncoming.filter(delivery =>
            delivery.item_id === item.id && delivery.status === "planned")
            .reduce((total, delivery) => total + delivery.quantity, 0)
    }));

    const totals = element("div", "tile-stock-metrics");
    const totalInStock = perItem.reduce((total, row) => total + row.quantity, 0);
    const totalOnWay = perItem.reduce((total, row) => total + row.incoming, 0);
    for (const [label, value] of [
        ["I lager", totalInStock],
        ["På väg", totalOnWay]
    ]) {
        const metric = element("div", "tile-stock-metric");
        metric.append(element("strong", "", value), element("span", "", label));
        totals.appendChild(metric);
    }
    overview.appendChild(totals);

    const list = element("div", "tile-stock-rows");
    for (const row of perItem.slice(0, 3)) {
        const line = element("div", "tile-stock-row");
        line.append(
            element("span", "tile-stock-item-name", row.item.name),
            element("strong", "", row.quantity + " " + (row.item.unit || "st"))
        );
        list.appendChild(line);
        if (row.incoming > 0) {
            list.appendChild(element("div", "tile-stock-incoming",
                "+" + row.incoming + " " + (row.item.unit || "st") + " på väg"));
        }
    }
    overview.appendChild(list);
    if (perItem.length > 3) {
        overview.appendChild(element("span", "tile-stock-more",
            "Och " + (perItem.length - 3) + " artiklar till längre ned"));
    }
}

function renderStock() {
    renderCatalogPriceForms();
    const activeItems = stockItems.filter(item => !item.archived_at);
    const activeLocations = stockLocations.filter(location => !location.archived_at);
    stockOptionList("stock-level-item", activeItems, "Välj artikel");
    stockOptionList("incoming-item", activeItems, "Välj artikel");
    stockOptionList("stock-level-location", activeLocations, "Välj lagerplats");
    stockOptionList("incoming-location", activeLocations, "Välj lagerplats");

    const quantity = stockLevels.reduce((sum, x) => sum + x.quantity, 0);
    const pending = stockIncoming.filter(x => x.status === "planned");
    const pendingQuantity = pending.reduce((sum, x) => sum + x.quantity, 0);
    const received = stockIncoming.filter(x => x.status === "received");
    const knownPendingCost = pending.reduce((sum, x) => sum + (x.total_cost_ore ?? 0), 0);
    const knownReceivedCost = received.reduce((sum, x) => sum + (x.total_cost_ore ?? 0), 0);
    $("stock-count").textContent = activeItems.length + " artiklar";
    renderDashboardStockOverview();
    const summary = $("stock-summary");
    summary.replaceChildren();
    for (const [label, value] of [
        ["Artiklar", activeItems.length],
        ["Antal i lager", quantity],
        ["På väg", pendingQuantity],
        ["Lagerplatser", activeLocations.length],
        ["Planerade inköp", kronor(knownPendingCost)],
        ["Mottagna inköp", kronor(knownReceivedCost)]
    ]) {
        const card = element("div", "stock-stat");
        card.append(element("span", "", label), element("strong", "", value));
        summary.appendChild(card);
    }

    const list = $("stock-list");
    list.replaceChildren();
    if (!activeItems.length) {
        list.appendChild(element("p", "stock-muted", "Inga artiklar ännu. Börja med att lägga till en artikel och en lagerplats."));
    }
    for (const item of activeItems) {
        const card = element("div", "stock-entry");
        const name = element("strong", "", item.name);
        if (item.sku) name.appendChild(element("small", "stock-sku", " · " + item.sku));
        card.appendChild(name);
        const itemLevels = stockLevels.filter(level => level.item_id === item.id && level.quantity > 0);
        if (!itemLevels.length) card.appendChild(element("p", "stock-muted", "0 " + item.unit + " registrerade"));
        for (const level of itemLevels) {
            const row = element("div", "stock-entry-line");
            row.append(element("span", "", stockName(level.location_id, stockLocations)),
                       element("strong", "", level.quantity + " " + item.unit));
            card.appendChild(row);
        }
        const total = stockLevels.filter(level => level.item_id === item.id).reduce((sum, x) => sum + x.quantity, 0);
        card.appendChild(element("div", "stock-total", "Totalt: " + total + " " + item.unit));
        const hasPending = stockIncoming.some(delivery => delivery.item_id === item.id && delivery.status === "planned");
        const reason = total > 0 ? "Artikeln har saldo kvar. Inventera till 0 först."
            : hasPending ? "Artikeln har en kommande leverans." : "";
        card.appendChild(stockArchiveButton("item", item, reason));
        if (reason) card.appendChild(element("p", "stock-muted", reason));
        list.appendChild(card);
    }

    const locationsList = $("stock-locations-list");
    locationsList.replaceChildren();
    if (!activeLocations.length) {
        locationsList.appendChild(element("p", "stock-muted", "Inga lagerplatser ännu. Lägg till en lagerplats nedan."));
    }
    for (const location of activeLocations) {
        const card = element("div", "stock-entry");
        card.appendChild(element("strong", "", location.name));
        card.appendChild(element("p", "stock-muted", location.description || "Ingen beskrivning angiven."));
        const used = stockLevels.filter(level => level.location_id === location.id)
            .reduce((total, level) => total + level.quantity, 0);
        card.appendChild(element("div", "stock-total", "Antal på platsen: " + used));
        const hasPending = stockIncoming.some(delivery =>
            delivery.location_id === location.id && delivery.status === "planned");
        const reason = used > 0 ? "Platsen har saldo kvar. Inventera till 0 eller flytta lagret först."
            : hasPending ? "Lagerplatsen har en kommande leverans." : "";
        card.appendChild(stockArchiveButton("location", location, reason));
        if (reason) card.appendChild(element("p", "stock-muted", reason));
        locationsList.appendChild(card);
    }

    const incomingList = $("incoming-list");
    incomingList.replaceChildren();
    if (!pending.length) incomingList.appendChild(element("p", "stock-muted", "Inga kommande leveranser registrerade."));
    for (const delivery of pending.sort((a, b) => (a.expected_on || "9999").localeCompare(b.expected_on || "9999"))) {
        const card = element("div", "stock-entry");
        const item = stockItems.find(x => x.id === delivery.item_id);
        if (delivery.is_test) card.appendChild(element("span", "stock-test-badge", "TESTLEVERANS"));
        const heading = element("div", "stock-entry-line");
        heading.append(
            element("strong", "", item?.name || "Okänd artikel"),
            element("strong", "", "+" + delivery.quantity + " " + (item?.unit || "st"))
        );
        card.appendChild(heading);
        card.appendChild(element("p", "stock-muted", "Till " + stockName(delivery.location_id, stockLocations) +
            (delivery.expected_on ? " · Beräknat " + delivery.expected_on : " · Inget datum")));
        card.appendChild(element("p", "stock-cost", delivery.total_cost_ore == null
            ? "Kostnad: ej angiven" : "Total kostnad: " + kronor(delivery.total_cost_ore)));
        if (delivery.supplier) card.appendChild(element("p", "stock-muted", "Leverantör: " + delivery.supplier));
        if (delivery.notes) card.appendChild(element("p", "stock-muted", delivery.notes));
        const receive = element("button", "stock-receive", "Markera som mottagen");
        receive.type = "button";
        receive.addEventListener("click", async () => {
            if (!window.confirm("Har leveransen verkligen kommit fram? " +
                delivery.quantity + " " + (item?.unit || "st") + " läggs till i lagret.")) return;
            receive.disabled = true;
            receive.textContent = "Registrerar…";
            try {
                const { error } = await supabase.rpc("receive_incoming_stock", {
                    p_incoming_id: delivery.id
                });
                if (error) throw error;
                await loadStock();
                stockMessage("Leveransen är mottagen och lagersaldot har uppdaterats.");
            } catch (error) {
                stockMessage("Kunde inte ta emot leveransen. " + (error.code === "PGRST202"
                    ? "Kontrollera att lager-SQL är installerad." : "Försök uppdatera listan."), true);
                console.error("Stock receipt failed:", error.message);
                receive.disabled = false;
                receive.textContent = "Markera som mottagen";
            }
        });
        card.appendChild(receive);
        incomingList.appendChild(card);
    }

    const receivedList = $("received-list");
    receivedList.replaceChildren();
    if (!received.length) receivedList.appendChild(element("p", "stock-muted", "Inga mottagna leveranser än."));
    for (const delivery of received.slice(0, 30)) {
        const card = element("div", "stock-entry");
        const item = stockItems.find(x => x.id === delivery.item_id);
        if (delivery.is_test) card.appendChild(element("span", "stock-test-badge", "TESTLEVERANS"));
        const top = element("div", "stock-entry-line");
        top.append(
            element("strong", "", item?.name || "Okänd artikel"),
            element("span", "", delivery.quantity + " " + (item?.unit || "st"))
        );
        card.appendChild(top);
        card.appendChild(element("p", "stock-muted", "Mottagen till " +
            stockName(delivery.location_id, stockLocations)));
        card.appendChild(element("p", "stock-cost", delivery.total_cost_ore == null
            ? "Kostnad: ej angiven" : "Total kostnad: " + kronor(delivery.total_cost_ore)));
        if (delivery.supplier) card.appendChild(element("p", "stock-muted", "Leverantör: " + delivery.supplier));
        const location = stockLocations.find(x => x.id === delivery.location_id);
        const available = stockLevels.find(level =>
            level.item_id === delivery.item_id && level.location_id === delivery.location_id)?.quantity ?? 0;
        if (delivery.is_test && available === 0) {
            const cleanup = element("button", "stock-archive-button stock-reverse-button",
                "Rensa testleverans");
            cleanup.type = "button";
            cleanup.addEventListener("click", async () => {
                if (!window.confirm("Rensa denna mottagna TESTLEVERANS (" +
                    (item?.name || "Okänd artikel") + ") från " +
                    (location?.name || "borttagen/okänd lagerplats") + "?\n\n" +
                    "OBS! Lagersaldot ändras INTE. Rensa endast felaktiga testregistreringar " +
                    "som redan har inventerats bort. Leveransen sparas i historiken.")) return;
                cleanup.disabled = true;
                cleanup.textContent = "Rensar…";
                stockMessage();
                try {
                    const { error } = await supabase.rpc("void_archived_received_stock", {
                        p_incoming_id: delivery.id
                    });
                    if (error) throw error;
                    await loadStock({ throwOnError: true });
                    stockMessage("Testleveransen har rensats från listan utan att ändra lagersaldot. Historiken är kvar.");
                } catch (error) {
                    stockMessage("Kunde inte rensa leveransen: " +
                        (error.message || "Okänt fel") +
                        ". Kontrollera att SQL-migrationen för rensning är installerad.", true);
                    console.error("Void archived stock delivery failed:", error);
                    cleanup.disabled = false;
                    cleanup.textContent = "Rensa testleverans";
                }
            });
            card.appendChild(element("p", "stock-muted",
                "0 i saldo för artikeln på lagerplatsen. Administratörer kan rensa felaktiga testleveranser utan ny lagerjustering."));
            card.appendChild(cleanup);
            receivedList.appendChild(card);
            continue;
        }
        if (!delivery.is_test) {
            const classify = element("button", "stock-archive-button stock-reverse-button",
                "Markera äldre leverans som test");
            classify.type = "button";
            classify.addEventListener("click", async () => {
                if (!window.confirm("Är du säker på att detta är en FELAKTIG TESTLEVERANS?\n\n" +
                    "Märk inte riktiga inköp som test. Endast administratörer kan göra detta. " +
                    "Åtgärden loggas i databasen.")) return;
                classify.disabled = true;
                classify.textContent = "Markerar…";
                stockMessage();
                try {
                    const { error } = await supabase.rpc("mark_received_stock_as_test", {
                        p_incoming_id: delivery.id
                    });
                    if (error) throw error;
                    await loadStock({ throwOnError: true });
                    stockMessage("Leveransen har markerats som test. Du kan nu rensa den om saldot på platsen är 0.");
                } catch (error) {
                    stockMessage("Kunde inte markera leveransen som test: " +
                        (error.message || "Okänt fel"), true);
                    console.error("Mark legacy stock test failed:", error);
                    classify.disabled = false;
                    classify.textContent = "Markera äldre leverans som test";
                }
            });
            card.appendChild(classify);
        }
        const reverse = element("button", "stock-archive-button stock-reverse-button", "Ångra mottagning");
        reverse.type = "button";
        if (available < delivery.quantity) {
            reverse.disabled = true;
            reverse.title = "Kan inte ångra: det finns färre exemplar på platsen än leveransen innehöll.";
            card.appendChild(element("p", "stock-muted",
                "Kan inte ångra just nu: för få exemplar kvar på lagerplatsen."));
        } else {
            reverse.addEventListener("click", async () => {
                const description = (item?.name || "Artikeln") + " – " + delivery.quantity +
                    " " + (item?.unit || "st") + " till " + stockName(delivery.location_id, stockLocations);
                if (!window.confirm("Ångra mottagningen av " + description + "?\n\n" +
                    "Antalet dras av från lagersaldot och leveransen tas bort från listan. " +
                    "Ändringen sparas i historiken.")) return;
                reverse.disabled = true;
                reverse.textContent = "Ångrar…";
                stockMessage();
                try {
                    const { error } = await supabase.rpc("reverse_received_stock", {
                        p_incoming_id: delivery.id
                    });
                    if (error) throw error;
                    await loadStock({ throwOnError: true });
                    stockMessage("Mottagningen har ångrats. Lagersaldot är korrigerat och historiken sparad.");
                } catch (error) {
                    stockMessage("Kunde inte ångra mottagningen: " +
                        (error.message || "Okänt fel") + ". Kontrollera att senaste lager-SQL är installerad.", true);
                    console.error("Reverse stock delivery failed:", error);
                    reverse.disabled = false;
                    reverse.textContent = "Ångra mottagning";
                }
            });
        }
        card.appendChild(reverse);
        receivedList.appendChild(card);
    }
}

async function loadStock({ throwOnError = false } = {}) {
    const seq = ++stockFetchSequence;
    $("refresh-stock").disabled = true;
    stockMessage("Hämtar lagret…");
    try {
        const [items, locations, levels, incoming, prices] = await Promise.all([
            supabase.from("stock_items").select("id,name,sku,unit,archived_at").order("name"),
            supabase.from("stock_locations").select("id,name,description,archived_at").order("name"),
            supabase.from("stock_levels").select("item_id,location_id,quantity"),
            supabase.from("incoming_stock").select("id,item_id,location_id,quantity,total_cost_ore,supplier,expected_on,received_at,notes,status,is_test").order("created_at", {ascending:false}).limit(200),
            supabase.from("catalog_prices").select("item_id,storefront_key,regular_price_ore,sale_price_ore,sale_ends_at")
        ]);
        const error = [items,locations,levels,incoming,prices].find(r => r.error)?.error;
        if (error) throw error;
        if (seq !== stockFetchSequence || $("staff-dashboard").hidden) return;
        stockItems = items.data || [];
        stockLocations = locations.data || [];
        stockLevels = levels.data || [];
        stockIncoming = incoming.data || [];
        catalogPrices = prices.data || [];
        renderStock();
        // Orders and stock load independently when staff signs in.
        // Refresh location choices once current stock levels arrive.
        if (cachedOrders.length && orderLocationsFeatureAvailable) renderOrderList();
        stockMessage();
    } catch (error) {
        if (seq !== stockFetchSequence) return;
        const missingArchive = error.code === "42703" ||
            (error.message || "").includes("archived_at") ||
            error.code === "PGRST204";
        stockMessage(missingArchive
            ? "Databasen saknar lagerarkiveringens fält. Kör SQL-filen 20261127150000_archive_stock.sql i Supabase."
            : "Kunde inte läsa lagerlistan: " + (error.message || "Okänt fel"), true);
        $("tile-stock-overview").replaceChildren();
        $("tile-stock-overview").appendChild(element("span", "tile-stock-placeholder",
            "Lageröversikten kunde inte hämtas."));
        $("stock-count").textContent = "Ej tillgängligt";
        console.error("Stock fetch failed:", error);
        if (throwOnError) throw error;
    } finally {
        if (seq === stockFetchSequence) $("refresh-stock").disabled = false;
    }
}

$("refresh-stock").addEventListener("click", () => { void loadStock(); });

async function submitStockForm(formId, functionName, buildParams, successMessage) {
    const form = $(formId);
    form.addEventListener("submit", async event => {
        event.preventDefault();
        const button = form.querySelector('button[type="submit"]');
        button.disabled = true;
        stockMessage();
        try {
            const { error } = await supabase.rpc(functionName, buildParams());
            if (error) throw error;
            form.reset();
            try {
                await loadStock({ throwOnError: true });
                stockMessage(successMessage);
            } catch {
                stockMessage("Uppgiften sparades i databasen, men lagerlistan kunde inte uppdateras. Kontrollera om SQL-filen för arkivering är installerad.", true);
            }
        } catch (error) {
            const reason = error.code === "23505" ? "Artikelnummer eller lagerplatsnamn används redan."
                : error.code === "PGRST202" ? "Databasfunktionen hittades inte. Kontrollera att lager-SQL har körts."
                : (error.message || "Okänt fel");
            stockMessage("Kunde inte spara: " + reason, true);
            console.error(functionName + " failed:", error);
        } finally {
            button.disabled = false;
        }
    });
}

submitStockForm("stock-item-form", "add_stock_item", () => ({
    p_name: $("stock-item-name").value.trim(),
    p_sku: $("stock-item-sku").value.trim() || null,
    p_unit: $("stock-item-unit").value.trim()
}), "Artikeln har lagts till.");

submitStockForm("stock-location-form", "add_stock_location", () => ({
    p_name: $("stock-location-name").value.trim(),
    p_description: $("stock-location-description").value.trim() || null
}), "Lagerplatsen har lagts till.");

submitStockForm("stock-level-form", "set_stock_level", () => ({
    p_item_id: $("stock-level-item").value,
    p_location_id: $("stock-level-location").value,
    p_quantity: Number($("stock-level-quantity").value)
}), "Lagersaldot har sparats.");

submitStockForm("incoming-form", "add_incoming_stock", () => ({
    p_item_id: $("incoming-item").value,
    p_location_id: $("incoming-location").value,
    p_quantity: Number($("incoming-quantity").value),
    p_supplier: $("incoming-supplier").value.trim() || null,
    p_expected_on: $("incoming-date").value || null,
    p_notes: $("incoming-notes").value.trim() || null,
    p_is_test: $("incoming-is-test").checked,
    p_total_cost_ore: $("incoming-cost").value.trim() === ""
        ? null : Math.round(Number($("incoming-cost").value) * 100)
}), "Den kommande leveransen har registrerats.");


/* Sales & marketing: staff-only Supabase RPCs and manually registered posts.
 * Order unit_amount is a SELLING price. Unit costs come from received stock
 * deliveries and must never be silently assumed to be zero. */
let analyticsSequence = 0;
let analyticsProductRows = [];
let analyticsDailyRows = [];
let analyticsPosts = [];
let analyticsSocialStatus = [];
const marketingChannels = { instagram: "Instagram", tiktok: "TikTok",
    facebook: "Facebook", youtube: "YouTube", other: "Annat" };

function analyticsNotice(message = "", error = false) {
    const node = $("analytics-message");
    node.textContent = message;
    node.classList.toggle("is-error", error);
    node.hidden = !message;
}

function analyticsLocalDay(date) {
    const d = new Date(date);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
        "-" + String(d.getDate()).padStart(2, "0");
}

function analyticsDateFrom(days) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - days + 1);
    return start;
}

function analyticsMoney(ore) {
    return kronor(Math.round(Number(ore) || 0));
}

function analyticsSvgEl(tag, attributes = {}, label) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
    if (label) {
        const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
        title.textContent = label;
        node.appendChild(title);
    }
    return node;
}

function renderAnalyticsProducts() {
    const list = $("analytics-products");
    list.replaceChildren();
    const rows = analyticsProductRows;
    const sales = rows.reduce((sum, r) => sum + Number(r.sales_ore || 0), 0);
    const units = rows.reduce((sum, r) => sum + Number(r.sold_quantity || 0), 0);
    const missing = rows.reduce((sum, r) => sum + Number(r.missing_cost_quantity || 0), 0);
    const knownCost = rows.reduce((sum, r) => sum + Number(r.known_cost_ore || 0), 0);
    $("analytics-revenue").textContent = analyticsMoney(sales);
    $("analytics-units").textContent = String(units);
    $("analytics-profit").textContent = missing ? "Ej komplett" : analyticsMoney(sales - knownCost);
    $("analytics-profit-note").textContent = missing
        ? "Inköpskostnad saknas för " + missing + " sålda exemplar."
        : "Uppskattad bruttovinst före avgifter, moms och övriga kostnader.";

    if (!rows.length) {
        list.appendChild(element("p", "stock-muted",
            "Inga betalda testordrar att analysera ännu."));
        return;
    }
    for (const r of rows) {
        const missingQty = Number(r.missing_cost_quantity || 0);
        const revenue = Number(r.sales_ore || 0);
        const cost = Number(r.known_cost_ore || 0);
        const card = element("article", "analytics-product");
        const header = element("div", "analytics-product-head");
        header.append(element("strong", "", r.product_name || "Okänd produkt"),
            element("span", "", Number(r.sold_quantity || 0) + " sålda"));
        const stats = element("div", "analytics-product-stats");
        const totalProfit = revenue - cost;
        const quantity = Number(r.sold_quantity || 0);
        const profitStat = element("div", "analytics-product-per-unit");
        profitStat.append(element("small", "", "Genomsnittlig bruttovinst / exemplar"),
            element("strong", "", missingQty || !quantity
                ? "Kostnad saknas" : analyticsMoney(totalProfit / quantity) + "/st"));
        const revenueStat = element("div");
        revenueStat.append(element("small", "", "Total försäljning · " + quantity + " st"),
            element("strong", "", analyticsMoney(revenue)));
        const totalStat = element("div");
        totalStat.append(element("small", "", "Total bruttovinst · " + quantity + " st"),
            element("strong", "", missingQty ? "Ej komplett" : analyticsMoney(totalProfit)));
        stats.append(profitStat, revenueStat, totalStat);
        card.append(header, stats);
        if (missingQty) card.appendChild(element("p", "analytics-warning",
            "Saknar verifierbar inköpskostnad för " + missingQty +
            " exemplar. Vinsten visas först när alla kostnader är kända."));
        list.appendChild(card);
    }
}

const analyticsMetrics = [
    { key: "orders", label: "Betalda ordrar", color: "#f2c99e" },
    { key: "units", label: "Sålda exemplar", color: "#eaa3a3" },
    { key: "sales", label: "Försäljning (kr)", color: "#e9c2f2" },
    { key: "posts", label: "Publicerade inlägg", color: "#85decf" },
    { key: "views", label: "Visningar (ackumulerade)", color: "#9bc8ff" }
];

function analyticsViewCount(value) {
    if (value === null || value === undefined || value === "") return null;
    const count = Number(value);
    return Number.isSafeInteger(count) && count >= 0 ? count : null;
}

function analyticsBuckets(days, start, dailyRows, posts) {
    const grouped = days > 90 ? 7 : 1;
    const byDay = new Map(dailyRows.map(r => [r.day, r]));
    const dayIndex = new Map();
    const buckets = [];
    for (let i = 0; i < days; i += grouped) {
        const date = new Date(start);
        date.setDate(start.getDate() + i);
        const bucket = { orders: 0, units: 0, sales: 0, posts: 0, views: 0,
            knownViews: 0, items: [], label: date.toLocaleDateString("sv-SE", {
                day: "numeric", month: "short" }) };
        for (let j = i; j < Math.min(days, i + grouped); j++) {
            const d = new Date(start);
            d.setDate(start.getDate() + j);
            const day = analyticsLocalDay(d);
            dayIndex.set(day, bucket);
            const r = byDay.get(day);
            if (r) {
                bucket.orders += Number(r.orders_count || 0);
                bucket.units += Number(r.units_sold || 0);
                bucket.sales += Number(r.sales_ore || 0) / 100;
            }
        }
        buckets.push(bucket);
    }
    for (const post of posts) {
        const date = new Date(post.published_at);
        if (!Number.isFinite(date.getTime()) || date > new Date()) continue;
        const bucket = dayIndex.get(analyticsLocalDay(date));
        if (!bucket) continue;
        bucket.posts++;
        bucket.items.push(post);
        const views = analyticsViewCount(post.view_count);
        if (views !== null) {
            bucket.views += views;
            bucket.knownViews++;
        }
    }
    return buckets;
}

function renderAnalyticsChart() {
    const target = $("analytics-chart");
    target.replaceChildren();
    const days = Number($("analytics-period").value);
    const start = analyticsDateFrom(days);
    const channel = $("analytics-channel").value;
    const posts = analyticsPosts.filter(p => (channel === "all" || p.channel === channel) &&
        new Date(p.published_at) >= start && new Date(p.published_at) <= new Date());
    const selected = new Set(Array.from($("analytics-chart-filters")
        .querySelectorAll('input[type="checkbox"]:checked'), input => input.value));
    const metrics = analyticsMetrics.filter(m => selected.has(m.key));
    $("analytics-views-note").hidden = !selected.has("views");
    const buckets = analyticsBuckets(days, start, analyticsDailyRows, posts);
    const number = new Intl.NumberFormat("sv-SE", { maximumFractionDigits: 2 });
    if (!metrics.length) {
        target.appendChild(element("p", "analytics-chart-empty", "Välj minst ett mätvärde för att visa diagrammet."));
    } else {
        const w = Math.max(640, buckets.length * (days > 90 ? 19 : 12) + 115);
        const rowHeight = 126, left = 95, right = 32, h = metrics.length * rowHeight + 34;
        const colWidth = (w-left-right) / buckets.length;
        const svg = analyticsSvgEl("svg", { viewBox: "0 0 " + w + " " + h,
            width: w, height: h, role: "img", "aria-label": metrics.map(m => m.label).join(", ") });
        const addText = (x, y, label, attrs = {}) => {
            const node = analyticsSvgEl("text", { x, y, fill: "#efd2c8", "font-size": 11, ...attrs });
            node.textContent = label;
            svg.appendChild(node);
        };
        metrics.forEach((metric, row) => {
            const key = metric.key, top = row*rowHeight+29, base = top+80;
            const peak = Math.max(0, ...buckets.map(b => b[key]));
            const max = key === "sales" ? Math.max(1, peak) : Math.max(2, Math.ceil(peak / 2) * 2);
            addText(8, top-12, metric.label, { fill: metric.color, "font-weight": "bold", "font-size": 13 });
            for (const fraction of [0, 0.5, 1]) {
                const y = base-80*fraction;
                svg.appendChild(analyticsSvgEl("line", { x1:left, x2:w-right, y1:y, y2:y,
                    stroke:"#b7838b", "stroke-opacity":".35" }));
                addText(left-7, y+4, number.format(max*fraction), { "text-anchor":"end" });
            }
            buckets.forEach((bucket, i) => {
                const x = left + colWidth*(i+.5);
                const value = bucket[key];
                const partial = key === "views" && bucket.knownViews < bucket.posts;
                const unknown = partial && !bucket.knownViews;
                const details = key === "views" ? " · " + bucket.knownViews + "/" + bucket.posts + " inlägg med värde" :
                    key === "posts" ? " · " + bucket.items.map(p => marketingChannels[p.channel] + ": " + p.title).join(" • ") : "";
                const label = bucket.label + ": " + (unknown ? "saknas" : number.format(value)) + details;
                const height = 80*value/max;
                if (value > 0) svg.appendChild(analyticsSvgEl("rect", {
                    "data-metric":key, x:x-colWidth*.33, y:base-height, width:colWidth*.66,
                    height, rx:2, fill:metric.color, "fill-opacity":partial?".55":"1"
                }, label));
                if (partial) addText(x, base-3, "×", { "text-anchor":"middle", fill:metric.color });
                if (partial || (key === "views" && bucket.knownViews && !value)) {
                    svg.appendChild(analyticsSvgEl("circle", {"data-metric":key, cx:x, cy:base,
                        r:3, fill:unknown?"none":metric.color, stroke:metric.color }, label));
                }
            });
            if (key === "views") {
                const known = buckets.reduce((n,b)=>n+b.knownViews,0);
                const total = buckets.reduce((n,b)=>n+b.posts,0);
                addText(left, top+95, known + "/" + total + " inlägg med visningsdata · × = data saknas helt/delvis");
            }
        });
        buckets.forEach((bucket, i) => {
            if ((i % Math.max(1, Math.ceil(buckets.length/9)) === 0 &&
                buckets.length-1-i >= Math.ceil(buckets.length/9)/2) || i === buckets.length-1)
                addText(left+colWidth*(i+.5), h-10, bucket.label, {"text-anchor":"middle"});
        });
        target.appendChild(svg);
    }
    target.setAttribute("aria-label", metrics.length ? metrics.map(m=>m.label).join(", ") : "Inga valda mätvärden");

    const status = $("analytics-social-status");
    const channels = ["instagram","tiktok"];
    status.textContent = channels.map(channel => {
        const state = analyticsSocialStatus.find(row => row.channel === channel);
        const name = marketingChannels[channel];
        if (!state?.last_success_at) return name + ": väntar på officiell kontoanslutning";
        const stale = Date.now() - Date.parse(state.last_success_at) > 36 * 3600000;
        return name + ": " + (stale ? "senaste synkronisering gammal (" : "senast hämtad ") +
            safeDate(state.last_success_at) + (stale ? ")" : "") +
            (state.error_message ? " · senaste hämtning misslyckades" : "");
    }).join(" · ");

    const postsList = $("analytics-posts-list");
    postsList.replaceChildren();
    if (!posts.length) {
        postsList.appendChild(element("p", "stock-muted",
            "Inga inlägg registrerade för denna period."));
        return;
    }
    for (const post of posts) {
        const row = element("div", "analytics-post-row");
        const info = element("div");
        info.append(element("strong", "", post.title),
            element("small", "", (marketingChannels[post.channel] || post.channel) +
                " · " + safeDate(post.published_at)));
        if (selected.has("views")) {
            const count = analyticsViewCount(post.view_count);
            info.appendChild(element("small", "", count === null ? "Visningar: saknas" :
                number.format(count) + " visningar · " + (post.views_fetched_at ? safeDate(post.views_fetched_at) : "mättid saknas")));
        }
        if (post.post_url) {
            const anchor = element("a", "", "Öppna inlägg");
            anchor.href = post.post_url;
            anchor.target = "_blank";
            anchor.rel = "noopener noreferrer";
            info.appendChild(anchor);
        }
        const official = post.source === "instagram" || post.source === "tiktok";
        const del = element("button", "analytics-post-delete",
            official ? "Automatiskt hämtad" : "Ta bort");
        del.type = "button";
        del.disabled = official;
        if (!official) del.addEventListener("click", async () => {
            if (!window.confirm('Ta bort inlägget "' + post.title + '" från tidslinjen?')) return;
            del.disabled = true;
            try {
                const { error } = await supabase.rpc("delete_marketing_post", { p_post_id: post.id });
                if (error) throw error;
                await loadAnalytics();
            } catch (error) {
                analyticsNotice("Kunde inte ta bort inlägget: " + error.message, true);
                del.disabled = false;
            }
        });
        row.append(info, del);
        postsList.appendChild(row);
    }
}

async function loadAnalytics() {
    const seq = ++analyticsSequence;
    $("analytics-refresh").disabled = true;
    $("analytics-chart-filters").disabled = true;
    $("analytics-chart").replaceChildren();
    $("analytics-posts-list").replaceChildren();
    analyticsNotice("Hämtar försäljning och inlägg…");
    const start = analyticsDateFrom(Number($("analytics-period").value));
    try {
        const [profit, trend, posts, syncStatus] = await Promise.all([
            supabase.rpc("sales_profit_by_product"),
            supabase.rpc("sales_trend_by_day", { p_from: analyticsLocalDay(start) }),
            supabase.from("marketing_posts")
                .select("*")
                .gte("published_at", start.toISOString())
                .order("published_at", { ascending: false })
                .limit(500),
            supabase.from("social_sync_status")
                .select("channel,last_success_at,last_error_at,error_message,posts_seen")
        ]);
        if (profit.error || trend.error || posts.error || syncStatus.error)
            throw profit.error || trend.error || posts.error || syncStatus.error;
        if (seq !== analyticsSequence || $("staff-dashboard").hidden) return;
        analyticsProductRows = profit.data || [];
        analyticsDailyRows = trend.data || [];
        analyticsPosts = posts.data || [];
        analyticsSocialStatus = syncStatus.data || [];
        renderAnalyticsProducts();
        renderAnalyticsChart();
        $("analytics-chart-filters").disabled = false;
        analyticsNotice(analyticsPosts.length === 500 ? "Tidslinjen visar högst 500 inlägg; äldre kan saknas." : "");
    } catch (error) {
        if (seq !== analyticsSequence) return;
        analyticsNotice("Kunde inte läsa analysen: " + (error.message || "Okänt fel") +
            ". Kontrollera att SQL-migrationen för analys har körts.", true);
        console.error("Analytics load failed:", error);
    } finally {
        if (seq === analyticsSequence) $("analytics-refresh").disabled = false;
    }
}

$("analytics-refresh").addEventListener("click", () => { void loadAnalytics(); });
$("analytics-period").addEventListener("change", () => { void loadAnalytics(); });
$("analytics-chart-filters").addEventListener("change", () => { if (!$("staff-dashboard").hidden) renderAnalyticsChart(); });
$("analytics-post-form").addEventListener("submit", async event => {
    event.preventDefault();
    const button = $("analytics-post-save");
    button.disabled = true;
    analyticsNotice("");
    try {
        const localDate = new Date($("analytics-post-date").value);
        if (Number.isNaN(localDate.getTime()) || localDate > new Date()) {
            throw new Error("Ange ett giltigt datum som inte ligger i framtiden.");
        }
        const { error } = await supabase.rpc("add_marketing_post", {
            p_channel: $("analytics-post-platform").value,
            p_title: $("analytics-post-title").value.trim(),
            p_published_at: localDate.toISOString(),
            p_post_url: $("analytics-post-url").value.trim() || null
        });
        if (error) throw error;
        $("analytics-post-form").reset();
        await loadAnalytics();
        analyticsNotice("Inlägget har lagts till på tidslinjen.");
    } catch (error) {
        analyticsNotice("Inlägget kunde inte sparas: " + (error.message || "Okänt fel"), true);
    } finally {
        button.disabled = false;
    }
});

// Kalenderhantering. RLS i Supabase begränsar skrivåtkomst till aktiv personal.
let staffCalendarEvents = [];
let staffCalendarLoadToken = 0;

function calendarNotice(message, error = false) {
    const node = $("staff-calendar-message");
    node.textContent = message;
    node.className = "stock-note" + (error ? " is-error" : "");
}
function calendarResetForm() {
    $("staff-calendar-form").reset();
    $("calendar-edit-id").value = "";
    $("staff-calendar-form-heading").textContent = "Nytt evenemang";
    $("calendar-save").textContent = "Publicera evenemang";
    $("calendar-cancel").hidden = true;
}
function calendarDateDisplay(value) {
    if (!value) return "";
    const bits = value.split("-");
    return bits.length === 3 ? bits[2] + "/" + bits[1] + " " + bits[0] : value;
}
function renderStaffCalendar() {
    const list = $("staff-calendar-list");
    list.replaceChildren();
    if (!staffCalendarEvents.length) {
        list.append(element("p", "stock-muted", "Inga evenemang har lagts till ännu."));
        return;
    }
    const today = new Date().toLocaleDateString("sv-SE", {
        year: "numeric", month: "2-digit", day: "2-digit"
    }).replace(/\s/g, "");
    for (const event of staffCalendarEvents) {
        const card = element("article", "staff-calendar-item");
        const info = element("div", "staff-calendar-item-info");
        const date = event.start_date + (event.end_date && event.end_date !== event.start_date ? " – " + event.end_date : "");
        info.append(element("p", "staff-calendar-item-date", date));
        info.append(element("h4", "", event.title));
        if (event.location) info.append(element("p", "staff-calendar-item-meta", event.location));
        if (event.event_time) info.append(element("p", "staff-calendar-item-meta", event.event_time));
        if (event.description) info.append(element("p", "staff-calendar-item-description", event.description));
        if ((event.end_date || event.start_date) < today) info.append(element("span", "staff-calendar-past", "Avslutat"));
        const actions = element("div", "staff-calendar-item-actions");
        const edit = element("button", "outline-button", "Redigera");
        edit.type = "button";
        edit.addEventListener("click", () => {
            $("calendar-edit-id").value = event.id;
            $("calendar-title").value = event.title;
            $("calendar-start").value = event.start_date;
            $("calendar-end").value = event.end_date || "";
            $("calendar-time").value = event.event_time || "";
            $("calendar-location").value = event.location || "";
            $("calendar-description").value = event.description || "";
            $("calendar-url").value = event.event_url || "";
            $("staff-calendar-form-heading").textContent = "Redigera evenemang";
            $("calendar-save").textContent = "Spara ändringar";
            $("calendar-cancel").hidden = false;
            $("staff-calendar-form").scrollIntoView({ behavior: "smooth", block: "start" });
        });
        const remove = element("button", "outline-button staff-calendar-delete", "Ta bort");
        remove.type = "button";
        remove.addEventListener("click", async () => {
            if (!window.confirm('Ta bort evenemanget "' + event.title + '"?')) return;
            remove.disabled = true;
            calendarNotice("Tar bort evenemang…");
            const { error } = await supabase.from("calendar_events").delete().eq("id", event.id);
            if (error) {
                calendarNotice("Kunde inte ta bort: " + error.message, true);
                remove.disabled = false;
                return;
            }
            if ($("calendar-edit-id").value === event.id) calendarResetForm();
            await loadStaffCalendar();
            calendarNotice("Evenemanget har tagits bort.");
        });
        actions.append(edit, remove);
        card.append(info, actions);
        list.append(card);
    }
}
async function loadStaffCalendar() {
    const token = ++staffCalendarLoadToken;
    calendarNotice("Hämtar evenemang…");
    const { data, error } = await supabase.from("calendar_events")
        .select("id,title,start_date,end_date,event_time,location,description,event_url")
        .order("start_date", { ascending: true });
    if (token !== staffCalendarLoadToken || $("staff-dashboard").hidden) return;
    if (error) {
        calendarNotice("Kunde inte hämta evenemang. Kontrollera att SQL-migrationen för kalendariet är körd. " + error.message, true);
        $("staff-calendar-list").replaceChildren(element("p", "stock-muted", "Kalendarium kunde inte läsas."));
        return;
    }
    staffCalendarEvents = data || [];
    renderStaffCalendar();
    calendarNotice(staffCalendarEvents.length + " evenemang i kalendern.");
}
$("staff-calendar-refresh").addEventListener("click", () => { void loadStaffCalendar(); });
$("calendar-cancel").addEventListener("click", calendarResetForm);
$("staff-calendar-form").addEventListener("submit", async e => {
    e.preventDefault();
    const start = $("calendar-start").value, end = $("calendar-end").value || null;
    if (end && end < start) {
        calendarNotice("Slutdatum får inte vara före startdatum.", true);
        return;
    }
    const rawUrl = $("calendar-url").value.trim();
    if (rawUrl && !/^https:\/\//i.test(rawUrl)) {
        calendarNotice("Evenemangslänken måste börja med https://.", true);
        return;
    }
    const payload = {
        title: $("calendar-title").value.trim(),
        start_date: start,
        end_date: end,
        event_time: $("calendar-time").value.trim() || null,
        location: $("calendar-location").value.trim() || null,
        description: $("calendar-description").value.trim() || null,
        event_url: rawUrl || null
    };
    const id = $("calendar-edit-id").value;
    const save = $("calendar-save");
    save.disabled = true;
    calendarNotice(id ? "Sparar ändringar…" : "Publicerar evenemang…");
    try {
        const result = id
            ? await supabase.from("calendar_events").update(payload).eq("id", id).select("id")
            : await supabase.from("calendar_events").insert(payload).select("id");
        if (result.error) throw result.error;
        if (!result.data?.length) throw new Error("Ingen ändring sparades. Kontrollera dina behörigheter.");
        calendarResetForm();
        await loadStaffCalendar();
        calendarNotice(id ? "Ändringarna har sparats." : "Evenemanget har publicerats på startsidan.");
    } catch (error) {
        calendarNotice("Kunde inte spara evenemanget: " + error.message, true);
    } finally {
        save.disabled = false;
    }
});

// Nyhetsredaktör – publicering och bildhantering via Supabase.
let staffNewsArticles = [];
let staffNewsToken = 0;
const NEWS_BUCKET = "news-images";
// A lightweight, Word-like editor. All saved HTML is sanitized using
// news-richtext.js, both before saving and before public rendering.
const newsEditor = $("news-body-editor");
const newsImagePicker = $("news-editor-image-file");
const richText = window.SpinrollRichText;
let newsSelection = null;
let pendingInlineImages = new Set();
let inlineUploadCount = 0;

function saveNewsSelection() {
    const selection = window.getSelection();
    if (selection?.rangeCount && newsEditor.contains(selection.anchorNode)) {
        newsSelection = selection.getRangeAt(0).cloneRange();
    }
}
function restoreNewsSelection() {
    newsEditor.focus();
    const selection = window.getSelection();
    if (!selection) return;
    if (newsSelection && newsEditor.contains(newsSelection.commonAncestorContainer)) {
        selection.removeAllRanges();
        selection.addRange(newsSelection);
    }
}
function newsBodyContent(value) {
    richText.render(value || "", newsEditor);
    newsSelection = null;
}
function newsCommand(command, value) {
    restoreNewsSelection();
    document.execCommand(command, false, value ?? null);
    saveNewsSelection();
}
$("news-editor").querySelectorAll(".news-editor-toolbar button").forEach(button => {
    button.addEventListener("mousedown", event => event.preventDefault());
});
$("news-editor").querySelectorAll("[data-news-command]").forEach(button => {
    button.addEventListener("click", () => newsCommand(button.dataset.newsCommand));
});
$("news-editor").querySelectorAll("[data-news-block]").forEach(button => {
    button.addEventListener("click", () => newsCommand("formatBlock", button.dataset.newsBlock));
});
newsEditor.addEventListener("mouseup", saveNewsSelection);
newsEditor.addEventListener("keyup", saveNewsSelection);
newsEditor.addEventListener("focusout", saveNewsSelection);
newsEditor.addEventListener("paste", event => {
    // Paste plain text, never arbitrary HTML from other sites or documents.
    event.preventDefault();
    const text = event.clipboardData?.getData("text/plain") || "";
    document.execCommand("insertText", false, text);
});
newsEditor.addEventListener("drop", event => {
    // Prevent bypassing upload validation with dropped images or HTML.
    event.preventDefault();
});
$("news-editor-link").addEventListener("click", () => {
    const href = window.prompt("Ange länkens adress (https://...):", "https://");
    if (href === null) return;
    const safeHref = richText.trustedLink(href.trim());
    if (!safeHref) { staffNewsNotice("Ange en giltig webbadress för länken.", true); return; }
    restoreNewsSelection();
    const selected = window.getSelection();
    if (!selected || selected.isCollapsed) {
        const label = window.prompt("Vilken text ska länken visa?", "Läs mer");
        if (!label?.trim()) return;
        document.execCommand("insertText", false, label.trim());
        // Newly inserted text is now the selection target.
        const range = window.getSelection()?.getRangeAt(0);
        if (range?.startContainer?.nodeType === Node.TEXT_NODE) {
            const len = label.trim().length;
            range.setStart(range.startContainer, Math.max(0, range.startOffset - len));
            window.getSelection().removeAllRanges();
            window.getSelection().addRange(range);
        }
    }
    document.execCommand("createLink", false, safeHref);
    saveNewsSelection();
});
$("news-editor-image").addEventListener("click", () => {
    saveNewsSelection();
    newsImagePicker.click();
});
newsImagePicker.addEventListener("change", async () => {
    const file = newsImagePicker.files[0];
    newsImagePicker.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
        staffNewsNotice("Bilden måste vara JPG, PNG eller WebP och högst 5 MB.", true);
        return;
    }
    const alt = window.prompt("Beskriv bilden kort (för tillgänglighet):", file.name.replace(/\.[^.]+$/, "")) || "";
    if (!alt.trim()) {
        staffNewsNotice("Skriv en kort beskrivning av bilden innan du infogar den.", true);
        return;
    }
    inlineUploadCount++;
    $("news-save").disabled = true;
    staffNewsNotice("Laddar upp bilden i artikeltexten…");
    try {
        const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[file.type];
        const path = crypto.randomUUID() + "." + ext;
        const { error } = await supabase.storage.from(NEWS_BUCKET).upload(path, file, {
            contentType: file.type, upsert: false, cacheControl: "3600"
        });
        if (error) throw error;
        pendingInlineImages.add(path);
        restoreNewsSelection();
        const image = document.createElement("img");
        image.src = newsImageUrl(path);
        image.alt = alt.trim().slice(0, 200);
        image.loading = "lazy";
        const figure = document.createElement("figure");
        figure.append(image);
        const after = document.createElement("p");
        after.append(document.createElement("br"));
        const selection = window.getSelection();
        let range;
        if (selection?.rangeCount && newsEditor.contains(selection.anchorNode)) {
            range = selection.getRangeAt(0);
            range.deleteContents();
            range.insertNode(figure);
            figure.after(after);
        } else {
            newsEditor.append(figure, after);
        }
        const cursor = document.createRange();
        cursor.selectNodeContents(after);
        cursor.collapse(true);
        selection?.removeAllRanges();
        selection?.addRange(cursor);
        saveNewsSelection();
        staffNewsNotice("Bilden är infogad. Spara artikeln när du är klar.");
    } catch (error) {
        staffNewsNotice("Kunde inte ladda upp bilden: " + (error.message || "Okänt fel"), true);
    } finally {
        inlineUploadCount--;
        if (inlineUploadCount === 0) $("news-save").disabled = false;
    }
});
function clearPendingNewsImages(discard) {
    const pending = [...pendingInlineImages];
    pendingInlineImages.clear();
    if (discard && pending.length) {
        void supabase.storage.from(NEWS_BUCKET).remove(pending).then(({ error }) => {
            if (error) console.warn("Could not clean up unused inline images:", error);
        });
    }
}

function staffNewsNotice(message, isError = false) {
    const node = $("staff-news-message");
    node.textContent = message;
    node.className = "stock-note" + (isError ? " is-error" : "");
}
function newsImageUrl(path) {
    return path ? supabase.storage.from(NEWS_BUCKET).getPublicUrl(path).data.publicUrl : "";
}
function resetNewsForm(discard = true) {
    clearPendingNewsImages(discard);
    newsBodyContent("");
    $("staff-news-form").reset();
    $("news-edit-id").value = "";
    $("staff-news-form-heading").textContent = "Ny nyhet";
    $("news-published").checked = true;
    $("news-save").textContent = "Publicera nyhet";
    $("news-cancel").hidden = true;
    $("staff-news-image-preview").hidden = true;
    $("staff-news-image-thumbnail").removeAttribute("src");
    $("staff-news-hero-preview").hidden = true;
    $("staff-news-hero-thumbnail").removeAttribute("src");
}
function newsDisplayDate(value) {
    if (!value) return "Utkast";
    try { return new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "long", year: "numeric" }).format(new Date(value)); }
    catch { return value; }
}
function renderStaffNews() {
    const list = $("staff-news-list");
    list.replaceChildren();
    if (!staffNewsArticles.length) {
        list.append(element("p", "stock-muted", "Inga nyheter ännu. Skapa den första till vänster."));
        return;
    }
    for (const article of staffNewsArticles) {
        const card = element("article", "staff-news-item");
        const heading = element("div", "staff-news-item-heading");
        heading.append(element("h4", "", article.title),
            element("span", "staff-news-state" + (article.published ? " is-published" : ""), article.published ? "Publicerad" : "Utkast"));
        card.append(heading, element("p", "staff-news-item-date", newsDisplayDate(article.published_at || article.created_at)),
            element("p", "staff-news-item-summary", article.summary));
        const actions = element("div", "staff-news-item-actions");
        const edit = element("button", "outline-button", "Redigera");
        edit.type = "button";
        edit.addEventListener("click", () => {
            $("news-edit-id").value = article.id;
            $("news-title").value = article.title;
            $("news-summary").value = article.summary;
            clearPendingNewsImages(true);
            newsBodyContent(article.body);
            $("news-published").checked = article.published;
            $("news-image").value = "";
            $("news-hero-image").value = "";
            $("news-remove-image").checked = false;
            $("news-remove-hero").checked = false;
            $("staff-news-image-preview").hidden = !article.image_path;
            if (article.image_path) $("staff-news-image-thumbnail").src = newsImageUrl(article.image_path);
            else $("staff-news-image-thumbnail").removeAttribute("src");
            $("staff-news-hero-preview").hidden = !article.hero_image_path;
            if (article.hero_image_path) $("staff-news-hero-thumbnail").src = newsImageUrl(article.hero_image_path);
            else $("staff-news-hero-thumbnail").removeAttribute("src");
            $("staff-news-form-heading").textContent = "Redigera nyhet";
            $("news-save").textContent = "Spara ändringar";
            $("news-cancel").hidden = false;
            $("staff-news-form").scrollIntoView({ behavior: "smooth", block: "start" });
        });
        const del = element("button", "outline-button staff-news-delete", "Ta bort");
        del.type = "button";
        del.addEventListener("click", async () => {
            if (!window.confirm('Vill du ta bort "' + article.title + '"?')) return;
            del.disabled = true;
            staffNewsNotice("Tar bort nyheten…");
            const { data, error } = await supabase.from("news_articles").delete().eq("id", article.id).select("id");
            if (error || !data?.length) {
                staffNewsNotice("Kunde inte ta bort nyheten: " + (error?.message || "Ingen rad kunde tas bort."), true);
                del.disabled = false;
                return;
            }
            // Lämna den gamla bilden kvar vid borttagning av artikeln.
            // Den kan rensas separat utan att riskera andra filer.
            if ($("news-edit-id").value === article.id) resetNewsForm();
            await loadStaffNews();
            staffNewsNotice("Nyheten har tagits bort.");
        });
        if (article.published) {
            const view = element("a", "outline-button", "Visa artikel");
            view.href = "nyhet.html?id=" + encodeURIComponent(article.id);
            view.target = "_blank";
            view.rel = "noopener noreferrer";
            actions.append(view);
        }
        actions.append(edit, del);
        card.append(actions);
        list.append(card);
    }
}
async function loadStaffNews() {
    const token = ++staffNewsToken;
    staffNewsNotice("Hämtar nyheter…");
    const { data, error } = await supabase.from("news_articles")
        .select("id,title,summary,body,image_path,hero_image_path,published,published_at,created_at")
        .order("created_at", { ascending: false });
    if (token !== staffNewsToken || $("staff-dashboard").hidden) return;
    if (error) {
        $("staff-news-list").replaceChildren(element("p", "stock-muted", "Nyheter kunde inte hämtas."));
        staffNewsNotice("Kunde inte hämta nyheter. Har du kört SQL-filen för nyheter? " + error.message, true);
        return;
    }
    staffNewsArticles = data || [];
    renderStaffNews();
    staffNewsNotice(staffNewsArticles.length + (staffNewsArticles.length === 1 ? " nyhet sparad." : " nyheter sparade."));
}
$("staff-news-refresh").addEventListener("click", () => { void loadStaffNews(); });
$("news-cancel").addEventListener("click", resetNewsForm);
$("news-published").addEventListener("change", () => {
    if (!$("news-edit-id").value) $("news-save").textContent = $("news-published").checked ? "Publicera nyhet" : "Spara utkast";
});
$("staff-news-form").addEventListener("submit", async event => {
    event.preventDefault();
    const id = $("news-edit-id").value;
    const current = staffNewsArticles.find(a => a.id === id);
    const file = $("news-image").files[0];
    const heroFile = $("news-hero-image").files[0];
    const title = $("news-title").value.trim();
    const summary = $("news-summary").value.trim();
    const body = richText.serialize(newsEditor);
    const published = $("news-published").checked;
    if (!title || !summary || !body) { staffNewsNotice("Rubrik, introduktion och artikeltext krävs.", true); return; }
    if (body.length > 60000) { staffNewsNotice("Artikeltexten är för lång (max 60 000 tecken inklusive formatering).", true); return; }
    if (inlineUploadCount > 0) { staffNewsNotice("Vänta tills bilden är färdiguppladdad.", true); return; }
    for (const chosen of [file, heroFile]) {
        if (chosen && (!["image/jpeg","image/png","image/webp"].includes(chosen.type) || chosen.size > 5*1024*1024)) {
            staffNewsNotice("Bilderna måste vara JPG, PNG eller WebP och högst 5 MB per bild.", true);
            return;
        }
    }
    const button = $("news-save");
    button.disabled = true;
    staffNewsNotice("Sparar nyheten…");
    const uploadedPaths = [];
    try {
        async function uploadImage(chosen) {
            if (!chosen) return null;
            const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[chosen.type];
            const path = crypto.randomUUID() + "." + ext;
            const { error } = await supabase.storage.from(NEWS_BUCKET).upload(path, chosen, {
                contentType: chosen.type, upsert: false, cacheControl: "3600"
            });
            if (error) throw error;
            uploadedPaths.push(path);
            return path;
        }
        const imagePath = await uploadImage(file)
            || ($("news-remove-image").checked ? null : (current?.image_path || null));
        const heroPath = await uploadImage(heroFile)
            || ($("news-remove-hero").checked ? null : (current?.hero_image_path || null));
        const payload = {
            title, summary, body,
            image_path: imagePath,
            hero_image_path: heroPath,
            published,
            published_at: published ? (current?.published_at || new Date().toISOString()) : null,
            updated_at: new Date().toISOString()
        };
        const result = id
            ? await supabase.from("news_articles").update(payload).eq("id", id).select("id")
            : await supabase.from("news_articles").insert(payload).select("id");
        if (result.error) throw result.error;
        if (!result.data?.length) throw new Error("Inga ändringar sparades. Kontrollera personalbehörigheten.");
        resetNewsForm(false);
        await loadStaffNews();
        staffNewsNotice(published ? "Nyheten är publicerad på nyhetssidan." : "Utkastet har sparats.");
    } catch (error) {
        if (uploadedPaths.length) await supabase.storage.from(NEWS_BUCKET).remove(uploadedPaths);
        staffNewsNotice("Kunde inte spara nyheten: " + (error.message || "Okänt fel"), true);
    } finally { button.disabled = false; }
});

const newsletterEditor = initNewsletter(supabase);

// Client-side workspace navigation; authentication and RLS remain unchanged.
const staffSections = {
    overview: "Översikt",
    orders: "Beställningar",
    stock: "Lager & leveranser",
    analytics: "Försäljning & analys",
    news: "Nyheter",
    newsletter: "Nyhetsbrev",
    calendar: "Kalendarium"
};
function selectStaffSection(section, updateHistory = true) {
    const target = Object.prototype.hasOwnProperty.call(staffSections, section) ? section : "overview";
    document.querySelectorAll("[data-staff-panel]").forEach(panel => {
        panel.hidden = panel.dataset.staffPanel !== target;
    });
    document.querySelectorAll("[data-staff-view]").forEach(button => {
        const active = button.dataset.staffView === target;
        button.classList.toggle("is-active", active);
        if (active) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
    });
    $("staff-active-section-heading").textContent = staffSections[target];
    if (target === "newsletter") newsletterEditor.open();
    if (updateHistory) {
        const url = new URL(window.location.href);
        url.hash = "panel-" + target;
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
}
function staffSectionFromHash() {
    const match = /^#panel-([a-z]+)$/.exec(window.location.hash);
    return match && Object.prototype.hasOwnProperty.call(staffSections, match[1]) ? match[1] : "overview";
}
document.querySelectorAll("[data-staff-view]").forEach(button => {
    button.addEventListener("click", () => {
        selectStaffSection(button.dataset.staffView);
        $("staff-active-section-heading").scrollIntoView({ block: "start", behavior: "auto" });
    });
});
window.addEventListener("hashchange", () => {
    if (!$("staff-dashboard").hidden) selectStaffSection(staffSectionFromHash(), false);
});

function showDashboard(user) {
    if (recoveryMode) return;
    const email = user.email || "";
    const first = email.split("@")[0].split(".")[0] || "kollega";
    $("staff-name").textContent = first.charAt(0).toLocaleUpperCase("sv") + first.slice(1);
    $("staff-email").textContent = email;
    $("auth-layout").hidden = true;
    $("staff-dashboard").hidden = false;
    selectStaffSection(staffSectionFromHash(), false);
    showMessage();
    void loadOrders();
    void loadStock();
    void loadAnalytics();
    void loadStaffCalendar();
    void loadStaffNews();
}

async function renderSession(session) {
    const seq = ++renderSequence;
    if (recoveryMode) {
        if (session?.user && recoveryVerified) {
            showAuthView("recovery-view");
        } else {
            showAuthView("login-view");
            showMessage("Återställningslänken kunde inte verifieras eller har gått ut. Begär en ny länk via Glömt lösenordet.");
        }
        return;
    }
    if (!session?.user) {
        showAuthView("login-view");
        return;
    }
    try {
        const membership = await getActiveStaffMembership(session.user.id);
        if (seq !== renderSequence || recoveryMode) return;
        if (!membership) {
            showAuthView("login-view");
            showMessage("Ditt konto är inloggat men har inte personalbehörighet. Be administratören lägga till dig i Supabase.");
            return;
        }
        showDashboard(session.user);
    } catch (error) {
        if (seq !== renderSequence || recoveryMode) return;
        showAuthView("login-view");
        showMessage("Kunde inte kontrollera personalbehörigheten. Databasmigrationen kanske inte har körts ännu.");
        console.error("Staff membership lookup failed:", error.message);
    }
}

function setWorking(button, working, label) {
    button.disabled = working;
    button.textContent = working ? "Arbetar…" : label;
}

$("login-form").addEventListener("submit", async event => {
    event.preventDefault();
    const button = $("login-submit");
    showMessage();
    setWorking(button, true, "Logga in ↗");
    try {
        clearPersistentStaffSession();
        rememberStaff = $("login-remember").checked;
        const { data, error } = await supabase.auth.signInWithPassword({
            email: $("login-email").value.trim(),
            password: $("login-password").value
        });
        $("login-password").value = "";
        if (error) throw error;
        await renderSession(data.session);
    } catch (error) {
        clearPersistentStaffSession();
        showMessage("Kunde inte logga in. Kontrollera e-postadress och lösenord och försök igen.");
        console.error("Supabase login failed:", error.message);
    } finally {
        setWorking(button, false, "Logga in ↗");
    }
});

$("show-forgot").addEventListener("click", () => {
    $("forgot-email").value = $("login-email").value;
    showAuthView("forgot-view");
});
$("back-to-login").addEventListener("click", () => showAuthView("login-view"));

$("forgot-form").addEventListener("submit", async event => {
    event.preventDefault();
    const button = $("forgot-submit");
    showMessage();
    setWorking(button, true, "Skicka återställningslänk ↗");
    try {
        const { error } = await supabase.auth.resetPasswordForEmail($("forgot-email").value.trim(), {
            redirectTo: recoveryRedirectUrl
        });
        if (error) throw error;
        showMessage("Om adressen finns registrerad skickas en återställningslänk. Kontrollera även skräpposten.", "success");
    } catch (error) {
        showMessage("Det gick inte att skicka mejlet just nu. Försök igen senare eller kontakta administratören.");
        console.error("Password reset failed:", error.message);
    } finally {
        setWorking(button, false, "Skicka återställningslänk ↗");
    }
});

$("recovery-form").addEventListener("submit", async event => {
    event.preventDefault();
    const password = $("new-password").value;
    if (password !== $("confirm-password").value) {
        showMessage("Lösenorden matchar inte.");
        return;
    }
    const button = $("recovery-submit");
    setWorking(button, true, "Spara nytt lösenord ↗");
    try {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        $("recovery-form").reset();
        recoveryMode = false;
        recoveryVerified = false;
        clearRecoveryUrl();
        // En återställningslänk skapar en kortvarig session. Logga ut efter
        // lösenordsbytet så att användaren loggar in med sitt nya lösenord.
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) throw signOutError;
        $("login-form").reset();
        showAuthView("login-view");
        showMessage("Lösenordet är uppdaterat. Logga in med ditt nya lösenord.", "success");
    } catch (error) {
        showMessage("Det gick inte att uppdatera lösenordet. Be om en ny återställningslänk och försök igen.");
        console.error("Password update failed:", error.message);
    } finally {
        setWorking(button, false, "Spara nytt lösenord ↗");
    }
});

$("logout-button").addEventListener("click", async () => {
    const button = $("logout-button");
    button.disabled = true;
    const { error } = await supabase.auth.signOut();
    button.disabled = false;
    if (error) {
        window.alert("Det gick inte att logga ut. Försök igen.");
        return;
    }
    $("login-form").reset();
    showAuthView("login-view");
});

// Prenumerera före getSession så att återställningslänkar fångas upp.
supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
        recoveryMode = true;
        recoveryVerified = true;
    }
    if (event === "SIGNED_OUT" && !recoveryMode) recoveryVerified = false;
    // Den särskilda återställnings-URL:en tar alltid företräde framför
    // INITIAL_SESSION/SIGNED_IN, som annars kan visa dashboarden.
    queueMicrotask(() => { void renderSession(session); });
});

(async () => {
    try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        await renderSession(data.session);
    } catch (error) {
        showAuthView("login-view");
        showMessage("Kunde inte ansluta till inloggningstjänsten. Ladda om sidan och försök igen.");
        console.error("Supabase session failed:", error.message);
    }
})();
