/* SpinRolls publika nyhetsflöde. Visar bara publicerade artiklar. */
(() => {
    const base = "https://bevemgjmcdkcbtsxezsa.supabase.co";
    const key = "sb_publishable_oOX7KHJwEIGkdiy9ZwMsgw_UlMpW6fA";
    const list = document.getElementById("news-articles");
    const empty = document.querySelector(".news-empty");
    const status = document.getElementById("news-load-status");
    if (!list || !empty) return;

    const dateFmt = new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "long", year: "numeric" });
    function node(tag, className, text) {
        const el = document.createElement(tag);
        el.className = className || "";
        if (text !== undefined) el.textContent = text;
        return el;
    }
    const publicImageUrl = path => base + "/storage/v1/object/public/news-images/" + encodeURIComponent(path);
    function render(item) {
        const article = node("article", "news-entry");
        const link = node("a", "news-entry-link");
        link.href = "nyhet.html?id=" + encodeURIComponent(item.id);
        if (item.image_path || item.hero_image_path) {
            const image = node("img", "news-entry-image");
            image.src = publicImageUrl(item.image_path || item.hero_image_path);
            image.alt = "Bild till " + item.title;
            image.loading = "lazy";
            image.decoding = "async";
            link.append(image);
        }
        const details = node("div", "news-entry-content");
        const time = node("time", "news-entry-date", dateFmt.format(new Date(item.published_at)));
        time.dateTime = item.published_at;
        details.append(time, node("h3", "news-entry-title", item.title),
            node("p", "news-entry-summary", item.summary),
            node("span", "news-entry-read", "Läs hela nyheten"));
        link.append(details);
        article.append(link);
        return article;
    }
    async function load() {
        try {
            const q = "/rest/v1/news_articles?select=id,title,summary,image_path,hero_image_path,published_at"
                + "&published=eq.true&published_at=lte." + encodeURIComponent(new Date().toISOString())
                + "&order=published_at.desc";
            const response = await fetch(base + q, { headers: { apikey: key } });
            if (!response.ok) throw new Error("HTTP " + response.status);
            const items = await response.json();
            if (!Array.isArray(items)) throw new Error("Invalid feed response");
            list.replaceChildren(...items.map(render));
            empty.hidden = items.length > 0;
            if (status) status.hidden = true;
        } catch (error) {
            empty.hidden = true;
            if (status) {
                status.textContent = "Kunde inte hämta nyheterna just nu. Försök igen senare.";
                status.hidden = false;
            }
            console.error("News feed error:", error);
        }
    }
    void load();
})();
