# 🦁 BackEndWeb3LeoBanks — Serviço DeFi

Microsserviço responsável pela camada **Web3 / Blockchain** do ecossistema LeoBanks. Gerencia os smart contracts na rede **Sepolia Testnet** e se comunica com os demais microsserviços via **RabbitMQ**.

---

## 📋 Pré-requisitos

| Ferramenta | Versão Mínima | Link |
|---|---|---|
| Node.js | 18+ | [nodejs.org](https://nodejs.org) |
| npm | 9+ | (incluso no Node.js) |
| Conta Alchemy | — | [alchemy.com](https://alchemy.com) |
| Carteira MetaMask | — | [metamask.io](https://metamask.io) |
| RabbitMQ (Docker) | 3+ | [rabbitmq.com](https://rabbitmq.com) |

> ⚠️ **IMPORTANTE:** Nunca use uma carteira com ETH real. Use exclusivamente uma carteira de testes com ETH da faucet Sepolia.

---

## ⚡ Instalação

### 1. Clone o repositório e instale as dependências

```bash
cd BackEndWeb3LeoBanks
npm install
```

### 2. Configure as variáveis de ambiente

Copie o arquivo de exemplo e preencha com suas credenciais:

```bash
cp .env.example .env
```

Edite o arquivo `.env`:

```env
# RabbitMQ (mesmo do Ledger e OMS)
RABBITMQ_HOST=localhost
RABBITMQ_PORT=5672
RABBITMQ_USER=guest
RABBITMQ_PASS=guest

# Alchemy — crie uma chave em https://alchemy.com
ALCHEMY_API_URL=https://eth-sepolia.g.alchemy.com/v2/SUA_CHAVE_AQUI

# Chave privada da carteira de TESTES do MetaMask (sem 0x)
PRIVATE_KEY=sua_chave_privada_aqui

# Endereços dos contratos (preenchidos APÓS o deploy — Passo 4)
CONTRACT_ADDRESS=
LEO_TOKEN_ADDRESS=
VIP_ADDRESS=
STAKING_ADDRESS=
DAO_ADDRESS=
```

---

## 🚀 Passo a Passo para Rodar

### 3. Compilar os Smart Contracts

```bash
npx hardhat compile
```

Isso gera os ABIs na pasta `artifacts/`, que são usados pelo `index.js` para interagir com a blockchain.

---

### 4. Fazer o Deploy na Sepolia Testnet

> Certifique-se de que sua carteira de testes tem **ETH Sepolia** suficiente.  
> Faucet gratuita: [sepoliafaucet.com](https://sepoliafaucet.com) ou [faucet.alchemy.com](https://faucet.alchemy.com)

```bash
npx hardhat run scripts/deploy.js --network sepolia
```

O terminal exibirá os endereços dos 5 contratos deployados:

```
=================================================================
🎯 DEPLOY CONCLUIDO — PROTOCOLO LEOBANKS DEFI MVP
=================================================================
   LeoToken ($LEO)  : 0xAAAA...
   LeoBanksVIP (NFT): 0xBBBB...
   LeoBanksStaking  : 0xCCCC...
   LeoBanksDAO      : 0xDDDD...
   LeoBanksEscrow   : 0xEEEE...
=================================================================
```

**Cole esses endereços no seu `.env`** nas variáveis correspondentes.

---

### 5. Iniciar o Servidor

```bash
node index.js
```

O serviço estará disponível em: `http://localhost:8083`

---

## 📡 Endpoints da API

### Health Check

```
GET /health
```
Retorna o status do serviço e os endereços dos contratos carregados.

---

### 🎴 VIP Pass (NFT ERC-721)

**Minta um VIP Pass para um cliente Premium:**

```
POST /web3/mint-vip-pass
```

```json
{
  "wallet": "0xEnderecoDoCliente"
}
```

**Resposta:**
```json
{
  "success": true,
  "tx_hash": "0x...",
  "token_id": "1",
  "recipient": "0x..."
}
```

---

### 📈 Staking ($LEO)

**Trava tokens $LEO por 30 dias e consulta o APR via Oracle Chainlink:**

```
POST /web3/stake
```

```json
{
  "amount": "100"
}
```

**Resposta:**
```json
{
  "success": true,
  "tx_hash": "0x...",
  "amount_staked": "100",
  "position_index": "0",
  "effective_apr": "5%",
  "eth_price_usd": "3200.00",
  "unlock_in": "30 days"
}
```

---

### 🗳️ DAO — Governança

**Criar uma nova proposta:**

```
POST /web3/create-proposal
```

```json
{
  "description": "Ajustar taxa de juros para 0.5%"
}
```

**Votar em uma proposta:**

```
POST /web3/vote
```

```json
{
  "proposal_id": 0,
  "support": true
}
```

---

### 🔒 Escrow (via RabbitMQ)

O fluxo de Escrow é **orientado a eventos**, não HTTP. Os contratos são acionados automaticamente quando o serviço **Ledger** publica mensagens nas filas:

| Fila | Ação |
|---|---|
| `web3.contract.create` | Bloqueia fundos na blockchain (`initiateEscrow`) |
| `web3.contract.release` | Libera fundos para o fornecedor (`releaseFunds`) |

---

## 🏗️ Smart Contracts Deployados

| Contrato | Padrão | Função |
|---|---|---|
| `LeoToken` | ERC-20 | Token nativo `$LEO` do ecossistema |
| `LeoBanksVIP` | ERC-721 | NFT VIP Pass para clientes Premium |
| `LeoBanksStaking` | Custom + Chainlink | Staking de $LEO com APR dinâmico via Oracle |
| `LeoBanksDAO` | Custom | Governança descentralizada com votação |
| `LeoBanksEscrow` | Custom | Garantia B2B/P2P imutável na blockchain |

---

## 🐰 Integração com RabbitMQ

O RabbitMQ deve estar rodando antes de iniciar o serviço. Para subir rapidamente com Docker:

```bash
docker run -d --name rabbitmq -p 5672:5672 -p 15672:15672 rabbitmq:3-management
```

O painel de gerenciamento estará em: `http://localhost:15672` (usuário: `guest` / senha: `guest`)

---

## 🔗 Recursos Úteis

- [Etherscan Sepolia](https://sepolia.etherscan.io) — Verifique suas transações
- [Alchemy Dashboard](https://dashboard.alchemy.com) — Monitore as chamadas RPC
- [Chainlink ETH/USD Feed (Sepolia)](https://docs.chain.link/data-feeds/price-feeds/addresses?network=ethereum) — Oracle usado no Staking
