// Shared by the scripts. You do not need to change this file.

const { ethers, network } = require("hardhat");

// Returns your wallet, or prints a plain explanation and returns null.
async function getWalletOrExplain() {
  if (network.name === "fuji") {
    const key = (process.env.PRIVATE_KEY || "").trim().replace(/^["']|["']$/g, "");
    if (!key) {
      console.log("PRIVATE_KEY is empty.");
      console.log("Open the .env file, paste your test wallet key after PRIVATE_KEY=, save the file and try again.");
      return null;
    }
    if (!/^(0x)?[0-9a-fA-F]{64}$/.test(key)) {
      console.log("PRIVATE_KEY does not look right.");
      console.log("It should be 64 letters and numbers, with or without 0x at the start.");
      console.log("Check for extra spaces, missing characters or a copied account address instead of the key.");
      return null;
    }
  }
  const signers = await ethers.getSigners();
  return signers.length > 0 ? signers[0] : null;
}

module.exports = { getWalletOrExplain };
