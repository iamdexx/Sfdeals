// Posts the seller form to the Pages Function. Fields: market, src_metro, src_situation, src_path (attribution),
// address, name, phone, email, situation (free text), consent, website (honeypot).
document.querySelectorAll("form[data-seller-form]").forEach(function (f) {
  f.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var msg = f.querySelector(".msg"), btn = f.querySelector("button");
    var body = Object.fromEntries(new FormData(f).entries());
    body.consent = !!body.consent;
    msg.textContent = "Sending...";
    btn.disabled = true;
    try {
      var r = await fetch("/api/inbound", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (r.ok) { msg.textContent = "Thank you. We will be in touch. If you would rather not hear from us, just let us know."; f.reset(); }
      else { msg.textContent = "Something went wrong. Please try again or email us instead."; }
    } catch (e) { msg.textContent = "Something went wrong. Please try again or email us instead."; }
    btn.disabled = false;
  });
});
