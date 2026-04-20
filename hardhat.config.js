import ethersPlugin from "@nomicfoundation/hardhat-ethers";
import "dotenv/config";

/** @type import('hardhat/config').HardhatUserConfig */
export default {
  // Registro declarativo de plugins — OBRIGATÓRIO no Hardhat 3.4.0+
  plugins: [
    ethersPlugin
  ],
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    ...(process.env.ALCHEMY_API_URL && {
      sepolia: {
        type: "http",
        url: process.env.ALCHEMY_API_URL,
        accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
        chainId: 11155111,
      },
    }),
  },
};
