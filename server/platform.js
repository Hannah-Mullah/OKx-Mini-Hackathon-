// Ayuuto platform server: sign in -> wallet -> dashboard -> invite ->
// group chat -> contract -> everyone agrees -> deploy -> money moves.
// Run with: node server/platform.js
//
// DEMO LIMITS (say these out loud if asked):
//  - Each member's wallet is a throwaway Fuji wallet held by this server.
//  - Sign-in is phone + PIN with no SMS check.
//  - Everything is in memory; restarting the server clears it.

require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { randomBytes, randomUUID, scryptSync, timingSafeEqual } = require("crypto");
const { ethers } = require("ethers");
const { runOnChain, makeWallet } = require("./chain");
const { sendContractEmail } = require("./mail");
const { extractTerms } = require("./contract-ai");

const UI_DIR = path.join(__dirname, "..", "ui");
const MAX_MEMBERS = 8;
const CONTRIBUTION = process.env.CONTRIBUTION_AVAX || "0.001";
const GAS_TOPUP = process.env.GAS_TOPUP_AVAX || "0.004";
const RPC = process.env.FUJI_RPC_URL || "https://api.avax-test.network/ext/bc/C/rpc";
const EXPLORER = "https://testnet.snowtrace.io";
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };

class Oops extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// Live only when the team wallet can actually pay for it.
async function defaultChainMode(memberCount) {
  if (process.env.SIMULATE_CHAIN === "1") return { mode: "simulated", reason: "SIMULATE_CHAIN is on" };
  if (!process.env.PRIVATE_KEY) return { mode: "simulated", reason: "No team wallet key" };
  try {
    const provider = new ethers.JsonRpcProvider(RPC);
    const team = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
    const balance = await provider.getBalance(team.address);
    const needed = (ethers.parseEther(CONTRIBUTION) + ethers.parseEther(GAS_TOPUP)) * BigInt(memberCount) + ethers.parseEther("0.02");
    if (balance < needed) return { mode: "simulated", reason: "The team wallet doesn't have enough test AVAX" };
    return { mode: "live" };
  } catch {
    return { mode: "simulated", reason: "Could not reach the Fuji network" };
  }
}

function lanIp() {
  if (process.env.DEMO_HOST) return process.env.DEMO_HOST;
  const virtual = /vEthernet|WSL|Hyper-V|VirtualBox|VMware|Docker|Loopback|Bluetooth/i;
  const found = Object.entries(os.networkInterfaces())
    .filter(([name]) => !virtual.test(name))
    .flatMap(([name, list]) => (list || []).filter((a) => a.family === "IPv4" && !a.internal).map((a) => ({ name, ...a })));
  return (found.find((a) => /wi-?fi|wlan|wireless/i.test(a.name)) || found[0] || { address: "localhost" }).address;
}

// Only a key written into this project's .env is used. A key inherited from the
// shell or from another app's environment is deliberately ignored.
function keyFromEnvFile(name = "ANTHROPIC_API_KEY") {
  try {
    const file = fs.readFileSync(path.join(__dirname, "..", ".env"));
    return require("dotenv").parse(file)[name]?.trim() || null;
  } catch {
    return null;
  }
}

function createPlatform({ delay = 1100, chainMode = defaultChainMode, sendEmail = sendContractEmail, apiKey = keyFromEnvFile(), geminiKey = keyFromEnvFile("GEMINI_API_KEY") } = {}) {
  const users = new Map();     // id -> user
  const byPhone = new Map();   // phone -> id
  const sessions = new Map();  // token -> user id
  const stokvels = new Map();  // id -> stokvel
  const clients = new Set();   // live update connections
  const failures = new Map();  // phone -> { count, until }
  const pending = new Set();   // background work, so tests can wait for it

  const now = () => new Date().toTimeString().slice(0, 5);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // A natural, slightly uneven pause between bot messages.
  const pause = () => (delay ? sleep(delay * (0.8 + Math.random() * 0.8)) : Promise.resolve());
  function track(promise) {
    pending.add(promise);
    promise.finally(() => pending.delete(promise));
  }
  async function idle() { while (pending.size) await Promise.allSettled([...pending]); }

  // ------------------------------------------------------------- views
  const publicUser = (u) => ({ id: u.id, name: u.name, phone: u.phone, wallet: u.wallet ? { address: u.wallet.address } : null });
  function view(s, userId) {
    const v = s.version;
    return {
      id: s.id, name: s.name, amountZar: s.amountZar, phase: s.phase, typing: s.typing > 0,
      ai: apiKey ? "claude" : geminiKey ? "gemini" : "parser",
      members: s.members.map((id) => {
        const u = users.get(id);
        return { id, name: u.name, address: u.wallet.address, balance: s.balances[id] ?? "0.0", agreed: s.agreed.has(id), isMe: id === userId };
      }),
      messages: s.messages,
      version: v ? { ...v } : null,
      chain: s.chain,
    };
  }
  function broadcast(s) {
    for (const c of clients) if (c.stokvelId === s.id) c.res.write(`data: ${JSON.stringify(view(s, c.userId))}\n\n`);
  }

  // ------------------------------------------------------------- chat
  // No emoji in the UI: a leading emoji becomes a Lucide icon name the room draws.
  const ICON_FOR = { "📄": "file-text", "📜": "file-text", "✅": "circle-check", "🎉": "sparkles", "💸": "banknote", "⚠": "triangle-alert", "⛽": "wallet", "✍": "pen-line" };
  function iconize(text) {
    const m = String(text).match(/^(\p{Extended_Pictographic})️?\s*/u);
    return m ? { text: text.slice(m[0].length), icon: ICON_FOR[m[1]] || "circle-check" } : { text };
  }
  function post(s, msg) {
    s.messages.push({ id: randomUUID(), time: now(), ...msg, ...(msg.text ? iconize(msg.text) : {}) });
    broadcast(s);
  }
  // Bot messages queue up, each with a typing indicator and a pause.
  function botSay(s, text, extra = {}) {
    s.typing += 1;
    broadcast(s);
    s.queue = s.queue.then(async () => {
      await pause();
      s.typing -= 1;
      post(s, { from: "bot", name: "Ayuuto", text, ...extra });
    });
    track(s.queue);
  }

  // ------------------------------------------------------------- accounts
  function signIn({ name, phone, pin, email }) {
    name = String(name || "").trim().slice(0, 30);
    phone = String(phone || "").replace(/\D/g, "").replace(/^27/, "0").replace(/^(?=[678])/, "0");
    pin = String(pin || "");
    email = String(email || "").trim().slice(0, 100);
    if (!name) throw new Oops(400, "Please enter your name");
    if (!/^0[678]\d{8}$/.test(phone)) throw new Oops(400, "Enter a South African mobile number, e.g. 082 123 4567");
    if (!/^\d{4,6}$/.test(pin)) throw new Oops(400, "Choose a PIN of 4 to 6 digits");
    if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new Oops(400, "That email address doesn't look right");

    let user = users.get(byPhone.get(phone));
    if (user) {
      const lock = failures.get(phone);
      if (lock && lock.until > Date.now()) throw new Oops(429, "Too many wrong PINs. Wait a minute and try again");
      if (!timingSafeEqual(scryptSync(pin, user.salt, 32), user.pinHash)) {
        const count = (lock?.count || 0) + 1;
        failures.set(phone, { count: count % 5, until: count >= 5 ? Date.now() + 60000 : 0 });
        throw new Oops(401, "Wrong PIN for this number");
      }
      failures.delete(phone);
      if (email) user.email = email;
    } else {
      const salt = randomBytes(16);
      user = { id: randomUUID(), name, phone, email, salt, pinHash: scryptSync(pin, salt, 32), wallet: null };
      users.set(user.id, user);
      byPhone.set(phone, user.id);
    }
    const token = randomBytes(32).toString("hex");
    sessions.set(token, user.id);
    return { token, user: publicUser(user) };
  }
  function connectWallet(user) {
    user.wallet ??= makeWallet();
    return { address: user.wallet.address, balance: "0.0" };
  }

  // ------------------------------------------------------------- stokvels
  const needWallet = (u) => { if (!u.wallet) throw new Oops(400, "Connect your wallet first"); };
  function createStokvel(user, { name, amountZar }) {
    needWallet(user);
    name = String(name || "").trim().slice(0, 40);
    amountZar = Number(amountZar);
    if (!name) throw new Oops(400, "Give your stokvel a name");
    if (!Number.isInteger(amountZar) || amountZar < 50 || amountZar > 100000) throw new Oops(400, "Monthly amount must be between R50 and R100 000");
    const s = {
      id: randomBytes(6).toString("hex"), name, amountZar, members: [user.id], messages: [], phase: "chatting",
      version: null, versions: 0, agreed: new Set(), balances: {}, chain: null, typing: 0, queue: Promise.resolve(),
    };
    stokvels.set(s.id, s);
    post(s, { from: "system", text: `${user.name} created the group “${name}”` });
    botSay(s, `Welcome to ${name}! Share the invite so your members can join. When you've agreed how it should work, type "propose" or use the Contract panel.`);
    return s;
  }
  function join(s, user) {
    needWallet(user);
    if (s.members.includes(user.id)) return;
    if (s.phase === "deploying" || s.phase === "live") throw new Oops(409, "This stokvel's contract is already being created");
    if (s.members.length >= MAX_MEMBERS) throw new Oops(409, `This group is full (${MAX_MEMBERS} members max)`);
    s.members.push(user.id);
    post(s, { from: "system", text: `${user.name} joined using the invite link` });
    botSay(s, `Hi ${user.name}, welcome! Say hello to the group.`);
    if (s.version) {
      s.version = null; s.agreed = new Set(); s.phase = "chatting";
      botSay(s, "A new member joined, so the contract needs to be drafted again to include them.");
    }
    broadcast(s);
  }
  function chat(s, user, text) {
    text = String(text || "").trim().slice(0, 1000);
    if (!text) return;
    post(s, { from: user.id, name: user.name, text });
    if (/^\/?propose\b|draft (the )?contract/i.test(text)) return track(propose(s, user).catch((e) => botSay(s, e.message)));
    if (/^i? ?agree$/i.test(text)) {
      if (!s.version) return botSay(s, "There's no contract to agree to yet. Type propose first.");
      return agree(s, user, s.version.n);
    }
    if (/^balance$/i.test(text)) return botSay(s, s.members.map((id) => `${users.get(id).name}: ${s.balances[id] ?? "0.0"} AVAX`).join("\n"));
    if (/^help$/i.test(text)) return botSay(s, "Type propose, agree or balance. Anything else is just group chat.");
  }

  // ------------------------------------------------------------- contract
  async function propose(s, user, pasted) {
    if (s.phase === "deploying" || s.phase === "live") throw new Oops(409, "The contract is already being created");
    if (s.members.length < 2) throw new Oops(400, "Invite at least one more member first");
    if (s.drafting) throw new Oops(409, "A draft is already being written");
    s.drafting = true;
    try {
      const names = s.members.map((id) => users.get(id).name);
      const said = s.messages.filter((m) => m.from !== "bot" && m.from !== "system").slice(-60).map((m) => `${m.name}: ${m.text}`).join("\n");
      const text = String(pasted || "").trim().slice(0, 20000) || said;
      botSay(s, pasted ? "Reading the contract you shared…" : "Reading your chat to draft the contract…");
      const terms = await extractTerms({ text, memberNames: names, defaultAmount: s.amountZar, apiKey, geminiKey });
      // Match names back to members; two people with the same name keep join order.
      const left = [...s.members];
      const order = terms.orderNames.map((n) => left.splice(left.findIndex((id) => users.get(id).name === n), 1)[0]);
      // Someone may have joined while Claude was reading.
      if (s.members.length !== order.length) throw new Oops(409, "The members changed while drafting. Please draft again");
      s.version = {
        n: ++s.versions, amountZar: terms.amountZar, order, orderNames: order.map((id) => users.get(id).name),
        rules: terms.rules, source: terms.source, note: terms.note, proposedBy: user.name,
      };
      s.amountZar = terms.amountZar;
      s.agreed = new Set();
      s.phase = "review";
      s.chain = null;
      botSay(s, `📄 Contract v${s.version.n} is ready: R${terms.amountZar} each per month, payout order ${s.version.orderNames.join(" → ")}. Open the Contract panel, read it, and tap Agree.`);
      const summary = [`R${terms.amountZar} per member per month`, `Payout order: ${s.version.orderNames.join(" → ")}`, ...terms.rules.map((r) => `• ${r}`)].join("\n");
      for (const id of s.members) {
        const m = users.get(id);
        if (m.email) track(Promise.resolve(sendEmail(m, { n: s.version.n, changedBy: user.name }, summary, ["New draft"])).catch((e) => console.log("Email failed:", e.message)));
      }
      broadcast(s);
      return s.version;
    } finally {
      s.drafting = false;
    }
  }
  function agree(s, user, n) {
    if (s.phase !== "review" || !s.version) throw new Oops(409, "There's no contract waiting for agreement");
    if (n !== s.version.n) throw new Oops(409, `That was v${n}. The contract is now v${s.version.n}`);
    if (s.agreed.has(user.id)) return;
    s.agreed.add(user.id);
    botSay(s, `✅ ${user.name} agreed to v${n} (${s.agreed.size}/${s.members.length})`);
    if (s.agreed.size === s.members.length) {
      s.phase = "deploying";
      track(deploy(s));
    }
    broadcast(s);
  }

  // ------------------------------------------------------------- chain
  async function deploy(s) {
    const members = s.version.order.map((id) => users.get(id));
    const chain = { mode: "simulated", reason: null, contractAddress: null, contractUrl: null, vaultBalance: "0.0", transfers: [], steps: [], error: null };
    s.chain = chain;
    botSay(s, "🎉 Everyone agreed. Creating your stokvel contract…");
    try {
      Object.assign(chain, await chainMode(members.length));
      broadcast(s);
      if (chain.mode === "live") await deployLive(s, members, chain);
      else await deploySimulated(s, members, chain);
      s.phase = "live";
      botSay(s, `💸 Round 1 complete: the pot was paid to ${members[0].name}.${chain.mode === "simulated" ? " (Simulated: no real transaction.)" : ""}`, chain.contractUrl ? { link: { title: "View the contract on Snowtrace", url: chain.contractUrl } } : {});
    } catch (err) {
      console.error(err);
      chain.error = err.shortMessage || err.message;
      s.phase = "review";
      s.agreed = new Set();
      botSay(s, `⚠️ The contract could not be created: ${chain.error}. Agree again to retry.`);
    }
    broadcast(s);
  }
  function step(s, chain, text, url) {
    chain.steps.push({ ...iconize(text), url: url || null });
    botSay(s, text, url ? { link: { title: "View transaction", url } } : {});
  }
  const move = (chain, from, to, amount, url) => chain.transfers.push({ from, to, amount, url: url || null });

  async function deploySimulated(s, members, chain) {
    const unit = ethers.parseEther(CONTRIBUTION);
    const top = ethers.parseEther(GAS_TOPUP);
    const bal = new Map(members.map((m) => [m.id, 0n]));
    let vault = 0n;
    const show = () => {
      for (const [id, v] of bal) s.balances[id] = ethers.formatEther(v);
      chain.vaultBalance = ethers.formatEther(vault);
    };
    await pause();
    chain.contractAddress = ethers.Wallet.createRandom().address;
    step(s, chain, `📜 Contract created at ${chain.contractAddress} (simulated)`);
    await pause();
    for (const m of members) { bal.set(m.id, unit + top); move(chain, "Team wallet", m.name, ethers.formatEther(unit + top)); }
    show(); step(s, chain, "⛽ Test funds sent to each member");
    await pause();
    for (const m of members) { bal.set(m.id, bal.get(m.id) - unit); vault += unit; move(chain, m.name, "Vault", CONTRIBUTION); show(); broadcast(s); await pause(); }
    step(s, chain, "✍️ Every member signed and paid in");
    await pause();
    const pot = vault;
    vault = 0n;
    bal.set(members[0].id, bal.get(members[0].id) + pot);
    move(chain, "Vault", members[0].name, ethers.formatEther(pot));
    show();
    step(s, chain, `💸 Payout sent to ${members[0].name}`);
  }

  async function deployLive(s, members, chain) {
    const provider = new ethers.JsonRpcProvider(RPC);
    const refresh = async () => {
      for (const m of members) s.balances[m.id] = ethers.formatEther(await provider.getBalance(m.wallet.address));
      if (chain.contractAddress) chain.vaultBalance = ethers.formatEther(await provider.getBalance(chain.contractAddress));
      broadcast(s);
    };
    let last = Promise.resolve();
    await runOnChain(members, (r) => {
      const url = r.tx?.url;
      const address = r.text.match(/Contract created at (0x[0-9a-fA-F]{40})/)?.[1];
      if (address) { chain.contractAddress = address; chain.contractUrl = `${EXPLORER}/address/${address}`; }
      if (/Funded/.test(r.text)) for (const m of members) move(chain, "Team wallet", m.name, ethers.formatEther(ethers.parseEther(CONTRIBUTION) + ethers.parseEther(GAS_TOPUP)), url);
      if (/paid in/.test(r.text)) for (const m of members) move(chain, m.name, "Vault", CONTRIBUTION, url);
      if (/Payout sent/.test(r.text)) move(chain, "Vault", members[0].name, ethers.formatEther(ethers.parseEther(CONTRIBUTION) * BigInt(members.length)), url);
      step(s, chain, r.text, url);
      last = last.then(refresh).catch(() => {});
    });
    await last;
    await refresh().catch(() => {});
  }

  // ------------------------------------------------------------- http
  const userFor = (token) => users.get(sessions.get(token));
  function readBody(req) {
    return new Promise((ok, fail) => {
      let size = 0; const chunks = [];
      req.on("data", (c) => { size += c.length; if (size > 100000) { fail(new Oops(413, "That's too much text")); req.destroy(); } else chunks.push(c); });
      req.on("end", () => { try { ok(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}); } catch { fail(new Oops(400, "Bad request")); } });
    });
  }
  const send = (res, code, body) => { res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(body)); };

  async function api(req, res, url) {
    const parts = url.pathname.split("/").slice(2); // after /api
    const body = req.method === "POST" ? await readBody(req) : {};
    if (req.method === "POST" && parts[0] === "signin") return send(res, 200, signIn(body));
    if (parts[0] === "info") return send(res, 200, { baseUrl: `http://${lanIp()}:${req.socket.localPort}` });
    if (parts[0] === "invite") {
      const s = stokvels.get(parts[1]);
      if (!s) throw new Oops(404, "That invite doesn't exist");
      return send(res, 200, { id: s.id, name: s.name, members: s.members.length, max: MAX_MEMBERS });
    }
    const user = userFor((req.headers.authorization || "").replace(/^Bearer /, ""));
    if (!user) throw new Oops(401, "Please sign in");
    if (parts[0] === "me") {
      const mine = [...stokvels.values()].filter((s) => s.members.includes(user.id));
      return send(res, 200, {
        user: publicUser(user),
        stokvels: mine.map((s) => ({ id: s.id, name: s.name, amountZar: s.amountZar, phase: s.phase, members: s.members.length })),
      });
    }
    if (req.method === "POST" && parts[0] === "wallet") return send(res, 200, connectWallet(user));
    if (req.method === "POST" && parts[0] === "stokvels" && !parts[1]) return send(res, 200, { id: createStokvel(user, body).id });
    const s = parts[0] === "stokvels" && stokvels.get(parts[1]);
    if (!s) throw new Oops(404, "Not found");
    if (req.method === "POST" && parts[2] === "join") { join(s, user); return send(res, 200, { ok: true }); }
    if (!s.members.includes(user.id)) throw new Oops(403, "You're not a member of this stokvel");
    if (!parts[2]) return send(res, 200, view(s, user.id));
    if (req.method !== "POST") throw new Oops(404, "Not found");
    if (parts[2] === "chat") chat(s, user, body.text);
    else if (parts[2] === "contract") return send(res, 200, { version: await propose(s, user, body.text) });
    else if (parts[2] === "agree") agree(s, user, Number(body.version));
    else throw new Oops(404, "Not found");
    return send(res, 200, { ok: true });
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://x");
      if (url.pathname === "/events") {
        const user = userFor(url.searchParams.get("token"));
        const s = stokvels.get(url.searchParams.get("s"));
        if (!user || !s || !s.members.includes(user.id)) throw new Oops(401, "Please sign in");
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
        const client = { res, userId: user.id, stokvelId: s.id };
        clients.add(client);
        res.write(`data: ${JSON.stringify(view(s, user.id))}\n\n`);
        req.on("close", () => clients.delete(client));
        return;
      }
      if (url.pathname.startsWith("/api/")) return await api(req, res, url);
      const rel = decodeURIComponent(url.pathname === "/" ? "/landing.html" : url.pathname);
      const file = path.join(UI_DIR, path.normalize(rel));
      if (!file.startsWith(UI_DIR + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end("Not found"); }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      if (!e.status) console.error(e);
      send(res, e.status || 500, { error: e.status ? e.message : "Something went wrong" });
    }
  });

  return { server, idle };
}

module.exports = { createPlatform };

if (require.main === module) {
  const PORT = Number(process.env.PLATFORM_PORT || 3200);
  createPlatform().server.listen(PORT, "0.0.0.0", () => {
    console.log(`\nAyuuto platform running.`);
    console.log(`  Laptop:  http://localhost:${PORT}/`);
    console.log(`  Phones:  http://${lanIp()}:${PORT}/`);
    console.log(`  AI:      ${keyFromEnvFile() ? "Claude" : keyFromEnvFile("GEMINI_API_KEY") ? "Gemini" : "text reader (no ANTHROPIC_API_KEY or GEMINI_API_KEY in .env)"}\n`);
  });
}
