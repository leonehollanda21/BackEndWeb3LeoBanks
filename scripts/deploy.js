import hre from "hardhat";

/**
 * Script de Deploy Sequencial — LeoBanks DeFi Protocol MVP
 * Ordem: LeoToken → LeoBanksVIP → LeoBanksStaking → LeoBanksDAO → LeoBanksEscrow
 *
 * Hardhat 3.4.0: ethers vem do objeto retornado por hre.network.connect()
 * Chainlink ETH/USD Price Feed na Sepolia Testnet:
 * https://docs.chain.link/data-feeds/price-feeds/addresses?network=ethereum&page=1
 */

// Endereço oficial do Chainlink ETH/USD Feed na rede Sepolia
const CHAINLINK_SEPOLIA_ETH_USD = "0x694AA1769357215DE4FAC081bf1f309aDC325306";

async function main() {
  console.log("🔗 Conectando ao provedor de rede...");

  // Hardhat 3.4.0+: ethers vem do network.connect()
  const { ethers } = await hre.network.connect();

  const [deployer] = await ethers.getSigners();

  console.log(`\n🚀 Iniciando deploy com a carteira: ${deployer.address}`);
  console.log(`   Saldo disponivel: ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ETH\n`);

  // ─── 1. LeoToken (ERC-20 $LEO) ───────────────────────────────────────────
  console.log("📄 [1/5] Deployando LeoToken ($LEO)...");
  const LeoToken = await ethers.getContractFactory("LeoToken");

  const leoToken = await LeoToken.deploy(deployer.address);
  await leoToken.waitForDeployment();
  const leoTokenAddress = await leoToken.getAddress();
  console.log(`   ✅ LeoToken publicado: ${leoTokenAddress}`);

  // ─── 2. LeoBanksVIP (ERC-721 NFT) ────────────────────────────────────────
  console.log("\n📄 [2/5] Deployando LeoBanksVIP (NFT VIP Pass)...");
  const LeoBanksVIP = await ethers.getContractFactory("LeoBanksVIP");
  const leoBanksVIP = await LeoBanksVIP.deploy(deployer.address);
  await leoBanksVIP.waitForDeployment();
  const vipAddress = await leoBanksVIP.getAddress();
  console.log(`   ✅ LeoBanksVIP publicado: ${vipAddress}`);

  // ─── 3. LeoBanksStaking (Staking + Chainlink Oracle) ─────────────────────
  console.log("\n📄 [3/5] Deployando LeoBanksStaking (Staking + Oracle)...");
  const LeoBanksStaking = await ethers.getContractFactory("LeoBanksStaking");
  const staking = await LeoBanksStaking.deploy(
    leoTokenAddress,             // $LEO Token
    CHAINLINK_SEPOLIA_ETH_USD,   // Chainlink ETH/USD Feed
    deployer.address             // Owner (banco)
  );
  await staking.waitForDeployment();
  const stakingAddress = await staking.getAddress();
  console.log(`   ✅ LeoBanksStaking publicado: ${stakingAddress}`);

  // ─── 4. LeoBanksDAO (Governança) ─────────────────────────────────────────
  console.log("\n📄 [4/5] Deployando LeoBanksDAO (Governança)...");
  const LeoBanksDAO = await ethers.getContractFactory("LeoBanksDAO");
  const dao = await LeoBanksDAO.deploy(
    leoTokenAddress,  // Token de governança $LEO
    deployer.address  // Owner (banco)
  );
  await dao.waitForDeployment();
  const daoAddress = await dao.getAddress();
  console.log(`   ✅ LeoBanksDAO publicado: ${daoAddress}`);

  // ─── 5. LeoBanksEscrow (Garantia B2B/P2P) ────────────────────────────────
  console.log("\n📄 [5/5] Deployando LeoBanksEscrow (Garantia B2B)...");
  const LeoBanksEscrow = await ethers.getContractFactory("LeoBanksEscrow");
  const escrow = await LeoBanksEscrow.deploy();
  await escrow.waitForDeployment();
  const escrowAddress = await escrow.getAddress();
  console.log(`   ✅ LeoBanksEscrow publicado: ${escrowAddress}`);

  // ─── Resumo Final ─────────────────────────────────────────────────────────
  console.log("\n" + "=".repeat(65));
  console.log("🎯 DEPLOY CONCLUIDO — PROTOLOCO LEOBANKS DEFI MVP");
  console.log("=".repeat(65));
  console.log(`   LeoToken ($LEO)  : ${leoTokenAddress}`);
  console.log(`   LeoBanksVIP (NFT): ${vipAddress}`);
  console.log(`   LeoBanksStaking  : ${stakingAddress}`);
  console.log(`   LeoBanksDAO      : ${daoAddress}`);
  console.log(`   LeoBanksEscrow   : ${escrowAddress}`);
  console.log("=".repeat(65));
  console.log("\n📋 Cole os enderecos acima no seu arquivo .env:");
  console.log(`   CONTRACT_ADDRESS=${escrowAddress}`);
  console.log(`   LEO_TOKEN_ADDRESS=${leoTokenAddress}`);
  console.log(`   VIP_ADDRESS=${vipAddress}`);
  console.log(`   STAKING_ADDRESS=${stakingAddress}`);
  console.log(`   DAO_ADDRESS=${daoAddress}`);
  console.log("\n🔗 Verifique no Etherscan Sepolia: https://sepolia.etherscan.io");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
