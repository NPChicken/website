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
