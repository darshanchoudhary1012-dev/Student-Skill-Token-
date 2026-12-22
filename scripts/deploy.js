import hardhat from "hardhat";
import fs from "fs";
import path from "path";

async function main() {
  const { ethers, artifacts } = hardhat;
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();
  const Token = await ethers.getContractFactory("StudentSkillToken");
  const token = await Token.deploy();
  await token.waitForDeployment();

  const address = await token.getAddress();
  console.log("Contract deployed:", address);
  console.log("Chain ID:", network.chainId.toString());
  console.log("Deployer:", deployer.address);

  const publicDir = path.resolve("public");
  fs.mkdirSync(publicDir, { recursive: true });
  fs.writeFileSync(
    path.join(publicDir, "contract-config.json"),
    JSON.stringify({
      chainId: Number(network.chainId),
      address,
      name: "Student Skill Token",
      symbol: "SST"
    }, null, 2) + "\n"
  );
  fs.writeFileSync(
    path.join(publicDir, "StudentSkillToken.json"),
    JSON.stringify(await artifacts.readArtifact("StudentSkillToken"), null, 2) + "\n"
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
