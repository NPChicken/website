/* SpinRoll article rich text shared by the staff editor and public pages.
   Only a small set of safe tags and explicitly trusted image URLs are rendered.
   Existing plain-text articles continue to work unchanged. */
(() => {
    const PREFIX = "<!--spinroll-richtext-v1-->";
    const IMAGE_BASE = "https://bevemgjmcdkcbtsxezsa.supabase.co/storage/v1/object/public/news-images/";
    const allowed = new Set(["P", "DIV", "BR", "STRONG", "B", "EM", "I", "U", "H2", "H3", "UL", "OL", "LI", "A", "IMG", "BLOCKQUOTE", "FIGURE", "FIGCAPTION"]);
    const block = new Set(["P", "DIV", "H2", "H3", "UL", "OL", "LI", "BLOCKQUOTE", "FIGURE", "FIGCAPTION"]);
    function trustedImage(value) {
        try {
            const url = new URL(value);
            return url.href.startsWith(IMAGE_BASE) && url.pathname.length > new URL(IMAGE_BASE).pathname.length
                && !url.username && !url.password && !url.search && !url.hash;
        } catch { return false; }
    }
    function trustedLink(value) {
        try {
            const url = new URL(value, location.href);
            return ["https:", "http:"].includes(url.protocol) ? url.href : null;
        } catch { return null; }
    }
    function cleanNode(source, doc) {
        if (source.nodeType === Node.TEXT_NODE) return doc.createTextNode(source.textContent);
        if (source.nodeType !== Node.ELEMENT_NODE) return null;
        const name = source.tagName.toUpperCase();
        const wrapper = allowed.has(name) ? doc.createElement(name.toLowerCase()) : doc.createDocumentFragment();
        if (name === "IMG") {
            if (!trustedImage(source.getAttribute("src"))) return null;
            wrapper.setAttribute("src", source.getAttribute("src"));
            wrapper.setAttribute("alt", (source.getAttribute("alt") || "").slice(0, 200));
            wrapper.setAttribute("loading", "lazy");
            wrapper.setAttribute("decoding", "async");
            return wrapper;
        }
        if (name === "BR") return wrapper;
        if (name === "A") {
            const href = trustedLink(source.getAttribute("href") || "");
            if (!href) return cleanChildren(source, doc);
            wrapper.href = href;
            wrapper.rel = "noopener noreferrer";
        }
        wrapper.append(cleanChildren(source, doc));
        return wrapper;
    }
    function cleanChildren(source, doc) {
        const fragment = doc.createDocumentFragment();
        for (const child of source.childNodes) {
            const safe = cleanNode(child, doc);
            if (safe) fragment.append(safe);
        }
        return fragment;
    }
    function fromHtml(html) {
        const parsed = new DOMParser().parseFromString(html, "text/html");
        const output = document.createElement("div");
        output.append(cleanChildren(parsed.body, document));
        return output;
    }
    function fromLegacy(value) {
        const output = document.createElement("div");
        for (const part of String(value || "").split(/\n\s*\n/)) {
            if (!part.trim()) continue;
            const p = document.createElement("p");
            p.textContent = part.trim();
            output.append(p);
        }
        return output;
    }
    function render(value, target) {
        const text = String(value || "");
        const safe = text.startsWith(PREFIX)
            ? fromHtml(text.slice(PREFIX.length))
            : fromLegacy(text);
        target.replaceChildren(...Array.from(safe.childNodes));
    }
    function serialize(editor) {
        const safe = fromHtml(editor.innerHTML);
        const text = safe.textContent.trim();
        const hasImages = safe.querySelector("img");
        if (!text && !hasImages) return "";
        return PREFIX + safe.innerHTML;
    }
    window.SpinrollRichText = { PREFIX, IMAGE_BASE, render, serialize, trustedImage, trustedLink };
})();
