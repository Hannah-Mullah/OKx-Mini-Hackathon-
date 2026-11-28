// Sign-up now happens in the platform flow.
location.replace('signin.html');

// Sign-up form for the hackathon demo. Nothing is sent or stored:
// on a valid submit it shows the confirmation and links to the chat demo.
(() => {
  const form = document.getElementById('signup-form');
  const success = document.getElementById('success');
  const startOnly = document.querySelector('[data-start-only]');

  // "Join one" hides the group-setup fields.
  form.addEventListener('change', (e) => {
    if (e.target.name === 'mode') startOnly.hidden = e.target.value === 'join';
  });

  // SA mobile: 9 digits after +27, starting 6, 7 or 8 (a leading 0 is dropped).
  const phoneOk = (v) => /^[678]\d{8}$/.test(v.replace(/\D/g, '').replace(/^0/, ''));

  const checks = {
    name: (f) => f.elements.name.value.trim().length > 0,
    phone: (f) => phoneOk(f.elements.phone.value),
    group: (f) => f.elements.group.value.trim().length > 0,
    amount: (f) => startOnly.hidden || Number(f.elements.amount.value) >= 50,
    consent: (f) => f.elements.consent.checked,
  };

  function showError(key, bad) {
    const el = form.elements[key];
    const msg = document.getElementById(`${key}-error`);
    msg.hidden = !bad;
    el.setAttribute('aria-invalid', String(bad));
    if (bad) el.setAttribute('aria-describedby', `${key}-error`);
    else if (key === 'phone') el.setAttribute('aria-describedby', 'phone-hint');
    else el.removeAttribute('aria-describedby');
  }

  // Re-check a field once the user leaves it, and live after a first error.
  Object.keys(checks).forEach((key) => {
    const el = form.elements[key];
    const run = () => showError(key, !checks[key](form));
    el.addEventListener('blur', run);
    el.addEventListener('input', () => { if (el.getAttribute('aria-invalid') === 'true') run(); });
    el.addEventListener('change', () => { if (el.getAttribute('aria-invalid') === 'true') run(); });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const failed = Object.keys(checks).filter((key) => !checks[key](form));
    Object.keys(checks).forEach((key) => showError(key, failed.includes(key)));
    if (failed.length) { form.elements[failed[0]].focus(); return; }

    success.querySelector('[data-name]').textContent = form.elements.name.value.trim();
    success.querySelector('[data-group]').textContent = form.elements.group.value.trim();
    form.hidden = true;
    success.hidden = false;
    success.focus();
  });
})();
