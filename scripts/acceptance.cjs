const hre = require("hardhat");

async function main() {
  const [a, b, c] = await hre.ethers.getSigners();
  const address = require("../public/contract-config.json").address;
  const token = await hre.ethers.getContractAt("StudentSkillToken", address);
  const units = hre.ethers.parseUnits;
  const fmt = (value) => hre.ethers.formatUnits(value, 18);

  await token.transfer(b.address, units("100", 18));
  await token.approve(b.address, units("50", 18));
  await token.connect(b).transferFrom(a.address, c.address, units("30", 18));
  console.log("A:", fmt(await token.balanceOf(a.address)));
  console.log("B:", fmt(await token.balanceOf(b.address)));
  console.log("C:", fmt(await token.balanceOf(c.address)));
  console.log("Allowance:", fmt(await token.allowance(a.address, b.address)));

  let bRejected = false;
  let cRejected = false;
  try { await token.connect(b).transferFrom(a.address, c.address, units("21", 18)); } catch { bRejected = true; }
  try { await token.connect(c).transfer(c.address, units("31", 18)); } catch { cRejected = true; }
  await token.approve(b.address, 0);

  console.log("B rejected:", bRejected);
  console.log("C rejected:", cRejected);
  console.log("Allowance after revoke:", fmt(await token.allowance(a.address, b.address)));
  console.log("Supply:", fmt(await token.totalSupply()));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
