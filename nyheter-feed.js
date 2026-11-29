/* Publika nyheter från Supabase; inga utkast exponeras. */
(() => {
    const base = "https://bevemgjmcdkcbtsxezsa.supabase.co";
    const key = "sb_publishable_oOX7KHJwEIGkdiy9ZwMsgw_UlMpW6fA";
    const container = document.getElementById("news-articles");
    const empty = document.querySelector(".news-empty");
    const status = document.getElementById("news-load-status");
    if (!container || !empty) return;

    const dateFmt = new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "long", year: "numeric" });
    const make = (tag, cls, text) => {
        const el = document.createElement(tag);
        if (cls) el.className = cls;
        if (text !== undefined) el.textContent = text;
        return el;
    };
    function renderArticle(item) {
        const article = make("article", "news-article");
        if (item.image_path) {
            const image = make("img", "news-article-image");
            // Public bucket: image_path is an internally generated object path.
            image.src = base + "/storage/v1/object/public/news-images/" + encodeURIComponent(item.image_path);
            image.alt = "Bild till " + item.title;
            image.loading = "lazy";
            image.decoding = "async";
            article.append(image);
        }
        const details = make("div", "news-article-details");
        const date = new Date(item.published_at);
        if (!Number.isNaN(date.getTime())) details.append(make("time", "news-article-date", dateFmt.format(date)));
        details.append(make("h3", "news-article-title", item.title));
        details.append(make("p", "news-article-summary", item.summary));
        const more = make("details", "news-article-more");
        const toggle = make("summary", "", "Läs hela nyheten");
        const body = make("div", "news-article-body");
        const paragraphs = item.body.split(/\n\s*\n/);
        for (const paragraph of paragraphs) {
            if (paragraph.trim()) body.append(make("p", "", paragraph.trim()));
        }
        more.append(toggle, body);
        details.append(more);
        article.append(details);
        return article;
    }
    async function load() {
        try {
            const url = base + "/rest/v1/news_articles?select=title,summary,body,image_path,published_at"
                + "&published=eq.true&published_at=lte." + encodeURIComponent(new Date().toISOString())
                + "&order=published_at.desc";
            const response = await fetch(url, { headers: { apikey: key } });
            if (!response.ok) throw new Error("HTTP " + response.status);
            const rows = await response.json();
            if (!Array.isArray(rows)) throw new Error("Ogiltigt svar");
            container.replaceChildren(...rows.map(renderArticle));
            empty.hidden = rows.length > 0;
            if (status) status.hidden = true;
        } catch (error) {
            if (status) {
                status.textContent = "Nyheterna kunde inte hämtas just nu. Försök igen senare.";
                status.hidden = false;
            }
            empty.hidden = true;
            console.error("News loading failed:", error);
        }
    }
    void load();
})();
