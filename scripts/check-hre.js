import hre from "hardhat";

async function main() {
  console.log("Conectando a rede...");
  const { ethers } = await hre.network.connect();
  
  console.log("Has ethers via connect:", !!ethers);
  if (ethers) {
    const signers = await ethers.getSigners();
    console.log("Signer 0:", signers[0].address);
    console.log("Balance:", await ethers.provider.getBalance(signers[0].address));
  }
}

main().catch(console.error);
