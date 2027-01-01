/* Skalar startsidan efter skärmens bredd. 1366 px = 13-tums iPad i liggande läge. */
(() => {
    const sida = document.documentElement;
    function skala() {
        const bredd = sida.clientWidth;
        const skalad = bredd >= 1100;
        sida.classList.toggle("skalad", skalad);
        sida.style.setProperty("--skala", skalad ? bredd / 1366 : 1);
    }
    skala();
    window.addEventListener("resize", skala);
    document.addEventListener("DOMContentLoaded", skala);
    window.addEventListener("load", skala);
})();

/* Girlanderna fästs vid avsnitten, en bit i taget. Blir ett avsnitt högre eller
   lägre hos någon besökare följer teckningen med, så att felet inte växer nedåt. */
(() => {
    // Var avsnitten börjar i teckningen (px vid 1366 px bredd).
    const ankare = [
        [".kop-sektion h2", 979],
        [".snabbfakta", 1646],
        [".spinroll-vision", 2094],
        [".spinroll-games", 3338],
        [".spinroll-social", 4565],
        [".spinroll-calendar", 5423],
        [".spinroll-footer", 6200]
    ];
    const HOJD = 6684;

    function placera() {
        const lager = document.querySelector(".girlanger");
        const sida = document.documentElement;
        if (!lager || !sida.classList.contains("skalad")) return;

        const bredd = sida.clientWidth;
        const k = bredd / 1366;
        const punkter = [[0, 0]];
        for (const [valjare, ritad] of ankare) {
            const del = document.querySelector(valjare);
            if (del) punkter.push([ritad, del.getBoundingClientRect().top + window.scrollY]);
        }
        const [sistRitad, sistVerklig] = punkter[punkter.length - 1];
        punkter.push([HOJD, sistVerklig + (HOJD - sistRitad) * k]);

        const bilder = Array.from(lager.querySelectorAll("img"), (b) => `url("${b.src}")`).join(",");
        const bitar = punkter.slice(1).map(([ritadSlut, slut], i) => {
            const [ritadStart, start] = punkter[i];
            const skalaY = (slut - start) / (ritadSlut - ritadStart);
            const bit = document.createElement("div");
            bit.className = "girland-bit";
            bit.style.top = start + "px";
            bit.style.height = (slut - start) + "px";
            bit.style.backgroundImage = bilder;
            bit.style.backgroundSize = `${bredd}px ${HOJD * skalaY}px`;
            bit.style.backgroundPosition = `0 ${-ritadStart * skalaY}px`;
            return bit;
        });
        lager.querySelectorAll(".girland-bit").forEach((bit) => bit.remove());
        lager.append(...bitar);
        lager.classList.add("delad");
    }

    let vantar = false;
    function senare() {
        if (vantar) return;
        vantar = true;
        requestAnimationFrame(() => { vantar = false; placera(); });
    }

    document.addEventListener("DOMContentLoaded", () => {
        placera();
        new ResizeObserver(senare).observe(document.body);
    });
    window.addEventListener("load", senare);
    window.addEventListener("resize", senare);
})();
