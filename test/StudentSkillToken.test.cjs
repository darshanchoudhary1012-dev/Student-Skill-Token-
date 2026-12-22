const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("StudentSkillToken", function () {
  const supply = ethers.parseUnits("1000000", 18);

  async function fixture() {
    const [owner, b, c] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("StudentSkillToken");
    const token = await Token.deploy();
    await token.waitForDeployment();
    return { token, owner, b, c };
  }

  it("returns correct metadata and fixed initial supply", async function () {
    const { token, owner } = await fixture();
    expect(await token.name()).to.equal("Student Skill Token");
    expect(await token.symbol()).to.equal("SST");
    expect(await token.decimals()).to.equal(18);
    expect(await token.totalSupply()).to.equal(supply);
    expect(await token.balanceOf(owner.address)).to.equal(supply);
  });

  it("transfers 100 SST from treasury to learner", async function () {
    const { token, owner, b } = await fixture();
    await token.transfer(b.address, ethers.parseUnits("100", 18));
    expect(await token.balanceOf(owner.address)).to.equal(ethers.parseUnits("999900", 18));
    expect(await token.balanceOf(b.address)).to.equal(ethers.parseUnits("100", 18));
  });

  it("creates and reads a 50 SST allowance", async function () {
    const { token, owner, b } = await fixture();
    await token.approve(b.address, ethers.parseUnits("50", 18));
    expect(await token.allowance(owner.address, b.address)).to.equal(ethers.parseUnits("50", 18));
  });

  it("allows delegated transfer of 30 SST and leaves 20 SST allowance", async function () {
    const { token, owner, b, c } = await fixture();
    await token.approve(b.address, ethers.parseUnits("50", 18));
    await token.connect(b).transferFrom(owner.address, c.address, ethers.parseUnits("30", 18));
    expect(await token.balanceOf(owner.address)).to.equal(ethers.parseUnits("999970", 18));
    expect(await token.balanceOf(c.address)).to.equal(ethers.parseUnits("30", 18));
    expect(await token.allowance(owner.address, b.address)).to.equal(ethers.parseUnits("20", 18));
  });

  it("rejects transfers when the treasury has insufficient balance", async function () {
    const { token, b } = await fixture();
    await expect(token.transfer(b.address, supply + 1n)).to.be.reverted;
  });

  it("rejects delegated transfers exceeding allowance", async function () {
    const { token, owner, b, c } = await fixture();
    await token.approve(b.address, ethers.parseUnits("20", 18));
    await expect(token.connect(b).transferFrom(owner.address, c.address, ethers.parseUnits("21", 18)))
      .to.be.reverted;
  });

  it("revokes allowance and keeps total supply unchanged", async function () {
    const { token, owner, b } = await fixture();
    await token.approve(b.address, ethers.parseUnits("50", 18));
    await token.approve(b.address, 0);
    expect(await token.allowance(owner.address, b.address)).to.equal(0);
    expect(await token.totalSupply()).to.equal(supply);
  });

  it("rejects transfers to the zero address", async function () {
    const { token } = await fixture();
    await expect(token.transfer(ethers.ZeroAddress, ethers.parseUnits("1", 18))).to.be.reverted;
  });
});
