// Run with: npm test
// Behaviour agreed as five Given/When/Then scenarios (see README).

const { expect } = require("chai");
const { ethers } = require("hardhat");

const AMOUNT = ethers.parseEther("0.01");

describe("StokvelVault", function () {
  async function deployVault() {
    const [bot, thandi, sipho, lerato, outsider] = await ethers.getSigners();
    const Vault = await ethers.getContractFactory("StokvelVault");
    const vault = await Vault.connect(bot).deploy(AMOUNT, [thandi.address, sipho.address, lerato.address]);
    await vault.waitForDeployment();
    return { vault, bot, thandi, sipho, lerato, outsider, members: [thandi, sipho, lerato] };
  }

  async function everyoneSignsAndPays(vault, members) {
    for (const m of members) await vault.connect(m).accept();
    for (const m of members) await vault.connect(m).contribute({ value: AMOUNT });
  }

  // Scenario 1
  it("marks a member as signed and emits Accepted when they call accept()", async function () {
    const { vault, thandi } = await deployVault();
    await expect(vault.connect(thandi).accept()).to.emit(vault, "Accepted").withArgs(thandi.address);
    expect(await vault.hasAccepted(thandi.address)).to.equal(true);
  });

  // Scenario 2
  it("refuses accept() and contribute() from someone who is not a member", async function () {
    const { vault, outsider } = await deployVault();
    await expect(vault.connect(outsider).accept()).to.be.revertedWith("Not a member");
    await expect(vault.connect(outsider).contribute({ value: AMOUNT })).to.be.revertedWith("Not a member");
  });

  // Scenario 3
  it("records an exact contribution from a signed member and refuses wrong amount, double pay, or unsigned pay", async function () {
    const { vault, thandi, sipho } = await deployVault();

    await expect(vault.connect(sipho).contribute({ value: AMOUNT })).to.be.revertedWith("Sign accept() first");

    await vault.connect(thandi).accept();
    await expect(vault.connect(thandi).contribute({ value: AMOUNT / 2n })).to.be.revertedWith("Wrong amount");
    await expect(vault.connect(thandi).contribute({ value: AMOUNT }))
      .to.emit(vault, "Contributed")
      .withArgs(thandi.address, 1n, AMOUNT);
    expect(await vault.hasPaid(1n, thandi.address)).to.equal(true);
    await expect(vault.connect(thandi).contribute({ value: AMOUNT })).to.be.revertedWith("Already paid this round");
  });

  // Scenario 4
  it("pays the whole pot to the member whose turn it is and moves to the next round", async function () {
    const { vault, thandi, sipho, outsider, members } = await deployVault();
    await everyoneSignsAndPays(vault, members);

    // Anyone may trigger it; the money can only go to the member whose turn it is.
    await expect(vault.connect(outsider).payout()).to.changeEtherBalances(
      [thandi, vault],
      [AMOUNT * 3n, -AMOUNT * 3n]
    );
    expect(await vault.round()).to.equal(2n);

    for (const m of members) await vault.connect(m).contribute({ value: AMOUNT });
    await expect(vault.payout()).to.emit(vault, "PaidOut").withArgs(sipho.address, 2n, AMOUNT * 3n);
  });

  // Scenario 5
  it("refuses payout until everyone has paid, and refuses bad member lists at deploy", async function () {
    const { vault, thandi } = await deployVault();
    await vault.connect(thandi).accept();
    await vault.connect(thandi).contribute({ value: AMOUNT });
    await expect(vault.payout()).to.be.revertedWith("Not everyone has paid");

    const signers = await ethers.getSigners();
    const Vault = await ethers.getContractFactory("StokvelVault");
    const nine = signers.slice(1, 10).map((s) => s.address);
    await expect(Vault.deploy(AMOUNT, [])).to.be.revertedWith("Need 1 to 8 members");
    await expect(Vault.deploy(AMOUNT, nine)).to.be.revertedWith("Need 1 to 8 members");
    await expect(Vault.deploy(AMOUNT, [thandi.address, thandi.address])).to.be.revertedWith("Duplicate member");
  });
});
