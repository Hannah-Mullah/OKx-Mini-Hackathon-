// Live chat client. Everything shown comes from the server (server/server.js)
// over Server-Sent Events, so the laptop and phone always show the same group.
// Group chat = plain text + link previews (WhatsApp Groups API rules).
// Private bot chat = interactive messages: reply buttons and list (1:1 only).

const params = new URLSearchParams(location.search);
let me = params.get("member");
try { me ||= localStorage.getItem("stokvelMember"); } catch {}
if (!me) location.replace("join.html");

let S = null;               // latest state from the server
let active = "group";       // which chat is open
const seen = { group: 0, dm: 0 };
const answered = new Set(); // interactive messages this device already answered
const $ = (id) => document.getElementById(id);
const $messages = $("messages");

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const post = (url, body) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ member: me, ...body }) });
const colourFor = (id) => `c${(S.members.findIndex((m) => m.id === id) % 6) + 1}`;
const initials = (name) => name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

// ---------------------------------------------------------------- messages
function bubbleRow({ out, name, colour, avatar, first, botTag }) {
  const row = el("div", `msg ${out ? "msg--out" : "msg--in"}${first ? " msg--first" : ""}`);
  if (!out) {
    const av = el("div", "msg__avatar", avatar);
    if (botTag) { av.style.background = "var(--accent-soft)"; av.style.color = "var(--accent-strong)"; }
    row.append(av);
  }
  const body = el("div", "msg__body");
  const b = el("div", "bubble");
  if (!out && first && name) {
    const s = el("div", `bubble__sender ${colour}`, name);
    if (botTag) s.append(el("span", "bot-tag", "bot"));
    b.append(s);
  }
  body.append(b);
  row.append(body);
  return { row, b };
}

function addTime(b, time, out) {
  const t = el("span", "bubble__time", time);
  if (out) t.append(el("span", "tick tick--read", "✓✓"));
  b.append(t);
}

function renderMessage(m, prevSender) {
  if (m.type === "system") return el("div", "system", m.text);
  const isBot = m.from === "bot";
  const out = m.from === me || m.from === "me";
  const sender = isBot ? "bot" : out ? "me" : m.from;
  const { row, b } = bubbleRow({
    out, first: sender !== prevSender, botTag: isBot,
    name: isBot ? "Stokvel Vault" : m.name, colour: isBot ? "c3" : colourFor(m.from),
    avatar: isBot ? "SV" : initials(m.name || "?"),
  });

  if (m.type === "buttons" || m.type === "list") {
    b.classList.add("bubble--ia");
    if (m.header) b.append(el("div", "ia__header", m.header));
    b.append(el("div", "ia__body bubble__text", m.text));
    if (m.footer) b.append(el("div", "ia__footer", m.footer));
    addTime(b, m.time, out);
    const stale = !S.version || m.version !== S.version.n || S.phase !== "negotiating";
    const done = stale || answered.has(m.id);
    const box = el("div", "ia__btns");
    if (m.type === "buttons") {
      m.buttons.forEach((btn) => {
        const icon = btn.id === "view" ? "↗" : "↩";
        const x = el("button", "ia__btn", `${icon} ${btn.title}`);
        x.disabled = done && btn.id !== "view";
        x.onclick = () => {
          if (btn.id === "view") return window.open(`contract.html?v=${m.version}`, "_blank");
          answered.add(m.id);
          post("/api/action", { id: btn.id, version: m.version });
        };
        box.append(x);
      });
    } else {
      const x = el("button", "ia__btn", `☰ ${m.button}`);
      x.disabled = done;
      x.onclick = () => openSheet(m.button, m.sections, (rowId) => { answered.add(m.id); post("/api/action", { id: rowId, version: m.version }); });
      box.append(x);
    }
    b.append(box);
    return row;
  }

  b.append(el("div", "bubble__text", m.text));
  if (m.link) {
    const a = el("a", "link-preview");
    a.href = m.link.url; a.target = "_blank";
    a.append(el("div", "link-preview__title", m.link.title), el("div", "link-preview__desc", m.link.desc), el("div", "link-preview__domain", location.host));
    b.insertBefore(a, b.lastChild);
  }
  if (m.tx) {
    const a = el("a", "tx-link", `View on Snowtrace ↗ ${m.tx.hash.slice(0, 10)}…`);
    a.href = m.tx.url; a.target = "_blank"; a.rel = "noopener";
    b.append(a);
  }
  addTime(b, m.time, out);
  return row;
}

function render() {
  if (!S) return;
  const list = active === "group" ? S.group : S.dm;
  const nearBottom = $messages.scrollHeight - $messages.scrollTop - $messages.clientHeight < 120;
  let prev = null;
  $messages.dataset.chat = active;
  $messages.replaceChildren(...list.map((m) => {
    const node = renderMessage(m, prev);
    prev = m.type === "system" ? null : m.from === "bot" ? "bot" : m.from === me || m.from === "me" ? "me" : m.from;
    return node;
  }));
  if (nearBottom || list.length !== Number($messages.dataset.count || 0)) $messages.scrollTop = $messages.scrollHeight;
  $messages.dataset.count = list.length;

  const meMember = S.members.find((m) => m.id === me);
  $("meAvatar").textContent = meMember ? initials(meMember.name) : "?";
  if (active === "group") {
    $("headAvatar").textContent = "MF";
    $("headTitle").textContent = "Mokoena Family Stokvel";
    $("headSub").textContent = "Created by Stokvel Vault · " + (S.members.map((m) => (m.id === me ? "You" : m.name)).join(", ") || "no members yet");
    $("memberCap").textContent = `${S.members.length}/${S.maxMembers} members`;
  } else {
    $("headAvatar").textContent = "SV";
    $("headTitle").textContent = "Stokvel Vault";
    $("headSub").textContent = "Business account · automated assistant";
    $("memberCap").textContent = "";
  }
  $("input").placeholder = active === "group" ? 'Type a message (try: "propose")' : "Tap a button above to reply";
  $("input").disabled = active === "dm";

  // unread badges + previews in the chat list
  if ($("app").dataset.view === "chat") seen[active] = list.length; // only count as read when it's on screen
  for (const chat of ["group", "dm"]) {
    const msgs = chat === "group" ? S.group : S.dm;
    const unread = msgs.length - seen[chat];
    const badge = document.querySelector(`[data-badge="${chat}"]`);
    badge.hidden = unread <= 0;
    badge.textContent = unread;
    document.querySelector(`[data-meta="${chat}"]`).classList.toggle("row__meta--unread", unread > 0);
    const last = [...msgs].reverse().find((m) => m.text);
    if (last) document.querySelector(`[data-preview="${chat}"]`).textContent =
      (last.from === "bot" ? "Stokvel Vault: " : last.name ? `${last.name}: ` : "") + (last.header || last.text).split("\n")[0];
  }
  document.querySelectorAll(".row[data-chat]").forEach((r) => r.setAttribute("aria-current", String(r.dataset.chat === active)));
}

// ---------------------------------------------------------------- list sheet
const $sheet = $("sheet");
function openSheet(title, sections, onPick) {
  $("sheetTitle").textContent = title;
  const body = $("sheetBody");
  const send = $("sheetSend");
  body.replaceChildren();
  send.disabled = true;
  sections.forEach((sec) => {
    body.append(el("div", "sheet__section", sec.title));
    sec.rows.forEach((row) => {
      const label = el("label", "sheet__row");
      const radio = el("input");
      radio.type = "radio"; radio.name = "pick"; radio.value = row.id;
      radio.onchange = () => (send.disabled = false);
      label.append(el("span", "sheet__row-title", row.title));
      if (row.desc) label.append(el("span", "sheet__row-desc", row.desc));
      label.append(radio);
      body.append(label);
    });
  });
  send.onclick = (e) => {
    e.preventDefault();
    const picked = body.querySelector("input:checked");
    $sheet.close();
    if (picked) onPick(picked.value);
  };
  $sheet.showModal();
}

// ---------------------------------------------------------------- wiring
function openChat(chat) {
  active = chat;
  $("app").dataset.view = "chat";
  $messages.dataset.count = 0; // force scroll to bottom
  render();
}
document.querySelectorAll(".row[data-chat]").forEach((r) => {
  r.onclick = () => openChat(r.dataset.chat);
  r.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openChat(r.dataset.chat); } };
});
$("back").onclick = () => { $("app").dataset.view = "list"; };
if (matchMedia("(min-width: 701px)").matches) openChat("group");

$("composer").onsubmit = (e) => {
  e.preventDefault();
  const text = $("input").value.trim();
  if (!text || active !== "group") return;
  $("input").value = "";
  post("/api/chat", { text });
};

$("themeToggle").onclick = () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
};

function connect() {
  const es = new EventSource(`/events?member=${encodeURIComponent(me)}`);
  es.onmessage = (e) => {
    S = JSON.parse(e.data);
    if (!S.me) { // server was reset or doesn't know us: join again
      try { localStorage.removeItem("stokvelMember"); } catch {}
      es.close();
      return location.replace("join.html");
    }
    render();
  };
}
connect();
