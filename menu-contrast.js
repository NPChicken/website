/* Håller hamburgerikonen i SpinRolls två varumärkesfärger.
   Undersöker vilken bakgrund som finns bakom den fasta menyknappen. */
(() => {
    const button = document.getElementById("menyknapp");
    const menu = document.getElementById("sidomeny");
    if (!button) return;

    const isPeach = color => {
        const match = color.match(/^rgba?\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)(?:\\s*,\\s*([\\d.]+))?\\s*\\)$/);
        if (!match || (match[4] !== undefined && Number(match[4]) < 0.95)) return false;
        const r = +match[1], g = +match[2], b = +match[3];
        return Math.abs(r - 242) < 18 && Math.abs(g - 201) < 18 && Math.abs(b - 158) < 18;
    };

    let queued = false;
    function update() {
        queued = false;
        // Menypanelen är vinröd, så knappen ska alltid vara persika när den är öppen.
        if (menu && menu.classList.contains("oppen")) {
            button.classList.remove("menyknapp-over-peach");
            return;
        }
        const rect = button.getBoundingClientRect();
        const x = Math.max(0, Math.min(innerWidth - 1, rect.left + rect.width / 2));
        const y = Math.max(0, Math.min(innerHeight - 1, rect.top + rect.height / 2));
        // Ignorera själva knappen vid träfftestet.
        const oldPointerEvents = button.style.pointerEvents;
        button.style.pointerEvents = "none";
        let element = document.elementFromPoint(x, y);
        button.style.pointerEvents = oldPointerEvents;
        let peach = false;
        while (element) {
            if (element instanceof HTMLElement && isPeach(getComputedStyle(element).backgroundColor)) {
                peach = true;
                break;
            }
            element = element.parentElement;
        }
        button.classList.toggle("menyknapp-over-peach", peach);
    }
    function schedule() {
        if (!queued) {
            queued = true;
            requestAnimationFrame(update);
        }
    }
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    if (menu) new MutationObserver(schedule).observe(menu, { attributes: true, attributeFilter: ["class"] });
    addEventListener("load", schedule);
    schedule();
})();
