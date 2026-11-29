/* SpinRoll UF – kalendarium.
   Lägg till era bekräftade evenemang i listan nedan.
   Datum måste vara ÅÅÅÅ-MM-DD. Slutdatum, tid, plats, beskrivning och länk är frivilliga.

   EXEMPEL (ta bort kommentartecknen och byt ut uppgifterna):
   {
     title: "Namn på evenemanget",
     date: "2027-02-15",
     endDate: "2027-02-16",
     time: "10.00–16.00",
     location: "Västerås",
     description: "Träffa oss och testa Exile!",
     url: "https://exempel.se/evenemang"
   }

   Evenemang sorteras automatiskt i datumordning.
   Passerade evenemang döljs automatiskt efter sista dagen. */
const spinrollEvents = [
];

(() => {
    const list = document.getElementById("spinroll-calendar-list");
    const empty = document.getElementById("spinroll-calendar-empty");
    const count = document.getElementById("spinroll-calendar-count");
    if (!list || !empty) return;

    const monthNames = [
        "JAN", "FEB", "MAR", "APR", "MAJ", "JUN",
        "JUL", "AUG", "SEP", "OKT", "NOV", "DEC"
    ];
    const fullMonths = [
        "januari", "februari", "mars", "april", "maj", "juni",
        "juli", "augusti", "september", "oktober", "november", "december"
    ];
    function parseDate(value) {
        if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
        const [year, month, day] = value.split("-").map(Number);
        const date = new Date(year, month - 1, day);
        if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
        return date;
    }
    function dateLabel(start, end) {
        if (!end || start.getTime() === end.getTime()) {
            return start.getDate() + " " + fullMonths[start.getMonth()] + " " + start.getFullYear();
        }
        if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
            return start.getDate() + "–" + end.getDate() + " " + fullMonths[start.getMonth()] + " " + start.getFullYear();
        }
        return start.getDate() + " " + fullMonths[start.getMonth()] + " " + start.getFullYear()
            + " – " + end.getDate() + " " + fullMonths[end.getMonth()] + " " + end.getFullYear();
    }
    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const events = spinrollEvents
        .map(event => ({ ...event, start: parseDate(event.date), end: parseDate(event.endDate || event.date) }))
        .filter(event => typeof event.title === "string" && event.title.trim() && event.start && event.end
            && event.end >= event.start && event.end >= today)
        .sort((a, b) => a.start - b.start);

    if (!events.length) {
        empty.hidden = false;
        if (count) count.textContent = "Fler datum kommer snart";
        return;
    }
    empty.hidden = true;
    if (count) count.textContent = events.length === 1 ? "1 kommande evenemang" : events.length + " kommande evenemang";

    for (const event of events) {
        const row = el("article", "spinroll-calendar-event");
        const dateBox = el("div", "spinroll-calendar-date");
        dateBox.append(el("span", "spinroll-calendar-day", String(event.start.getDate())),
            el("span", "spinroll-calendar-month", monthNames[event.start.getMonth()]));
        const info = el("div", "spinroll-calendar-info");
        info.append(el("p", "spinroll-calendar-when", dateLabel(event.start, event.end)
            + (event.time ? "  |  " + event.time : "")));
        info.append(el("h3", "spinroll-calendar-event-title", event.title));
        if (event.location) info.append(el("p", "spinroll-calendar-place", event.location));
        if (event.description) info.append(el("p", "spinroll-calendar-description", event.description));
        row.append(dateBox, info);
        if (event.url) {
            try {
                const linkUrl = new URL(event.url, location.href);
                if (["https:", "http:"].includes(linkUrl.protocol)) {
                    const link = el("a", "spinroll-calendar-link", "Läs mer");
                    link.href = linkUrl.href;
                    link.rel = "noopener noreferrer";
                    if (linkUrl.origin !== location.origin) link.target = "_blank";
                    row.append(link);
                }
            } catch { /* Ogiltig länk utelämnas. */ }
        }
        list.append(row);
    }
})();
