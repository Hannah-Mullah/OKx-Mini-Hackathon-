// Platform flow: sign in -> wallet -> create -> invite -> join -> contract -> agree -> deploy.
// Run with: npx hardhat test test/platform.test.js
// Everything runs in simulation: no AVAX, no email, no real Claude calls.

const { expect } = require("chai");
const { createPlatform } = require("../server/platform");
const { extractTerms, parseTerms } = require("../server/contract-ai");

const PASTED = [
  "Contribution: R300 per month",
  "Payout order: Sipho, Nomsa",
  "- R20 late fee if you pay after the 1st",
  "- Emergency withdrawals need everyone's OK",
].join("\n");

describe("Contract terms", function () {
  it("reads amount, payout order and rules from plain text", function () {
    const t = parseTerms(PASTED, ["Nomsa", "Sipho"]);
    expect(t.amountZar).to.equal(300);
    expect(t.orderNames).to.deep.equal(["Sipho", "Nomsa"]);
    expect(t.rules).to.have.length(2);
  });

  it("reads group chat: skips fine amounts, finds 'X first, then Y', drops the speaker name", function () {
    const chat = [
      "Sipho: Hi all! R500 each a month works for me.",
      "Sipho: Payout order: Sipho first, then Thandi. Late payment fine R50.",
    ].join("\n");
    const t = parseTerms(chat, ["Thandi", "Sipho"]);
    expect(t.amountZar).to.equal(500);
    expect(t.orderNames).to.deep.equal(["Sipho", "Thandi"]);
    expect(t.rules).to.deep.equal(["Late payment fine R50."]);
  });

  it("reads 'Lerato first, then Thandi' without the word 'order'", function () {
    const t = parseTerms("Thandi: R600 each a month. Lerato first, then Thandi. R50 fine if late.", ["Thandi", "Lerato"]);
    expect(t.amountZar).to.equal(600);
    expect(t.orderNames).to.deep.equal(["Lerato", "Thandi"]);
  });

  it("uses Claude when a key is set, and keeps every member in the order", async function () {
    let sent;
    const fetchImpl = async (url, init) => {
      sent = JSON.parse(init.body);
      const out = { amountZar: 250, payoutOrder: ["Sipho", "Stranger"], rules: ["Pay by the 1st"] };
      return { ok: true, json: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(out) }] }) };
    };
    const t = await extractTerms({ text: "R250", memberNames: ["Nomsa", "Sipho"], defaultAmount: 200, apiKey: "test-key", fetchImpl });
    expect(sent.model).to.equal("claude-opus-5-5");
    expect(t.source).to.equal("claude");
    expect(t.amountZar).to.equal(250);
    expect(t.orderNames).to.deep.equal(["Sipho", "Nomsa"]);
  });

  it("can call Claude on Google Cloud (Vertex AI) with a Google token instead of an API key", async function () {
    let url, init;
    const fetchImpl = async (u, i) => {
      url = u; init = i;
      const out = { amountZar: 400, payoutOrder: ["Sipho"], rules: ["Pay by the 1st"] };
      return { ok: true, json: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: "```json\n" + JSON.stringify(out) + "\n```" }] }) };
    };
    const vertex = async () => ({ project: "demo-proj", region: "global", token: "google-token" });
    const t = await extractTerms({ text: "R400", memberNames: ["Nomsa", "Sipho"], defaultAmount: 200, vertex, fetchImpl });
    expect(url).to.equal("https://aiplatform.googleapis.com/v1/projects/demo-proj/locations/global/publishers/anthropic/models/claude-opus-5-5:rawPredict");
    expect(init.headers.authorization).to.equal("Bearer google-token");
    expect(init.headers).to.not.have.property("x-api-key");
    const body = JSON.parse(init.body);
    expect(body.anthropic_version).to.equal("vertex-2023-10-16");
    expect(body).to.not.have.property("model");
    expect(t.source).to.equal("claude");
    expect(t.amountZar).to.equal(400);
    expect(t.orderNames).to.deep.equal(["Sipho", "Nomsa"]);
  });

  it("can use Gemini (cheapest Flash-Lite) with a Gemini API key", async function () {
    let url, init;
    const fetchImpl = async (u, i) => {
      url = u; init = i;
      const out = { amountZar: 350, payoutOrder: ["Sipho"], rules: ["Pay by the 1st"] };
      return { ok: true, json: async () => ({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(out) }] } }] }) };
    };
    const t = await extractTerms({ text: "R350", memberNames: ["Nomsa", "Sipho"], defaultAmount: 200, geminiKey: "g-key", fetchImpl });
    expect(url).to.equal("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent");
    expect(init.headers["x-goog-api-key"]).to.equal("g-key");
    const body = JSON.parse(init.body);
    expect(body.generationConfig.responseMimeType).to.equal("application/json");
    expect(t.source).to.equal("gemini");
    expect(t.amountZar).to.equal(350);
    expect(t.orderNames).to.deep.equal(["Sipho", "Nomsa"]);
  });

  it("falls back to the text reader when Claude fails", async function () {
    const fetchImpl = async () => ({ ok: false, status: 401, json: async () => ({}) });
    const t = await extractTerms({ text: PASTED, memberNames: ["Nomsa", "Sipho"], defaultAmount: 200, apiKey: "bad", fetchImpl });
    expect(t.source).to.equal("parser");
    expect(t.amountZar).to.equal(300);
  });
});

describe("Platform flow", function () {
  let platform, base;

  beforeEach(async function () {
    platform = createPlatform({ delay: 0, chainMode: async () => ({ mode: "simulated" }), sendEmail: async () => {}, apiKey: null, geminiKey: null });
    await new Promise((ok) => platform.server.listen(0, "127.0.0.1", ok));
    base = `http://127.0.0.1:${platform.server.address().port}`;
  });
  afterEach(async function () {
    platform.server.closeAllConnections();
    await new Promise((ok) => platform.server.close(ok));
  });

  async function call(method, path, { token, body } = {}) {
    const res = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, body: json, text };
  }
  async function member(name, phone) {
    const r = await call("POST", "/api/signin", { body: { name, phone, pin: "1234" } });
    await call("POST", "/api/wallet", { token: r.body.token });
    return r.body.token;
  }
  async function pair() {
    const nomsa = await member("Nomsa", "0821234567");
    const sipho = await member("Sipho", "0831234567");
    const { body } = await call("POST", "/api/stokvels", { token: nomsa, body: { name: "December Savers", amountZar: 200 } });
    await call("POST", `/api/stokvels/${body.id}/join`, { token: sipho });
    return { nomsa, sipho, id: body.id };
  }

  it("signs in, returns the same account for the same phone and PIN, and refuses a wrong PIN", async function () {
    const a = await call("POST", "/api/signin", { body: { name: "Nomsa", phone: "082 123 4567", pin: "1234" } });
    const b = await call("POST", "/api/signin", { body: { name: "Nomsa", phone: "0821234567", pin: "1234" } });
    const c = await call("POST", "/api/signin", { body: { name: "Nomsa", phone: "0821234567", pin: "9999" } });
    expect(a.status).to.equal(200);
    expect(b.body.user.id).to.equal(a.body.user.id);
    expect(c.status).to.equal(401);
  });

  it("needs a connected wallet before creating a stokvel, and never exposes the private key", async function () {
    const { body } = await call("POST", "/api/signin", { body: { name: "Nomsa", phone: "0821234567", pin: "1234" } });
    const early = await call("POST", "/api/stokvels", { token: body.token, body: { name: "X", amountZar: 200 } });
    expect(early.status).to.equal(400);
    const w = await call("POST", "/api/wallet", { token: body.token });
    expect(w.body.address).to.match(/^0x[0-9a-fA-F]{40}$/);
    const me = await call("GET", "/api/me", { token: body.token });
    expect(me.text).to.not.contain("privateKey");
  });

  it("lists my stokvels, and only members can read one", async function () {
    const { nomsa, id } = await pair();
    const me = await call("GET", "/api/me", { token: nomsa });
    expect(me.body.stokvels.map((s) => s.name)).to.deep.equal(["December Savers"]);
    const outsider = await member("Thandi", "0841234567");
    expect((await call("GET", `/api/stokvels/${id}`, { token: outsider })).status).to.equal(403);
    expect((await call("GET", `/api/stokvels/${id}`)).status).to.equal(401);
  });

  it("deploys only after every member agrees to the latest version, then moves money to the first in line", async function () {
    const { nomsa, sipho, id } = await pair();
    await call("POST", `/api/stokvels/${id}/contract`, { token: nomsa, body: { text: PASTED } });
    await call("POST", `/api/stokvels/${id}/contract`, { token: nomsa, body: { text: PASTED } });
    expect((await call("POST", `/api/stokvels/${id}/agree`, { token: nomsa, body: { version: 1 } })).status).to.equal(409);
    await call("POST", `/api/stokvels/${id}/agree`, { token: nomsa, body: { version: 2 } });
    await platform.idle();
    let view = (await call("GET", `/api/stokvels/${id}`, { token: nomsa })).body;
    expect(view.phase).to.equal("review");

    await call("POST", `/api/stokvels/${id}/agree`, { token: sipho, body: { version: 2 } });
    await platform.idle();
    view = (await call("GET", `/api/stokvels/${id}`, { token: sipho })).body;
    expect(view.phase).to.equal("live");
    expect(view.chain.mode).to.equal("simulated");
    expect(view.chain.contractAddress).to.match(/^0x[0-9a-fA-F]{40}$/);
    const [first, second] = view.version.orderNames.map((n) => view.members.find((m) => m.name === n));
    expect(first.name).to.equal("Sipho");
    expect(Number(first.balance)).to.be.greaterThan(Number(second.balance));
    expect(view.chain.transfers.some((t) => t.to === "Sipho" && t.from === "Vault")).to.equal(true);
  });

  it("needs two members before drafting a contract", async function () {
    const nomsa = await member("Nomsa", "0821234567");
    const { body } = await call("POST", "/api/stokvels", { token: nomsa, body: { name: "Solo", amountZar: 200 } });
    const r = await call("POST", `/api/stokvels/${body.id}/contract`, { token: nomsa, body: { text: PASTED } });
    expect(r.status).to.equal(400);
  });

  it("never serves files outside ui/", async function () {
    for (const p of ["/..%2f.env", "/%2e%2e/.env", "/../.env"]) {
      const r = await call("GET", p);
      expect(r.text).to.not.contain("PRIVATE_KEY");
    }
  });
});
