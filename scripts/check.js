// Run with: npm run check
// Confirms that your wallet is loaded, you are on Fuji, and you have test AVAX.

const { ethers, network } = require("hardhat");
const { getWalletOrExplain } = require("./helpers");

async function main() {
  const wallet = await getWalletOrExplain();
  if (!wallet) {
    process.exitCode = 1;
    return;
  }

  const chain = await ethers.provider.getNetwork();
  const balance = await ethers.provider.getBalance(wallet.address);

  console.log("Network name:   ", network.name);
  console.log("Chain ID:       ", chain.chainId.toString(), "(Fuji is 43113)");
  console.log("Your address:   ", wallet.address);
  console.log("Your balance:   ", ethers.formatEther(balance), "AVAX");

  if (chain.chainId !== 43113n) {
    console.log("\nWARNING: this is not Fuji. Run it with: npm run check");
  } else if (balance === 0n) {
    console.log("\nYour balance is zero. Get test AVAX from the faucet, then run this again.");
  } else {
    console.log("\nAll good. You are ready to deploy.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
