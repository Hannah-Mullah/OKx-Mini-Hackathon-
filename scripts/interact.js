// Run with: npm run interact
// Sends real transactions to your deployed contract and saves the hashes.
// You need at least two successful transaction hashes for the submission form.

const fs = require("fs");
const { ethers, network } = require("hardhat");
const { getWalletOrExplain } = require("./helpers");

const EXPLORER = "https://testnet.snowtrace.io";

async function main() {
  const wallet = await getWalletOrExplain();
  if (!wallet) {
    process.exitCode = 1;
    return;
  }

  const file = `deployed.${network.name}.json`;
  if (!fs.existsSync(file)) {
    console.log(`Cannot find ${file}. Run "npm run deploy" first.`);
    process.exitCode = 1;
    return;
  }
  const saved = JSON.parse(fs.readFileSync(file, "utf8"));
  const contract = await ethers.getContractAt(saved.contractName, saved.address);
  console.log("Using contract", saved.address, "on", network.name);

  // StokvelVault flow for one member: sign, pay this round, pay out the pot.
  // (Works as-is when the deploying wallet is the only member.)
  const contribution = await contract.contribution();
  const calls = [
    () => contract.accept(),
    () => contract.contribute({ value: contribution }),
    () => contract.payout(),
  ];

  const results = [];
  for (const send of calls) {
    const tx = await send();
    console.log("Sent. Waiting for confirmation:", tx.hash);
    const receipt = await tx.wait();
    const ok = receipt.status === 1;
    console.log(ok ? "Success." : "FAILED.", `${EXPLORER}/tx/${tx.hash}`);
    results.push({ hash: tx.hash, success: ok });
  }

  fs.writeFileSync(`transactions.${network.name}.json`, JSON.stringify(results, null, 2));
  console.log("\nTransaction hashes for the submission form:");
  results.filter((r) => r.success).forEach((r) => console.log(r.hash));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
