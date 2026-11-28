// Stokvel Vault — chat mock-up with a client-side bot.
// DEMO MODE: all state lives in `pool` below. To go live, replace the
// bodies of the `chain` functions with ethers.js calls to the Fuji contract.
// Mirrors WhatsApp Groups API limits: max 8 members, no interactive
// buttons in groups (typed commands + a wallet-signing link instead).

const MAX_MEMBERS = 8;
const EXPLORER = "https://testnet.snowtrace.io/tx/";

const pool = {
  name: "Mokoena Family Stokvel",
  monthly: 200,
  members: [
    { name: "Thandi", colour: "c1", agreed: true, paid: 200 },
    { name: "Sipho", colour: "c2", agreed: true, paid: 200 },
    { name: "Lerato", colour: "c3", agreed: true, paid: 0 },
    { name: "Bongani", colour: "c4", agreed: false, paid: 0 },
    { name: "Naledi", colour: "c5", agreed: false, paid: 0 },
    { name: "You", colour: "c6", agreed: false, paid: 0 },
  ],
};
const me = () => pool.members.find((m) => m.name === "You");
const total = () => pool.members.reduce((s, m) => s + m.paid, 0);
const target = () => pool.monthly * pool.members.length;

// ---- chain layer ----
// Paste the address from deployed.fuji.json to go live (needs a browser wallet
// such as Core or MetaMask on Avalanche Fuji). Empty = demo mode with fake hashes.
const CONTRACT_ADDRESS = "";
const FUJI_CHAIN_ID = "0xa869"; // 43113
const ETHERS_URL = "https://cdnjs.cloudflare.com/ajax/libs/ethers/6.13.4/ethers.umd.min.js";
const ABI = [
  "function accept()",
  "function contribute() payable",
  "function contribution() view returns (uint256)",
];

const fakeHash = () =>
  "0x" + Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
const demo = () => new Promise((r) => setTimeout(() => r(fakeHash()), 1400));

let vaultPromise;
function vault() {
  vaultPromise ??= (async () => {
    if (!window.ethereum) throw new Error("No wallet found — install Core or MetaMask.");
    if (!window.ethers) {
      await new Promise((ok, fail) => {
        const s = document.createElement("script");
        s.src = ETHERS_URL; s.onload = ok; s.onerror = () => fail(new Error("Could not load ethers.js"));
        document.head.append(s);
      });
    }
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: FUJI_CHAIN_ID }] });
    const signer = await new window.ethers.BrowserProvider(window.ethereum).getSigner();
    return new window.ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
  })();
  vaultPromise.catch(() => { vaultPromise = undefined; }); // allow retry after a failure
  return vaultPromise;
}
async function send(makeTx) {
  const tx = await makeTx(await vault());
  await tx.wait();
  return tx.hash;
}

const LIVE = Boolean(CONTRACT_ADDRESS);
const chain = {
  accept: () => (LIVE ? send((c) => c.accept()) : demo()),
  // Live: the contract decides the amount; the typed Rand figure is only a label.
  contribute: () => (LIVE ? send(async (c) => c.contribute({ value: await c.contribution() })) : demo()),
};

// ---- DOM helpers (textContent only, so typed input can't inject HTML) ----
// Two conversations: the bot-created group (text only) and a 1:1 chat with the bot
// (interactive messages allowed). $messages is whichever one we're writing into.
const chats = { group: document.getElementById("messages"), dm: document.getElementById("dmMessages") };
let $messages = chats.group;
const into = (chat) => { $messages = chats[chat]; };
const now = () => new Date().toTimeString().slice(0, 5);
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function scroll() { $messages.scrollTop = $messages.scrollHeight; }

function system(text) { $messages.append(el("div", "system", text)); scroll(); }
function day(text) { $messages.append(el("div", "day", text)); }

// Like the reference: only the first bubble in a run from one sender shows the
// avatar and name; the rest are indented under it.
function message({ from, colour, phone, out = false, bot = false, parts = [], time = now(), edited = false, reactions }) {
  const sender = out ? "__me" : from;
  const first = sender !== $messages.dataset.last;
  $messages.dataset.last = sender;

  const row = el("div", `msg ${out ? "msg--out" : "msg--in"}${first ? " msg--first" : ""}`);
  if (!out) {
    const initials = from.replace(/^~\s*/, "").split(/\s+/).map((w) => w[0]).join("").slice(0, 2);
    const av = el("div", "msg__avatar", initials);
    if (bot) { av.style.background = "var(--accent-soft)"; av.style.color = "var(--accent-strong)"; }
    row.append(av);
  }
  const body = el("div", "msg__body");
  const b = el("div", "bubble");
  if (!out && first) {
    const s = el("div", `bubble__sender ${colour || ""}`, from);
    if (bot) s.append(el("span", "bot-tag", "bot"));
    if (phone) s.append(el("small", null, phone));
    b.append(s);
  }
  parts.forEach((p) => b.append(typeof p === "string" ? el("div", null, p) : p));
  const t = el("span", "bubble__time");
  if (edited) t.append(el("span", "edited", "Edited"));
  t.append(time);
  if (out) t.append(el("span", "tick tick--read", "✓✓"));
  b.append(t);
  body.append(b);
  if (reactions) {
    const r = el("div", "reactions", reactions.emoji);
    r.append(el("small", null, String(reactions.count)));
    body.append(r);
  }
  row.append(body);
  $messages.append(row);
  scroll();
  return b;
}
const botSay = (...parts) => message({ from: "Stokvel Vault", colour: "c3", bot: true, parts });

// Text with @mentions: rich("Thanks ", ["@Thandi"], "!") — arrays become mention links.
function rich(...segments) {
  const d = el("div");
  segments.forEach((s) => d.append(Array.isArray(s) ? el("span", "mention", s[0]) : s));
  return d;
}
// Long text cut off with a "Read more" link, as in the reference.
function readMore(short, rest) {
  const d = el("div", null, short + "… ");
  const more = el("a", "read-more", "Read more");
  more.href = "#";
  more.addEventListener("click", (e) => { e.preventDefault(); d.textContent = short + rest; });
  d.append(more);
  return d;
}
function linkPreview({ title, desc, domain, onClick }) {
  const a = el("a", "link-preview");
  a.href = "#";
  a.append(el("div", "link-preview__title", title), el("div", "link-preview__desc", desc), el("div", "link-preview__domain", domain));
  if (onClick) a.addEventListener("click", (e) => { e.preventDefault(); onClick(a); });
  return a;
}

function kv(rows) {
  const dl = el("dl", "card__body");
  rows.forEach(([k, v, cls]) => {
    const r = el("div", "kv");
    r.append(el("dt", null, k), el("dd", cls, v));
    dl.append(r);
  });
  return dl;
}
function card(title, badge, body, link) {
  const c = el("div", "card");
  const h = el("div", "card__head", title);
  if (badge) h.append(badge);
  c.append(h, ...[].concat(body));
  if (link) {
    const a = el("a", "sign-link", link.text);
    a.href = link.href;
    if (link.onClick) a.addEventListener("click", (e) => { e.preventDefault(); link.onClick(a); });
    c.append(a);
  }
  return c;
}
function progressCard() {
  const body = el("div", "card__body");
  body.append(el("div", "card__amount", `R${total()} / R${target()}`));
  const bar = el("div", "progress");
  const fill = el("span");
  fill.style.width = `${Math.min(100, (total() / target()) * 100)}%`;
  bar.append(fill);
  body.append(bar, el("div", "status status--ok", "Vault balance · Avalanche Fuji"));
  return card("This month's pot", null, body);
}
function membersCard() {
  const body = el("div", "card__body");
  const ul = el("ul", "members");
  pool.members.forEach((m) => {
    const li = el("li");
    li.append(el("div", "avatar avatar--sm", m.name[0]), el("span", m.colour, m.name));
    const st = !m.agreed ? ["Not signed", "status--fail"] : m.paid ? [`Paid R${m.paid}`, "status--ok"] : ["Signed, unpaid", "status--pending"];
    li.append(el("span", `status ${st[1]}`, st[0]));
    ul.append(li);
  });
  body.append(ul);
  return card(`Members ${pool.members.length}/${MAX_MEMBERS}`, null, body);
}
function txReceipt(title, amount, hash) {
  const status = el("span", "status status--ok", "Confirmed");
  status.style.color = "inherit";
  const body = kv([
    ["Amount", amount],
    ["Member", "You"],
    ["Tx", hash.slice(0, 10) + "…" + hash.slice(-6), "mono"],
  ]);
  const a = el("a", "card__link", "View on Snowtrace ↗");
  a.href = EXPLORER + hash; a.target = "_blank"; a.rel = "noopener";
  body.append(a);
  return card(title, status, body);
}

function updatePreview(text) { document.getElementById("listPreview").textContent = text; }

// ---- wallet signing (the only "button" — a link that opens the wallet) ----
async function signAccept(link) {
  if (me().agreed) return botSay("You've already signed. ✅");
  if (link.dataset.busy) return;
  link.dataset.busy = "1";
  // Only the preview's bottom line changes, so the card keeps its shape.
  const line = link.querySelector(".link-preview__domain");
  const original = line.textContent;
  line.replaceChildren(el("span", "status status--pending", "Waiting for wallet signature…"));
  const target = $messages;
  let hash;
  try {
    hash = await chain.accept();
  } catch (err) {
    $messages = target;
    line.textContent = original;
    delete link.dataset.busy;
    return botSay(`Signing didn't go through: ${err.shortMessage || err.message}`);
  }
  $messages = target;
  me().agreed = true;
  line.replaceChildren(el("span", "status status--ok", "Signed on-chain ✓"));
  link.style.pointerEvents = "none";
  botSay(txReceipt("accept() signed", "—", hash));
  updatePreview("Stokvel Vault: You signed the contract");
}

// ---- command parser ----
async function handle(text) {
  const cmd = text.trim().toLowerCase();
  const payMatch = cmd.match(/^pay\s+r?(\d+)$/);

  if (cmd === "agree" || cmd === "i agree") {
    if (me().agreed) return botSay("You've already signed. ✅");
    return botSay(
      linkPreview({
        title: "Sign: accept() — StokvelVault",
        desc: "Opens your own wallet. Nobody, including this bot, can sign for you.",
        domain: "Avalanche Fuji testnet",
        onClick: signAccept,
      }),
      "Thanks! Tap the card above to sign from your wallet."
    );
  }
  if (payMatch) {
    if (!me().agreed) return botSay("Please type agree and sign first.");
    const amt = Number(payMatch[1]);
    const pending = botSay(el("div", "status status--pending", `Sending R${amt} to the vault…`));
    const target = $messages;
    let hash;
    try {
      hash = await chain.contribute();
    } catch (err) {
      $messages = target;
      pending.closest(".msg").remove();
      return botSay(`Payment didn't go through: ${err.shortMessage || err.message}`);
    }
    $messages = target;
    pending.closest(".msg").remove();
    me().paid += amt;
    botSay(txReceipt("Contribution received", `R${amt}`, hash));
    updatePreview(`Stokvel Vault: You paid R${amt}`);
    return;
  }
  if (cmd === "balance") return botSay(progressCard());
  if (cmd === "members") return botSay(membersCard());
  if (cmd === "help") {
    const p = el("div");
    ["agree", "pay 200", "balance", "members"].forEach((c, i) => {
      if (i) p.append(" · ");
      p.append(el("span", "cmd", c));
    });
    return botSay("Type one of these:", p);
  }
  // Ordinary chat: the bot stays quiet unless it hears a trigger phrase.
  if (/start a stokvel/.test(cmd)) return botSay("I can set that up. Thandi already proposed R200/month — type agree to join.");
}

// ---- seeded conversation (bot-created group, invite-link joins) ----
function seed() {
  const d = new Date();
  day(`${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`);
  system("Stokvel Vault created group “Mokoena Family Stokvel”");
  system("Thandi, Sipho, Lerato, Bongani, Naledi and You joined using this group's invite link");
  message({ from: "~ Thandi", colour: "c1", phone: "+27 •• ••• ••14", time: "10:31", edited: true,
    reactions: { emoji: "👍🔥", count: 2 },
    parts: ["Let's start a stokvel for December 🎄 R200 each a month?"] });
  message({ from: "~ Thandi", colour: "c1", time: "10:31", parts: ["Payouts in join order so nobody argues 😅"] });
  message({ from: "~ Sipho", colour: "c2", phone: "+27 •• ••• ••88", time: "10:33", parts: ["I'm in"] });
  botSay(
    rich("I heard a stokvel proposal from ", ["@Thandi"], ". Here are the terms I'll put on-chain:"),
    card("Proposed contract", null, kv([
      ["Contribution", `R${pool.monthly} / month`],
      ["Members", `${pool.members.length} of ${MAX_MEMBERS} max`],
      ["Payout", "Rotating, join order"],
      ["Network", "Avalanche Fuji"],
    ])),
    readMore(
      "Each member: type agree, then sign accept() from your own wallet. Once everyone has paid",
      " for the month, anyone can trigger the payout — but the money can only go to whoever's turn it is."
    )
  );
  message({ from: "~ Lerato", colour: "c3", phone: "+27 •• ••• ••31", time: "10:36", parts: ["agree"],
    reactions: { emoji: "🙏", count: 1 } });
  updatePreview("Stokvel Vault: Contract proposed");
}

// ======================================================================
// 1:1 CHAT WITH THE BOT — WhatsApp Cloud API interactive messages
// Limits from Meta's docs: reply buttons ≤3 (title ≤20 chars); list = one
// button (≤20) with ≤10 rows (title ≤24, description ≤72); CTA URL button
// label ≤20; header ≤60; body ≤1024; footer ≤60. Not allowed in groups.
// ======================================================================
function limit(text, max, what) {
  if (text.length > max) console.warn(`${what} is ${text.length} chars; WhatsApp allows ${max}`);
  return text.slice(0, max);
}

// Shared shell: header / body / footer, then the action area.
function interactiveBubble({ header, body, footer }, buildActions) {
  const b = message({ from: "Stokvel Vault", colour: "c3", bot: true, parts: [] });
  b.classList.add("bubble--ia");
  const time = b.querySelector(".bubble__time");
  if (header) b.insertBefore(el("div", "ia__header", limit(header, 60, "Header")), time);
  b.insertBefore(el("div", "ia__body", limit(body, 1024, "Body")), time);
  if (footer) b.insertBefore(el("div", "ia__footer", limit(footer, 60, "Footer")), time);
  const actions = el("div", "ia__btns");
  buildActions(actions, b);
  b.append(actions);
  scroll();
  return b;
}

// The member's tap shows up as their own message quoting the bot.
function replyTo(bubble, title) {
  const q = el("div", "quote quote--ia");
  const quoted = bubble.querySelector(".ia__header") || bubble.querySelector(".ia__body");
  q.append(el("div", "quote__name c3", "Stokvel Vault"), el("div", null, quoted ? quoted.textContent : ""));
  message({ out: true, parts: [q, title] });
}

function replyButtons(opts, buttons) {
  if (buttons.length > 3) throw new Error("WhatsApp allows at most 3 reply buttons");
  return interactiveBubble(opts, (box, bubble) => {
    buttons.forEach(({ id, title }) => {
      const btn = el("button", "ia__btn", `↩ ${limit(title, 20, "Button title")}`);
      btn.addEventListener("click", () => {
        box.querySelectorAll("button").forEach((x) => (x.disabled = true)); // one answer per message
        into("dm");
        replyTo(bubble, title);
        setTimeout(() => dmHandle(id), 500);
      });
      box.append(btn);
    });
  });
}

function listMessage(opts, buttonLabel, sections) {
  const rows = sections.reduce((n, s) => n + s.rows.length, 0);
  if (rows > 10) throw new Error("WhatsApp allows at most 10 list rows");
  return interactiveBubble(opts, (box, bubble) => {
    const btn = el("button", "ia__btn", `☰ ${limit(buttonLabel, 20, "List button")}`);
    btn.addEventListener("click", () => openSheet(buttonLabel, sections, (row) => {
      into("dm");
      replyTo(bubble, row.title);
      setTimeout(() => dmHandle(row.id), 500);
    }));
    box.append(btn);
  });
}

function ctaUrl(opts, label, onOpen) {
  return interactiveBubble(opts, (box) => {
    const btn = el("button", "ia__btn", `↗ ${limit(label, 20, "CTA label")}`);
    btn.addEventListener("click", () => onOpen(btn));
    box.append(btn);
  });
}

// List sheet: sections with radio rows and a send button.
const $sheet = document.getElementById("sheet");
function openSheet(title, sections, onPick) {
  document.getElementById("sheetTitle").textContent = title;
  const body = document.getElementById("sheetBody");
  const send = document.getElementById("sheetSend");
  body.replaceChildren();
  send.disabled = true;
  const byId = {};
  sections.forEach((sec) => {
    if (sec.title) body.append(el("div", "sheet__section", sec.title));
    sec.rows.forEach((row) => {
      byId[row.id] = row;
      const label = el("label", "sheet__row");
      const radio = el("input");
      radio.type = "radio"; radio.name = "pick"; radio.value = row.id;
      radio.addEventListener("change", () => (send.disabled = false));
      label.append(el("span", "sheet__row-title", limit(row.title, 24, "Row title")));
      if (row.desc) label.append(el("span", "sheet__row-desc", limit(row.desc, 72, "Row description")));
      label.append(radio);
      body.append(label);
    });
  });
  // Handle Send directly rather than via the dialog's close event (not fired reliably).
  send.onclick = (e) => {
    e.preventDefault();
    const picked = body.querySelector("input:checked");
    $sheet.close();
    if (picked) onPick(byId[picked.value]);
  };
  $sheet.showModal();
}

// --- what the bot sends in the 1:1 chat ---
function dmMenu() {
  return replyButtons(
    { header: "Mokoena Family Stokvel",
      body: `R${pool.monthly} a month · ${pool.members.length} members · pot so far R${total()}. What would you like to do?`,
      footer: "Stokvel Vault · Avalanche Fuji" },
    [{ id: "pay", title: `Pay R${pool.monthly}` }, { id: "balance", title: "My balance" }, { id: "more", title: "More options" }]
  );
}
function dmMoreOptions() {
  return listMessage(
    { body: "Pick what you need. Anything about money is signed from your own wallet.", footer: "Up to 8 members per stokvel" },
    "View options",
    [
      { title: "This stokvel", rows: [
        { id: "pay", title: "Pay this month", desc: `R${pool.monthly} from your wallet to the vault` },
        { id: "balance", title: "Pot balance", desc: "How much is in the vault this round" },
        { id: "members", title: "Members", desc: "Who has signed and who has paid" },
        { id: "schedule", title: "Payout schedule", desc: "Whose turn it is each month (join order)" },
      ] },
      { title: "Agreement", rows: [
        { id: "sign", title: "Sign the agreement", desc: "Opens your wallet to sign accept() — only you can" },
      ] },
    ]
  );
}
function dmSignPrompt() {
  return ctaUrl(
    { header: "Sign before you pay",
      body: "Your contribution can only be accepted after you sign the stokvel agreement from your own wallet.",
      footer: "Nobody, including this bot, can sign for you" },
    "Open wallet",
    async (btn) => {
      if (me().agreed) return botSay("You've already signed. ✅");
      btn.disabled = true;
      btn.textContent = "Waiting for wallet…";
      const target = $messages;
      try {
        const hash = await chain.accept();
        $messages = target;
        me().agreed = true;
        btn.textContent = "✓ Signed";
        botSay(txReceipt("accept() signed", "—", hash));
        updatePreview("Stokvel Vault: You signed the contract");
        dmMenu();
      } catch (err) {
        $messages = target;
        btn.disabled = false;
        btn.textContent = "↗ Open wallet";
        botSay(`Signing didn't go through: ${err.shortMessage || err.message}`);
      }
    }
  );
}
function scheduleCard() {
  const months = ["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul"];
  return card("Payout schedule", null,
    kv(pool.members.map((m, i) => [months[i], i === 0 ? `${m.name} · next` : m.name])));
}

async function dmHandle(id) {
  into("dm");
  if (id === "more") return dmMoreOptions();
  if (id === "sign") return me().agreed ? botSay("You've already signed. ✅") : dmSignPrompt();
  if (id === "balance") return botSay(progressCard());
  if (id === "members") return botSay(membersCard());
  if (id === "schedule") return botSay(scheduleCard());
  if (id === "pay") {
    if (!me().agreed) return dmSignPrompt();
    const pending = botSay(el("div", "status status--pending", `Sending R${pool.monthly} to the vault…`));
    try {
      const hash = await chain.contribute();
      into("dm");
      pending.closest(".msg").remove();
      me().paid += pool.monthly;
      botSay(txReceipt("Contribution received", `R${pool.monthly}`, hash));
      updatePreview(`Stokvel Vault: You paid R${pool.monthly}`);
    } catch (err) {
      into("dm");
      pending.closest(".msg").remove();
      botSay(`Payment didn't go through: ${err.shortMessage || err.message}`);
    }
    return;
  }
  return dmMenu(); // anything else typed: show the menu again
}

let dmSeeded = false;
function seedDm() {
  into("dm");
  day("Today");
  system("Messages to this business are handled by an automated assistant.");
  message({ out: true, parts: ["Hi"] });
  dmMenu();
  dmSeeded = true;
}

// --- switching chats ---
const HEADS = {
  group: { avatar: "MF", title: "Mokoena Family Stokvel", sub: "Created by Stokvel Vault · Thandi, Sipho, Lerato, Bongani, Naledi, You", cap: "6/8 members", pinned: true },
  dm: { avatar: "SV", title: "Stokvel Vault", sub: "Business account · automated assistant", cap: "", pinned: false },
};
let active = "group";
function openChat(chat) {
  if (!chats[chat]) return;
  active = chat;
  if (chat === "dm" && !dmSeeded) seedDm();
  Object.entries(chats).forEach(([k, node]) => (node.hidden = k !== chat));
  document.querySelectorAll(".row[data-chat]").forEach((r) => r.setAttribute("aria-current", String(r.dataset.chat === chat)));
  const h = HEADS[chat];
  document.getElementById("headAvatar").textContent = h.avatar;
  document.getElementById("headTitle").textContent = h.title;
  document.getElementById("headSub").textContent = h.sub;
  document.getElementById("memberCap").textContent = h.cap;
  document.getElementById("pinned").hidden = !h.pinned;
  document.getElementById("input").placeholder =
    chat === "dm" ? "Type a message (or tap a button)" : "Type a message (try: agree, pay 200, balance)";
  into(chat);
  scroll();
}
document.querySelectorAll(".row[data-chat]").forEach((r) => {
  r.addEventListener("click", () => openChat(r.dataset.chat));
  r.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openChat(r.dataset.chat); }
  });
});

// ---- wiring ----
const $scrollDown = document.getElementById("scrollDown");
Object.values(chats).forEach((node) => node.addEventListener("scroll", () => {
  const fromBottom = node.scrollHeight - node.scrollTop - node.clientHeight;
  $scrollDown.classList.toggle("is-visible", fromBottom > 200);
}));
$scrollDown.addEventListener("click", () =>
  chats[active].scrollTo({ top: chats[active].scrollHeight, behavior: "smooth" }));

document.getElementById("composer").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = document.getElementById("input");
  const text = input.value.trim();
  if (!text) return;
  const chat = active;
  into(chat);
  message({ out: true, parts: [text] });
  input.value = "";
  setTimeout(() => {
    into(chat);
    if (chat === "dm") {
      const cmd = text.toLowerCase().replace(/^pay.*/, "pay");
      dmHandle(["pay", "balance", "members", "schedule", "sign"].includes(cmd) ? cmd : "menu");
    } else handle(text);
  }, 500);
});

document.getElementById("themeToggle").addEventListener("click", () => {
  const root = document.documentElement;
  const dark = root.dataset.theme
    ? root.dataset.theme === "dark"
    : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
});

seed();
