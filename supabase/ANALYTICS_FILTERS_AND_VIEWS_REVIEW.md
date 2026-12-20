# SpinRoll: Försäljning & analys – granskningsförslag (2026-12-20)

**Bas:** NPChicken/website, main, 78c193f810be65a54cb67a529923b86a681a184a. Hämtade originalfiler verifierades mot GitHubs blob-SHA. Inget har pushats, installerats eller körts i produktion.

## Funktion
- Samma personalvy och samma SVG-diagram, nu samordnade rader med gemensam datumaxel och separata skalor. Betalda ordrar och inlägg visas först; aktivera sålda exemplar, försäljning och visningar separat. Visningar är avstängda från början. Perioderna 30/90/365 dagar kvarstår; 365 grupperas i sjudagarsintervall.
- Kanalval filtrerar sociala inlägg och visningar, inte ordrar/exemplar/försäljning. Postlistan följer kanalvalet. Manuell registrering och tidigare rättigheter är oförändrade.
- Alla försäljningssiffror gäller fortfarande Stripe-testköp; vinstkort och produktberäkning påverkas inte. Kortens summering är fortfarande totalt över historiken, inte vald diagramperiod.
- Visningar är senaste ackumulerade mätning per **publiceringsdatum**, inte dagliga visningar, inte räckvidd eller tillskrivna köp. × betyder att värde saknas helt/delvis; noll är en faktisk mätning. Mättid visas i postlistan. Instagram views är organiska och kan vara fördröjda; plattformarnas mått är inte identiska.
- Ingen testdata i produktionskod eller SQL. Offlineförhandsvisningen genereras från riktiga ändrade HTML/CSS/JS med Supabase-mock; testdata är märkta och skrivningar sker endast i minnet.

## Datamodell och API
Befintliga RPC:er sales_profit_by_product och sales_trend_by_day återanvänds. Trend-RPC returnerar redan orders_count, units_sold och sales_ore.
marketing_posts behåller id, channel, title, published_at, post_url, source, external_id. Ny nullable view_count (bigint), views_fetched_at (timestamptz), parconstraint; manuella poster har inga officiella visningsvärden. Befintligt RLS och unika (source,external_id) behålls. Workern gör upsert, delar upp poster med/utan mätning så saknade nya värden inte skrivs som 0 eller null över tidigare värde. social_sync_status återanvänds. Manuella poster med identisk länk matchas inte automatiskt mot API-post; granska möjliga dubletter manuellt innan framtida sammanslagning.

### Instagram @spinrolluf
1. Kontrollera Business/Creator-konto. Meta Developer-app, Instagram API med Instagram Login; ingen kopplad Facebook-sida krävs. Ge instagram_business_basic för media och instagram_business_manage_insights för views. Standard Access för egna/administrerade testkonton tillagda i appen; vid konton utanför appens roller följ Advanced Access/App Review och eventuell företagsverifiering.
2. Genomför OAuth med godkänd redirect, state och serverbaserat kodutbyte. Förvara långlivad token i Cloudflare Secrets som INSTAGRAM_ACCESS_TOKEN och sätt upp förnyelse innan den löper ut. Skicka inte token i chatten, GitHub eller frontend.
3. Befintlig Worker kontrollerar användarnamnet, läser /me/media och paginerar senaste 30 dagar. För varje post hämtar den /{media-id}/insights?metric=views när INSTAGRAM_INSIGHTS_API_VERSION anges. Meta anger v27.0 vid granskningen; bekräfta versionen i appen och testa först i staging. Utan version hämtas metadata utan visningar. API:s tomma data behandlas som okänd; det nya värdet kan vara noll. Vid insightsfel fortsätter metadataimporten och status markerar problemet.
4. Kontrollera 3 feed/reel-poster och jämför med appens organiska, ackumulerade visningar. Observera att Stories, annonsvisningar och karusellens enskilda barn inte ingår i denna implementation. Verifiera gränser och Worker-budget före Cron.

### TikTok @spinroll.uf
1. Skapa TikTok Developer-app med Login Kit och Display API. Begär user.info.basic och video.list, godkänn appens produkt/scopes och auktorisera kontot med OAuth (redirect/state/serverbaserat utbyte). Display API läser publika videor.
2. Sätt TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET, TIKTOK_INITIAL_REFRESH_TOKEN som Secrets, bind privat SOCIAL_TOKENS KV. Sätt **TIKTOK_EXPECTED_OPEN_ID** (nu obligatoriskt för att undvika fel konto) till rätt ID från godkänt kodutbyte. Rotera refresh token via befintlig Worker.
3. /v2/video/list/ med fields=id,create_time,title,share_url,view_count och max_count 20. Följ cursor. view_count mappas till view_count och mättid. Kontrollera kontots ID och tre riktiga poster.
4. Kontrollera att TikToks appgodkännande och villkor täcker det interna analysanvändningsfallet innan skarp aktivering. Testa förnyelse/återkallad behörighet; undvik konkurrerande refresh-jobb. Cloudflare KV:s eventual consistency innebär att man bör använda serialiserad körning eller Durable Object vid fler instanser.

### Steg före produktionsgodkännande
1. Applicera patch på lokal kopia av main. Kontrollera att main inte ändrats, granska diff, öppna offline-preview. Inga konton behövs.
2. Ta backup och kontrollera att tidigare migrationer 20261128050000 och 20261128070000 är installerade i **staging**. Kör 20261220140000 där, före Worker-deploy. Verifiera RLS med anon, ej aktiv personal, aktiv personal och service role; försök skriva officiellt värde från vanlig personal, ska nekas. Testa constraint med null/null, 0 + timestamp, negativt värde, manuell post med officiellt värde. Testa upsert två gånger, även ett saknat nytt värde efter tidigare känt värde. Befintliga tabellupserts måste bekräftas mot riktig PostgREST; mock testade endast request-payload.
3. Sätt stage-Workerns SUPABASE_URL till stagingprojektets URL (den nya konfigurationsvariabeln skriver över den befintliga produktionsbasen). Verifiera URL:n innan första körning; använd ALDRIG stage-nyckel mot produktion. Anslut officiella konton i ett isolerat test, kör Cron manuellt, kontrollera poster och status utan loggning av secrets. Kontrollera gränsfall: scopes nekade, API-fel, rate limit, avbruten pagination, token förnyad och fel konto. Worker har idag 30 dagars importfönster, 10/20 sidors tak och inga retries; planera backoff, cursor-checkpoints, Worker-subrequestbudget och kontrollerad backfill före en större skarp import.
4. När verifierat, och endast efter Julius godkännande: migrera produktionsdb, publicera personalfilerna, deploya separat worker (inte Stripe eller newsletter), aktivera 0 */6 * * * Cron. Inga secrets i repo. Kontrollera loggar och social_sync_status; återställ frontend/Worker vid fel, behåll nullable kolumner så att data inte förstörs.
5. Vid framtida behov av faktiska dagliga visningar: skapa separat snapshot-tabell med post-id + measured_at, beräkna differenser med kontroll för nedräkning/återställningar. För historik >30 dagar som redan ligger i marketing_posts visas senaste sparade värde; äldre poster uppdateras inte av dagens Worker. Den befintliga frontendgränsen är max 500 poster, den nya UI:n varnar om gränsen nås. Full backfill/sidindelning kan göras i nästa iteration.

## Test
Från repots rot:
- node --check personal.js
- node --check cloudflare/spinroll-social-sync.js
- node --test tests/analytics-dom.test.mjs tests/social-sync.test.mjs
- python tests/build-analytics-preview.py (öppna tests/analytics-preview.html lokalt)
- Valfritt: pip install playwright; python -m playwright install chromium; python tests/analytics-browser.py

Utfört här: båda syntaxkontroller, git diff --check, fyra gröna Node-tester (DOM-simulering med faktisk markup/renderare, summering, period/kanal, noll vs okänd, API-simulering/pagination, upsert payload, fel konto, refresh). Fullt Chromium-test kunde inte starta på denna maskin eftersom Chromium-binären saknas. Browser-testfilen medföljer; inga live-API- eller SQL-test körda. Ingen visuell verifiering av den verkliga personalsidans layout ännu.

## Officiella källor kontrollerade 2026-12-20
- Meta Instagram Login: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login
- Meta Instagram Media Insights (version, scope, views, lifetime, begränsningar): https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media/insights
- TikTok Display API: https://developers.tiktok.com/docs/en/display-api-get-started/
- TikTok List Videos: https://developers.tiktok.com/docs/en/tiktok-api-v2-video-list
- TikTok Video Object: https://developers.tiktok.com/docs/en/tiktok-api-v2-video-object
- TikTok Token Security: https://developers.tiktok.com/docs/en/login-kit-manage-user-access-tokens
