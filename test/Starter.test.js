// Run with: npm test
// Tests run on a temporary local blockchain. They cost nothing and need no wallet.
// Judges award points for tests, so write tests for your own contract too.

const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Starter", function () {
  async function deployStarter() {
    const [owner, someoneElse] = await ethers.getSigners();
    const Starter = await ethers.getContractFactory("Starter");
    const starter = await Starter.deploy("first message");
    await starter.waitForDeployment();
    return { starter, owner, someoneElse };
  }

  it("remembers the owner and the first message", async function () {
    const { starter, owner } = await deployStarter();
    expect(await starter.owner()).to.equal(owner.address);
    expect(await starter.message()).to.equal("first message");
  });

  it("lets the owner change the message", async function () {
    const { starter } = await deployStarter();
    await starter.setMessage("new message");
    expect(await starter.message()).to.equal("new message");
    expect(await starter.updateCount()).to.equal(1n);
  });

  it("stops anyone else changing the message", async function () {
    const { starter, someoneElse } = await deployStarter();
    await expect(starter.connect(someoneElse).setMessage("hacked")).to.be.revertedWith(
      "Only the owner can do this"
    );
  });
});
