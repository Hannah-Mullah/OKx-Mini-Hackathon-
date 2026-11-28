// Stokvel Vault live demo server.
// Run with: npm run demo   (then open the printed URLs on the laptop and phone)
//
// Holds the shared state both devices see: members, the group chat, each
// member's private chat with the bot, contract versions and who agreed.
// Browsers get live updates over Server-Sent Events (/events) and send
// actions with POST /api/*. Everything is in memory; POST /api/reset clears it.

require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { randomUUID } = require("crypto");
const { runOnChain, makeWallet } = require("./chain");
const { sendContractEmail } = require("./mail");

const PORT = Number(process.env.DEMO_PORT || 3000);
const UI_DIR = path.join(__dirname, "..", "ui");
const MAX_MEMBERS = 8; // WhatsApp Groups API cap, and the contract's cap

const DEFAULT_RULES = ["Pay by the 1st of each month", "Payout in join order"];
const RULE_CHOICES = [
  "R20 late fee if you pay after the 1st",
  "Emergency withdrawal needs everyone's OK",
  "Missed 2 payments = removed from the stokvel",
];
const AMOUNT_CHOICES = [100, 200, 500];
// Short titles for the list sheet (WhatsApp list row titles max 24 chars)
const SHORT = {
  "Pay by the 1st of each month": "Pay by the 1st",
  "Payout in join order": "Payout in join order",
  "R20 late fee if you pay after the 1st": "R20 late fee",
  "Emergency withdrawal needs everyone's OK": "Emergency withdrawals",
  "Missed 2 payments = removed from the stokvel": "2 misses = removed",
};
const short = (r) => (SHORT[r] || r).slice(0, 24);

// ------------------------------------------------------------------ state
let state;
function reset() {
  state = {
    members: [],        // { id, name, email, wallet: { address, privateKey }, joinedAt }
    group: [],          // messages in the group chat
    dms: {},            // memberId -> messages in that member's chat with the bot
    versions: [],       // { n, amountZar, rules, changedBy, added, removed }
    agreed: new Set(),  // member ids who agreed to the latest version
    phase: "chatting",  // chatting -> negotiating -> creating -> done
  };
}
reset();

const latest = () => state.versions[state.versions.length - 1];
const now = () => new Date().toTimeString().slice(0, 5);
const memberById = (id) => state.members.find((m) => m.id === id);

function postGroup(msg) { state.group.push({ id: randomUUID(), time: now(), ...msg }); }
function postDm(memberId, msg) {
  (state.dms[memberId] ??= []).push({ id: randomUUID(), time: now(), ...msg });
}
const bot = (text, extra = {}) => ({ from: "bot", text, ...extra });

// ------------------------------------------------------------------ live updates
const clients = new Set(); // { res, memberId }
function broadcast() {
  for (const c of clients) c.res.write(`data: ${JSON.stringify(viewFor(c.memberId))}\n\n`);
}
// Each member only sees their own private chat.
function viewFor(memberId) {
  const v = latest();
  return {
    me: memberId || null,
    members: state.members.map(({ id, name }) => ({ id, name, agreed: state.agreed.has(id) })),
    group: state.group,
    dm: memberId ? state.dms[memberId] || [] : [],
    phase: state.phase,
    version: v ? { ...v } : null,
    maxMembers: MAX_MEMBERS,
  };
}

// ------------------------------------------------------------------ the flow
function join({ name, email }) {
  name = String(name || "").trim().slice(0, 30);
  email = String(email || "").trim().slice(0, 100);
  if (!name) throw new Error("Please enter your name");
  if (state.members.length >= MAX_MEMBERS) throw new Error("This group is full (8 members max)");
  if (state.phase !== "chatting") throw new Error("This stokvel is already being set up");
  const m = { id: randomUUID(), name, email, wallet: makeWallet(), joinedAt: Date.now() };
  state.members.push(m);
  if (state.members.length === 1) postGroup({ type: "system", text: "Stokvel Vault created this group" });
  postGroup({ type: "system", text: `${name} joined using this group's invite link` });
  postDm(m.id, { type: "system", text: "Messages to this business are handled by an automated assistant." });
  postDm(m.id, bot(`Hi ${name}! I'm the Stokvel Vault bot. When someone in your group types "propose", I'll send you the contract here and by email.`));
  return m;
}

function chat(member, text) {
  text = String(text || "").trim().slice(0, 500);
  if (!text) return;
  postGroup({ from: member.id, name: member.name, text });
  if (/^\/?propose\b|start (a|the) (stokvel|contract)/i.test(text)) propose(member);
}

function contractSummary(v) {
  return [
    `R${v.amountZar} per member per month`,
    `Members: ${state.members.map((m) => m.name).join(", ")}`,
    `Payout order: ${state.members.map((m) => m.name).join(" → ")}`,
    ...v.rules.map((r) => `• ${r}`),
  ].join("\n");
}

function propose(member) {
  if (state.phase !== "chatting") return postGroup(bot("A contract is already on the table — check your messages."));
  if (state.members.length < 2) return postGroup(bot("Get at least one more member to scan the QR code first."));
  state.phase = "negotiating";
  newVersion({ amountZar: 200, rules: [...DEFAULT_RULES] }, member, [], []);
}

// Every change makes a new version, clears agreement and notifies everyone.
function newVersion({ amountZar, rules }, by, added, removed) {
  const v = { n: state.versions.length + 1, amountZar, rules, changedBy: by.name, added, removed };
  state.versions.push(v);
  state.agreed = new Set();
  const changes = [...added.map((a) => `+ ${a}`), ...removed.map((r) => `− ${r}`)];

  postGroup(bot(
    v.n === 1
      ? `📄 ${by.name} proposed a stokvel contract (v1). Everyone: check your private chat with me and your email.`
      : `📄 Contract updated to v${v.n} by ${by.name}: ${changes.join(", ")}. Everyone needs to agree again.`,
    { link: { title: `Stokvel contract v${v.n}`, desc: `R${amountZar}/month · ${state.members.length} members · ${rules.length} rules`, url: `/contract.html?v=${v.n}` } }
  ));
  for (const m of state.members) {
    postDm(m.id, {
      from: "bot", type: "buttons",
      header: `Stokvel contract v${v.n}`,
      text: (v.n > 1 ? `Changed by ${by.name}:\n${changes.join("\n")}\n\n` : "") + contractSummary(v),
      footer: "Agreeing is free · money only moves once everyone agrees",
      buttons: [{ id: "agree", title: "Agree" }, { id: "change", title: "Request change" }, { id: "view", title: "View contract" }],
      version: v.n,
    });
    sendContractEmail(m, v, contractSummary(v), changes).catch((e) => console.log("Email failed:", e.message));
  }
}

function changeOptions(member) {
  const v = latest();
  const sections = [
    { title: "Monthly amount", rows: AMOUNT_CHOICES.filter((a) => a !== v.amountZar).map((a) => ({ id: `amount:${a}`, title: `Change to R${a}`, desc: `Currently R${v.amountZar} per member` })) },
    { title: "Add a rule", rows: RULE_CHOICES.filter((r) => !v.rules.includes(r)).map((r) => ({ id: `add:${r}`, title: short(r), desc: r })) },
    { title: "Remove a rule", rows: v.rules.map((r) => ({ id: `remove:${r}`, title: short(r), desc: `Remove: ${r}` })) },
  ].filter((s) => s.rows.length);
  // WhatsApp list limit: 10 rows total
  let left = 10;
  for (const s of sections) { s.rows = s.rows.slice(0, left); left -= s.rows.length; }
  postDm(member.id, {
    from: "bot", type: "list", text: "What would you like to change? Everyone will get the updated contract.",
    footer: `Contract v${v.n}`, button: "Choose a change", sections: sections.filter((s) => s.rows.length), version: v.n,
  });
}

function applyChange(member, choice) {
  const v = latest();
  const [kind, ...rest] = choice.split(":");
  const value = rest.join(":");
  if (kind === "amount") return newVersion({ amountZar: Number(value), rules: v.rules }, member, [`R${value}/month (was R${v.amountZar})`], []);
  if (kind === "add" && RULE_CHOICES.includes(value) && !v.rules.includes(value)) return newVersion({ amountZar: v.amountZar, rules: [...v.rules, value] }, member, [value], []);
  if (kind === "remove" && v.rules.includes(value)) return newVersion({ amountZar: v.amountZar, rules: v.rules.filter((r) => r !== value) }, member, [], [value]);
}

function agree(member, versionN) {
  const v = latest();
  if (versionN !== v.n) return postDm(member.id, bot(`That was v${versionN}, but the contract is now v${v.n}. Please check the latest one above.`));
  if (state.agreed.has(member.id)) return;
  state.agreed.add(member.id);
  postGroup(bot(`✅ ${member.name} agreed to v${v.n} (${state.agreed.size}/${state.members.length})`));
  if (state.agreed.size === state.members.length) createOnChain(v);
}

async function createOnChain(v) {
  state.phase = "creating";
  postGroup(bot(`🎉 Everyone agreed to v${v.n}. Creating the stokvel on Avalanche Fuji…`));
  broadcast();
  try {
    await runOnChain(state.members, (step) => { postGroup(bot(step.text, step.tx ? { tx: step.tx } : {})); broadcast(); });
    const first = state.members[0];
    postGroup(bot(`💸 Round 1 complete. The pot was paid out to ${first.name}. Next turn: ${state.members[1]?.name || first.name}.`));
    for (const m of state.members) postDm(m.id, bot(m === first ? "💸 You received this round's payout!" : `💸 Round 1 paid out to ${first.name}. Your turn is coming.`));
    state.phase = "done";
  } catch (e) {
    console.error(e);
    postGroup(bot(`⚠️ Something went wrong on-chain: ${e.shortMessage || e.message}`));
    state.phase = "negotiating";
  }
  broadcast();
}

function action(member, { id, version }) {
  if (state.phase !== "negotiating") return;
  if (id === "agree") return agree(member, version);
  if (id === "change") { postDm(member.id, { from: "me", text: "Request change" }); return changeOptions(member); }
  if (id === "view") return; // opens contract.html in the browser
  if (latest().n !== version) return postDm(member.id, bot(`The contract has moved on to v${latest().n} — please use the latest message.`));
  postDm(member.id, { from: "me", text: id.split(":").slice(1).join(":") });
  applyChange(member, id);
}

// ------------------------------------------------------------------ http
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };

function readBody(req) {
  return new Promise((ok, fail) => {
    let s = "";
    req.on("data", (c) => { s += c; if (s.length > 1e5) req.destroy(); });
    req.on("end", () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { fail(e); } });
  });
}
const send = (res, code, body) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    if (url.pathname === "/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
      const client = { res, memberId: memberById(url.searchParams.get("member")) ? url.searchParams.get("member") : null };
      clients.add(client);
      res.write(`data: ${JSON.stringify(viewFor(client.memberId))}\n\n`);
      req.on("close", () => clients.delete(client));
      return;
    }
    if (req.method === "POST" && url.pathname.startsWith("/api/")) {
      const body = await readBody(req);
      if (url.pathname === "/api/join") { const m = join(body); broadcast(); return send(res, 200, { id: m.id }); }
      if (url.pathname === "/api/reset") { reset(); broadcast(); return send(res, 200, { ok: true }); }
      const member = memberById(body.member);
      if (!member) return send(res, 401, { error: "Please join first" });
      if (url.pathname === "/api/chat") chat(member, body.text);
      else if (url.pathname === "/api/action") action(member, body);
      else return send(res, 404, { error: "Unknown action" });
      broadcast();
      return send(res, 200, { ok: true });
    }
    if (url.pathname === "/api/contract") {
      const v = state.versions.find((x) => x.n === Number(url.searchParams.get("v"))) || latest();
      if (!v) return send(res, 404, { error: "No contract yet" });
      return send(res, 200, { ...v, latest: latest().n, members: state.members.map((m) => ({ name: m.name, agreed: v === latest() && state.agreed.has(m.id) })) });
    }
    if (url.pathname === "/api/info") return send(res, 200, { joinUrl: `http://${lanIp()}:${PORT}/join.html` });

    // static files from ui/
    const file = path.normalize(path.join(UI_DIR, url.pathname === "/" ? "present.html" : url.pathname));
    if (!file.startsWith(UI_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    send(res, 400, { error: e.message });
  }
});

function lanIp() {
  if (process.env.DEMO_HOST) return process.env.DEMO_HOST;
  // Skip virtual adapters (WSL, Hyper-V, Docker, VMs); prefer Wi-Fi.
  const virtual = /vEthernet|WSL|Hyper-V|VirtualBox|VMware|Docker|Loopback|Bluetooth/i;
  const found = Object.entries(os.networkInterfaces())
    .filter(([name]) => !virtual.test(name))
    .flatMap(([name, list]) => (list || []).filter((a) => a.family === "IPv4" && !a.internal).map((a) => ({ name, ...a })));
  return (found.find((a) => /wi-?fi|wlan|wireless/i.test(a.name)) || found[0] || { address: "localhost" }).address;
}

server.listen(PORT, "0.0.0.0", () => {
  console.log(`\nStokvel Vault demo running.`);
  console.log(`  Projector (QR code):  http://localhost:${PORT}/`);
  console.log(`  Phones join at:       http://${lanIp()}:${PORT}/join.html`);
  console.log(`  Wrong IP? Set DEMO_HOST=<laptop IP> in .env and restart.\n`);
});
