// Hardhat settings for the Team1 x OKX Mini Hackathon starter.
// You should not need to change this file.

require("@nomicfoundation/hardhat-ethers");
require("@nomicfoundation/hardhat-chai-matchers");
require("dotenv").config();

// Read your wallet key from the .env file. It may start with 0x or not.
// We only use it if it looks right (64 letters and numbers), so a typo
// does not stop the tests from running. "npm run check" tells you if it is wrong.
let privateKey = (process.env.PRIVATE_KEY || "").trim().replace(/^["']|["']$/g, "");
if (privateKey && !privateKey.startsWith("0x")) {
  privateKey = "0x" + privateKey;
}
const keyLooksRight = /^0x[0-9a-fA-F]{64}$/.test(privateKey);

module.exports = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      // "paris" keeps the compiled code compatible with every EVM chain, including Fuji.
      evmVersion: "paris",
    },
  },
  networks: {
    fuji: {
      url: process.env.FUJI_RPC_URL || "https://api.avax-test.network/ext/bc/C/rpc",
      chainId: 43113,
      accounts: keyLooksRight ? [privateKey] : [],
    },
  },
};
