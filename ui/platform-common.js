// Shared helpers for the platform pages. The sign-in token lives in
// sessionStorage, so two tabs on one laptop can be two different members.
const store = {
  get token() { try { return sessionStorage.getItem('sv-token'); } catch { return null; } },
  set token(v) { try { v ? sessionStorage.setItem('sv-token', v) : sessionStorage.removeItem('sv-token'); } catch {} },
};

async function api(path, body) {
  const res = await fetch(`/api/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(store.token ? { Authorization: `Bearer ${store.token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong');
    err.status = res.status;
    throw err;
  }
  return data;
}

// textContent only, so nothing a member types can inject HTML.
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
const $ = (id) => document.getElementById(id);
const shortAddr = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '');
const avax = (v) => `${Number(v || 0).toFixed(4)} AVAX`;
const PHASES = { chatting: 'Chatting', review: 'Waiting for agreement', deploying: 'Creating contract', live: 'Live' };

function signedOut() {
  store.token = null;
  location.replace('signin.html' + location.search);
}

// Invite panel: real QR code, link, copy and WhatsApp share.
async function showInvite(box, id, name) {
  const { baseUrl } = await api('info');
  // A phone can't open "localhost", so use the laptop's network address.
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const url = `${local ? baseUrl : location.origin}/signin.html?invite=${encodeURIComponent(id)}`;
  const qrBox = el('div', 'invite-qr');
  if (window.qrcode) {
    const qr = window.qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    qrBox.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); // library output only
    qrBox.setAttribute('role', 'img');
    qrBox.setAttribute('aria-label', `QR code to join ${name}`);
  } else {
    qrBox.textContent = 'QR code unavailable. Use the link below.';
  }
  const link = el('p', 'invite-url', url);
  const copy = el('button', 'btn-soft', 'Copy link');
  copy.type = 'button';
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(url); copy.textContent = 'Copied ✓'; }
    catch { getSelection().selectAllChildren(link); copy.textContent = 'Press Ctrl+C'; }
  };
  const share = el('a', 'btn-soft btn-wa', 'Share on WhatsApp');
  share.href = `https://wa.me/?text=${encodeURIComponent(`Join our stokvel "${name}": ${url}`)}`;
  share.target = '_blank';
  share.rel = 'noopener';
  const open = el('a', 'btn-submit', 'Join group');
  open.href = `room.html?s=${encodeURIComponent(id)}`;
  const actions = el('div', 'invite-actions');
  actions.append(copy, share);
  box.replaceChildren(el('h2', 'form-title', `Invite to ${name}`), el('p', 'form-note', 'Members scan this on the same Wi-Fi or hotspot as this laptop.'), qrBox, link, actions, open);
}
