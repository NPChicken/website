/* First-party newsletter form and confirmation dialog. */
document.addEventListener("DOMContentLoaded", () => {
    const form = document.querySelector(".spinroll-footer #sib-form");
    const successPanel = document.querySelector(".spinroll-footer #success-message");
    if (!form || !successPanel) return;


    const popup = document.createElement("div");
    popup.id = "spinroll-newsletter-popup";
    popup.className = "spinroll-newsletter-popup";
    popup.hidden = true;
    popup.innerHTML = `
        <div class="spinroll-newsletter-backdrop"></div>
        <section class="spinroll-newsletter-dialog" role="dialog"
                 aria-modal="true" aria-labelledby="spinroll-newsletter-title"
                 aria-describedby="spinroll-newsletter-description" tabindex="-1">
            <button class="spinroll-newsletter-close" type="button"
                    aria-label="Stäng bekräftelsen">×</button>
            <svg class="spinroll-newsletter-check" width="52" height="52"
                 viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"
                 aria-hidden="true">
                <circle cx="12" cy="12" r="10"></circle>
                <path d="m7 12 3.5 3.5L17 9"></path>
            </svg>
            <h2 id="spinroll-newsletter-title">Bekräfta din e-postadress</h2>
            <p id="spinroll-newsletter-description">
                Tack för att du vill följa SpinRoll! Vi har tagit emot din anmälan.
                Öppna mejlet från oss och klicka på bekräftelselänken
                för att slutföra din prenumeration. Kolla även skräpposten
                om du inte hittar mejlet.
            </p>
            <button type="button" class="spinroll-newsletter-done">Stäng</button>
        </section>
    `;
    document.body.appendChild(popup);

    const dialog = popup.querySelector(".spinroll-newsletter-dialog");
    const closeButton = popup.querySelector(".spinroll-newsletter-close");
    const doneButton = popup.querySelector(".spinroll-newsletter-done");
    let previouslyFocused = null;
    let showing = false;

    function closePopup() {
        popup.hidden = true;
        showing = false;
        if (previouslyFocused && previouslyFocused.isConnected) {
            previouslyFocused.focus();
        }
    }

    function openPopup() {
        if (showing) return;
        showing = true;
        previouslyFocused = document.activeElement;
        popup.hidden = false;
        dialog.focus();
        form.reset();
    }

    closeButton.addEventListener("click", closePopup);
    doneButton.addEventListener("click", closePopup);
    popup.querySelector(".spinroll-newsletter-backdrop")
        .addEventListener("click", closePopup);

    document.addEventListener("keydown", event => {
        if (!showing) return;
        if (event.key === "Escape") closePopup();
        if (event.key === "Tab") {
            const focusables = [closeButton, doneButton];
            const index = focusables.indexOf(document.activeElement);
            if (event.shiftKey && index <= 0) {
                event.preventDefault();
                doneButton.focus();
            } else if (!event.shiftKey && index === focusables.length - 1) {
                event.preventDefault();
                closeButton.focus();
            }
        }
    });

    const button = form.querySelector('button[type="submit"]');
    const errorPanel = document.getElementById("error-message");
    const errorText = errorPanel.querySelector(".sib-form-message-panel__inner-text");
    button.disabled = false;
    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (button.disabled || !form.reportValidity()) return;
        errorPanel.hidden = true;
        errorPanel.classList.remove("sib-form-message-panel--active");
        button.disabled = true;
        try {
            const response = await fetch(form.action, {
                method: "POST",
                headers: {"Content-Type":"application/json"},
                credentials: "omit",
                body: JSON.stringify({
                    email: form.elements.EMAIL.value,
                    consent: form.elements.OPT_IN.checked,
                    honeypot: form.elements.email_address_check.value
                })
            });
            if (!response.ok) throw new Error(response.status === 429 ?
                "För många försök. Vänta en stund och försök igen." :
                "Det gick inte att registrera din e-postadress. Försök igen.");
            const result = await response.json();
            if (result.code !== "accepted") throw new Error("Registreringen kunde inte bekräftas.");
            openPopup();
        } catch (error) {
            errorText.textContent = error.message || "Registreringen misslyckades.";
            errorPanel.hidden = false;
            errorPanel.classList.add("sib-form-message-panel--active");
        } finally { button.disabled = false; }
    });
});
