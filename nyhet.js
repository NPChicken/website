/* Individual published news article. id is a stable shareable URL. */
(() => {
    const base = "https://bevemgjmcdkcbtsxezsa.supabase.co";
    const key = "sb_publishable_oOX7KHJwEIGkdiy9ZwMsgw_UlMpW6fA";
    const id = new URLSearchParams(location.search).get("id");
    const article = document.getElementById("news-story");
    const message = document.getElementById("news-story-feedback");
    const hero = document.getElementById("news-story-hero");
    const image = document.getElementById("news-story-hero-img");
    if (!article || !message) return;
    const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id || "");
    if (!validId) {
        message.textContent = "Nyheten hittades inte. Kontrollera länken eller gå tillbaka till nyheterna.";
        return;
    }
    async function load() {
        try {
            const q = "/rest/v1/news_articles?select=title,summary,body,image_path,hero_image_path,published_at"
                + "&id=eq." + encodeURIComponent(id) + "&published=eq.true"
                + "&published_at=lte." + encodeURIComponent(new Date().toISOString()) + "&limit=1";
            const response = await fetch(base + q, { headers: { apikey: key } });
            if (!response.ok) throw new Error("HTTP " + response.status);
            const rows = await response.json();
            if (!Array.isArray(rows)) throw new Error("Ogiltigt svar");
            const data = rows[0];
            if (!data) {
                message.textContent = "Nyheten finns inte eller är inte längre publicerad.";
                return;
            }
            document.title = data.title + " | SpinRoll UF";
            document.querySelector('meta[name="description"]').content = data.summary;
            document.getElementById("news-story-title").textContent = data.title;
            document.getElementById("news-story-summary").textContent = data.summary;
            const date = new Date(data.published_at);
            const time = document.getElementById("news-story-date");
            time.dateTime = data.published_at;
            time.textContent = new Intl.DateTimeFormat("sv-SE", {
                day: "numeric", month: "long", year: "numeric"
            }).format(date);

            const path = data.hero_image_path || data.image_path;
            if (path) {
                image.src = base + "/storage/v1/object/public/news-images/" + encodeURIComponent(path);
                image.alt = "Omslagsbild till " + data.title;
                hero.hidden = false;
            }
            const content = document.getElementById("news-story-body");
            const paragraphs = data.body.split(/\n\s*\n/);
            content.replaceChildren();
            for (const paragraph of paragraphs) {
                if (!paragraph.trim()) continue;
                const p = document.createElement("p");
                p.textContent = paragraph.trim();
                content.append(p);
            }
            article.hidden = false;
            message.hidden = true;
        } catch (error) {
            message.textContent = "Nyheten kunde inte hämtas just nu. Försök igen senare.";
            console.error("Unable to load SpinRoll news:", error);
        }
    }
    void load();
})();
