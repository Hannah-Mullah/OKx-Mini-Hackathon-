// Creates the StokvelVault on Avalanche Fuji once everyone has agreed, then runs
// round 1: fund each member's demo wallet -> each member signs accept() and pays
// -> payout to the first member.
//
// DEMO WALLETS: each member gets a throwaway wallet held by this server, funded
// from the team wallet in .env (PRIVATE_KEY). In production each member would
// sign from their own wallet. Say this on stage.
//
// No PRIVATE_KEY, or SIMULATE_CHAIN=1 -> fake transactions so the demo still runs.

const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

const RPC = process.env.FUJI_RPC_URL || "https://api.avax-test.network/ext/bc/C/rpc";
const EXPLORER = "https://testnet.snowtrace.io/tx/";
const CONTRIBUTION = ethers.parseEther(process.env.CONTRIBUTION_AVAX || "0.001");
const GAS_TOPUP = ethers.parseEther(process.env.GAS_TOPUP_AVAX || "0.004"); // per member, for accept + contribute
const ARTIFACT = path.join(__dirname, "..", "artifacts", "contracts", "StokvelVault.sol", "StokvelVault.json");

const simulate = () => process.env.SIMULATE_CHAIN === "1" || !process.env.PRIVATE_KEY;

function makeWallet() {
  const w = ethers.Wallet.createRandom();
  return { address: w.address, privateKey: w.privateKey };
}

const fakeTx = () => "0x" + [...Array(64)].map(() => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const link = (hash) => ({ hash, url: EXPLORER + hash });

async function runOnChain(members, report) {
  if (simulate()) {
    report({ text: "(Simulated chain — set PRIVATE_KEY in .env for real Fuji transactions)" });
    await wait(1200); report({ text: "📜 Contract created", tx: link(fakeTx()) });
    await wait(1200); report({ text: `⛽ Funded ${members.length} member wallets`, tx: link(fakeTx()) });
    await wait(1200); report({ text: `✍️ All ${members.length} members signed and paid in`, tx: link(fakeTx()) });
    await wait(1200); report({ text: "💸 Payout sent", tx: link(fakeTx()) });
    return;
  }

  const provider = new ethers.JsonRpcProvider(RPC);
  const team = new ethers.NonceManager(new ethers.Wallet(process.env.PRIVATE_KEY, provider));
  const { abi, bytecode } = JSON.parse(fs.readFileSync(ARTIFACT, "utf8"));

  // 1. Create the contract with every member's wallet, in join order.
  const factory = new ethers.ContractFactory(abi, bytecode, team);
  const vault = await factory.deploy(CONTRIBUTION, members.map((m) => m.wallet.address));
  await vault.waitForDeployment();
  report({ text: `📜 Contract created at ${await vault.getAddress()}`, tx: link(vault.deploymentTransaction().hash) });

  // 2. Fund every member wallet at once (the nonce manager orders them).
  const fundTxs = await Promise.all(members.map((m) => team.sendTransaction({ to: m.wallet.address, value: CONTRIBUTION + GAS_TOPUP })));
  await Promise.all(fundTxs.map((t) => t.wait()));
  report({ text: `⛽ Funded ${members.length} member wallets`, tx: link(fundTxs[0].hash) });

  // 3. Each member signs accept() then pays in — members run in parallel.
  const payTxs = await Promise.all(members.map(async (m) => {
    const asMember = vault.connect(new ethers.Wallet(m.wallet.privateKey, provider));
    await (await asMember.accept()).wait();
    const tx = await asMember.contribute({ value: CONTRIBUTION });
    await tx.wait();
    return tx.hash;
  }));
  report({ text: `✍️ All ${members.length} members signed and paid in`, tx: link(payTxs[payTxs.length - 1]) });

  // 4. Pay out the pot to whoever's turn it is (the first member).
  const payout = await vault.payout();
  await payout.wait();
  report({ text: "💸 Payout sent", tx: link(payout.hash) });
}

module.exports = { runOnChain, makeWallet };
