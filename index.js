import amqp from 'amqplib';
import { ethers } from 'ethers';
import * as dotenv from 'dotenv';
import express from 'express';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { authenticate } from './middleware/auth.js';
import { requireRole } from './middleware/requireRole.js';

import EscrowArtifact   from './artifacts/contracts/LeoBanksEscrow.sol/LeoBanksEscrow.json'   with { type: "json" };
import VIPArtifact      from './artifacts/contracts/LeoBanksVIP.sol/LeoBanksVIP.json'         with { type: "json" };
import StakingArtifact  from './artifacts/contracts/LeoBanksStaking.sol/LeoBanksStaking.json' with { type: "json" };
import DAOArtifact      from './artifacts/contracts/LeoBanksDAO.sol/LeoBanksDAO.json'         with { type: "json" };
import LeoTokenArtifact from './artifacts/contracts/LeoToken.sol/LeoToken.json'               with { type: "json" };

dotenv.config();

const app = express();
app.use(express.json());

app.use((req, res, next) => {
    const allowedOrigins = [
        'http://localhost:8080',
        'http://localhost:5173',
        'http://127.0.0.1:8080',
        'http://127.0.0.1:5173',
    ];
    const origin = req.headers.origin;
    if (!origin || allowedOrigins.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin || '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
});

// ── Swagger / OpenAPI ────────────────────────────────────────────────────────

const swaggerDefinition = {
    openapi: '3.0.0',
    info: {
        title: '🔗 LeoBanks Web3 Service',
        version: '1.0.0',
        description: `API REST para interação com os contratos inteligentes do ecossistema **LeoBanks DeFi**
        
**Contratos disponíveis:**
- 🔒 **Escrow** — Bloqueio e liberação de fundos
- 🏅 **VIP Pass (NFT ERC-721)** — Mint de passes de acesso exclusivo
- 💎 **Staking** — Travamento de $LEO por 30 dias com APR dinâmico
- 🗳️ **DAO** — Governança descentralizada (propostas e votos)
- 🪙 **$LEO Token** — Token nativo do ecossistema

**Autenticação:** Todas as rotas (exceto \`/health\`) requerem JWT Bearer Token.`,
        contact: {
            name: 'LeoBanks Dev',
        },
    },
    servers: [
        { url: 'http://localhost:8083', description: 'Local (direto)' },
        { url: 'http://localhost:80/web3', description: 'Via API Gateway (Nginx)' },
    ],
    components: {
        securitySchemes: {
            bearerAuth: {
                type: 'http',
                scheme: 'bearer',
                bearerFormat: 'JWT',
                description: 'Token JWT obtido em POST /auth/login no Auth Service (porta 8085)',
            },
        },
        schemas: {
            HealthResponse: {
                type: 'object',
                properties: {
                    status: { type: 'string', example: 'UP' },
                    service: { type: 'string', example: 'BackEndWeb3LeoBanks' },
                    wallet_address: { type: 'string', example: '0xAbCd...' },
                    contracts: {
                        type: 'object',
                        properties: {
                            escrow:   { type: 'string' },
                            vip:      { type: 'string' },
                            staking:  { type: 'string' },
                            dao:      { type: 'string' },
                            leoToken: { type: 'string' },
                        },
                    },
                },
            },
            MintVIPRequest: {
                type: 'object',
                required: ['wallet'],
                properties: {
                    wallet: {
                        type: 'string',
                        example: '0xAbCd1234...',
                        description: 'Endereço Ethereum do destinatário do VIP Pass (0x...)',
                    },
                },
            },
            MintVIPResponse: {
                type: 'object',
                properties: {
                    success:   { type: 'boolean' },
                    tx_hash:   { type: 'string', example: '0xabc123...' },
                    token_id:  { type: 'string', example: '1' },
                    recipient: { type: 'string', example: '0xAbCd1234...' },
                },
            },
            StakeRequest: {
                type: 'object',
                required: ['amount'],
                properties: {
                    amount: {
                        type: 'string',
                        example: '100',
                        description: 'Quantidade de $LEO a travar (como string para precisão)',
                    },
                },
            },
            StakeResponse: {
                type: 'object',
                properties: {
                    success:        { type: 'boolean' },
                    tx_hash:        { type: 'string' },
                    amount_staked:  { type: 'string', example: '100' },
                    position_index: { type: 'string', example: '0' },
                    effective_apr:  { type: 'string', example: '12%' },
                    eth_price_usd:  { type: 'string', example: '3200.00' },
                    unlock_in:      { type: 'string', example: '30 days' },
                },
            },
            VoteRequest: {
                type: 'object',
                required: ['proposal_id', 'support'],
                properties: {
                    proposal_id: { type: 'integer', example: 1 },
                    support:     { type: 'boolean', example: true, description: 'true = A favor | false = Contra' },
                },
            },
            VoteResponse: {
                type: 'object',
                properties: {
                    success:               { type: 'boolean' },
                    tx_hash:               { type: 'string' },
                    proposal_id:           { type: 'integer' },
                    support:               { type: 'boolean' },
                    current_votes_for:     { type: 'string', example: '150.0' },
                    current_votes_against: { type: 'string', example: '20.0' },
                },
            },
            CreateProposalRequest: {
                type: 'object',
                required: ['description'],
                properties: {
                    description: {
                        type: 'string',
                        example: 'Reduzir taxa de saque de 0.5% para 0.25%',
                        description: 'Descrição da proposta de governança',
                    },
                },
            },
            CreateProposalResponse: {
                type: 'object',
                properties: {
                    success:     { type: 'boolean' },
                    tx_hash:     { type: 'string' },
                    proposal_id: { type: 'string', example: '1' },
                    description: { type: 'string' },
                },
            },
            ErrorResponse: {
                type: 'object',
                properties: {
                    error: { type: 'string', example: 'Invalid or missing wallet address' },
                },
            },
        },
    },
    security: [{ bearerAuth: [] }],
    paths: {
        '/health': {
            get: {
                tags: ['Status'],
                summary: 'Health check do serviço Web3',
                description: 'Retorna o status do serviço, o endereço da wallet operacional e os endereços dos contratos deployados. **Não requer autenticação.**',
                security: [],
                responses: {
                    200: {
                        description: 'Serviço operacional',
                        content: { 'application/json': { schema: { $ref: '#/components/schemas/HealthResponse' } } },
                    },
                },
            },
        },
        '/web3/mint-vip-pass': {
            post: {
                tags: ['VIP Pass (NFT)'],
                summary: 'Mintar VIP Pass NFT (ERC-721)',
                description: `Emite um NFT VIP Pass para o endereço de wallet informado.
                
**Permissão:** Apenas \`ROLE_ADMIN\`

O contrato LeoBanksVIP emite o token e emite o evento \`VIPPassMinted\`.`,
                requestBody: {
                    required: true,
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/MintVIPRequest' } } },
                },
                responses: {
                    200: {
                        description: 'NFT mintado com sucesso',
                        content: { 'application/json': { schema: { $ref: '#/components/schemas/MintVIPResponse' } } },
                    },
                    400: { description: 'Wallet inválida', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
                    401: { description: 'Token ausente ou inválido' },
                    403: { description: 'Role insuficiente (requer ROLE_ADMIN)' },
                    500: { description: 'Erro na transação blockchain' },
                },
            },
        },
        '/web3/stake': {
            post: {
                tags: ['Staking ($LEO)'],
                summary: 'Travar $LEO no contrato de Staking',
                description: `Realiza o staking de uma quantidade de \`$LEO\` por 30 dias.

**Fluxo:**
1. Aprova o contrato de Staking para gastar os tokens ($LEO \`approve\`)
2. Chama \`stake(amount)\` no contrato LeoBanksStaking
3. Retorna a posição de staking, APR efetivo e preço do ETH via Chainlink

**Permissão:** \`ROLE_VIP\` ou \`ROLE_ADMIN\``,
                requestBody: {
                    required: true,
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/StakeRequest' } } },
                },
                responses: {
                    200: {
                        description: 'Staking realizado com sucesso',
                        content: { 'application/json': { schema: { $ref: '#/components/schemas/StakeResponse' } } },
                    },
                    400: { description: 'Amount inválido' },
                    401: { description: 'Token ausente ou inválido' },
                    403: { description: 'Role insuficiente' },
                    500: { description: 'Erro na transação blockchain' },
                },
            },
        },
        '/web3/vote': {
            post: {
                tags: ['DAO (Governança)'],
                summary: 'Votar em uma proposta da DAO',
                description: `Registra um voto em uma proposta de governança existente.

**Permissão:** \`ROLE_VIP\` ou \`ROLE_ADMIN\``,
                requestBody: {
                    required: true,
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/VoteRequest' } } },
                },
                responses: {
                    200: {
                        description: 'Voto registrado com sucesso',
                        content: { 'application/json': { schema: { $ref: '#/components/schemas/VoteResponse' } } },
                    },
                    400: { description: 'proposal_id ou support ausente' },
                    401: { description: 'Token ausente ou inválido' },
                    403: { description: 'Role insuficiente' },
                    500: { description: 'Erro na transação blockchain' },
                },
            },
        },
        '/web3/create-proposal': {
            post: {
                tags: ['DAO (Governança)'],
                summary: 'Criar nova proposta de governança',
                description: `Cria uma nova proposta na DAO LeoBanks para votação comunitária.

**Permissão:** \`ROLE_VIP\` ou \`ROLE_ADMIN\``,
                requestBody: {
                    required: true,
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateProposalRequest' } } },
                },
                responses: {
                    200: {
                        description: 'Proposta criada com sucesso',
                        content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateProposalResponse' } } },
                    },
                    400: { description: 'Descrição ausente' },
                    401: { description: 'Token ausente ou inválido' },
                    403: { description: 'Role insuficiente' },
                    500: { description: 'Erro na transação blockchain' },
                },
            },
        },
    },
};

const swaggerSpec = swaggerJsdoc({
    definition: swaggerDefinition,
    apis: [], // usamos definição manual acima
});

// Serve o Swagger UI em /api-docs
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
    customSiteTitle: 'LeoBanks Web3 API',
    customCss: `
        .swagger-ui .topbar { background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%); }
        .swagger-ui .topbar-wrapper img { display: none; }
        .swagger-ui .topbar-wrapper::before { content: "🔗 LeoBanks Web3"; color: #ffd700; font-size: 1.4rem; font-weight: bold; font-family: sans-serif; }
        .swagger-ui .info .title { color: #ffd700; }
    `,
    swaggerOptions: {
        persistAuthorization: true,
        displayRequestDuration: true,
        docExpansion: 'list',
    },
}));

// Serve o JSON bruto em /api-docs.json (útil para tools externas)
app.get('/api-docs.json', (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
});

// ── Blockchain setup ────────────────────────────────────────────────────────

const PORT = process.env.PORT || 8083;

const RABBITMQ_URL = `amqp://${process.env.RABBITMQ_USER || 'guest'}:${process.env.RABBITMQ_PASS || 'guest'}@${process.env.RABBITMQ_HOST || 'localhost'}:${process.env.RABBITMQ_PORT || 5672}`;
const QUEUE_CREATE  = 'web3.contract.create';
const QUEUE_RELEASE = 'web3.contract.release';

const provider = new ethers.JsonRpcProvider(process.env.ALCHEMY_API_URL || "http://127.0.0.1:8545");
const wallet = process.env.PRIVATE_KEY
    ? new ethers.Wallet(process.env.PRIVATE_KEY, provider)
    : ethers.Wallet.createRandom().connect(provider);

const escrowAddress   = process.env.CONTRACT_ADDRESS;
const vipAddress      = process.env.VIP_ADDRESS;
const stakingAddress  = process.env.STAKING_ADDRESS;
const daoAddress      = process.env.DAO_ADDRESS;
const leoTokenAddress = process.env.LEO_TOKEN_ADDRESS;

function getContract(address, abi) {
    if (!address) throw new Error(`Contract address not set in .env`);
    return new ethers.Contract(address, abi, wallet);
}

async function startRabbitMQ() {
    try {
        const connection = await amqp.connect(RABBITMQ_URL);
        const channel = await connection.createChannel();

        await channel.assertQueue(QUEUE_CREATE,  { durable: true });
        await channel.assertQueue(QUEUE_RELEASE, { durable: true });

        console.log('[RabbitMQ] Connected, waiting for escrow events...');

        channel.consume(QUEUE_CREATE, async (msg) => {
            if (msg !== null) {
                const data = JSON.parse(msg.content.toString());
                console.log('[Escrow] New lock request:', data);

                try {
                    const escrowContract = getContract(escrowAddress, EscrowArtifact.abi);
                    const valueInWei = ethers.parseEther(data.amount.toString());
                    const tx = await escrowContract.initiateEscrow(data.beneficiary_wallet, { value: valueInWei });
                    await tx.wait();
                    console.log(`[Escrow] Locked. Hash: ${tx.hash}`);
                    channel.ack(msg);
                } catch (error) {
                    console.error('[Escrow] initiateEscrow failed:', error.message);
                }
            }
        });

        channel.consume(QUEUE_RELEASE, async (msg) => {
            if (msg !== null) {
                const data = JSON.parse(msg.content.toString());
                console.log(`[Escrow] Release request for agreement ${data.agreement_id}`);

                try {
                    const escrowContract = getContract(escrowAddress, EscrowArtifact.abi);
                    const tx = await escrowContract.releaseFunds(data.agreement_id);
                    await tx.wait();
                    console.log(`[Escrow] Released. Hash: ${tx.hash}`);
                    channel.ack(msg);
                } catch (error) {
                    console.error('[Escrow] releaseFunds failed:', error.message);
                }
            }
        });

    } catch (error) {
        console.error('[RabbitMQ] Connection failed:', error.message);
    }
}

// ── Rotas ────────────────────────────────────────────────────────────────────

app.get('/health', (req, res) => {
    res.json({
        status: 'UP',
        service: 'BackEndWeb3LeoBanks',
        wallet_address: wallet.address,
        contracts: {
            escrow:   escrowAddress   || 'not configured',
            vip:      vipAddress      || 'not configured',
            staking:  stakingAddress  || 'not configured',
            dao:      daoAddress      || 'not configured',
            leoToken: leoTokenAddress || 'not configured',
        }
    });
});

app.post('/web3/mint-vip-pass', authenticate, requireRole('ROLE_ADMIN'), async (req, res) => {
    const { wallet: clientWallet } = req.body;

    if (!clientWallet || !ethers.isAddress(clientWallet)) {
        return res.status(400).json({ error: 'Invalid or missing wallet address' });
    }

    try {
        const vipContract = getContract(vipAddress, VIPArtifact.abi);
        const tx = await vipContract.mintVIPPass(clientWallet);
        const receipt = await tx.wait();

        const event = receipt.logs
            .map(log => { try { return vipContract.interface.parseLog(log); } catch { return null; } })
            .find(e => e && e.name === 'VIPPassMinted');

        const tokenId = event ? event.args.tokenId.toString() : 'unknown';

        console.log(`[VIP] Pass #${tokenId} minted for ${clientWallet}`);
        res.json({ success: true, tx_hash: tx.hash, token_id: tokenId, recipient: clientWallet });
    } catch (error) {
        console.error('[VIP] mint failed:', error.message);
        res.status(500).json({ error: error.message });
    }
});

app.post('/web3/stake', authenticate, requireRole('ROLE_VIP', 'ROLE_ADMIN'), async (req, res) => {
    const { amount } = req.body;

    if (!amount || isNaN(amount) || Number(amount) <= 0) {
        return res.status(400).json({ error: 'Invalid or missing amount' });
    }

    try {
        const amountInWei     = ethers.parseEther(amount.toString());
        const leoContract     = getContract(leoTokenAddress, LeoTokenArtifact.abi);
        const stakingContract = getContract(stakingAddress, StakingArtifact.abi);

        const approveTx = await leoContract.approve(stakingAddress, amountInWei);
        await approveTx.wait();

        const stakeTx = await stakingContract.stake(amountInWei);
        const receipt = await stakeTx.wait();

        const event = receipt.logs
            .map(log => { try { return stakingContract.interface.parseLog(log); } catch { return null; } })
            .find(e => e && e.name === 'Staked');

        const positionIndex = event ? event.args.positionIndex.toString() : 'unknown';
        const currentAPR    = await stakingContract.getEffectiveAPR();
        const ethPrice      = await stakingContract.getLatestETHPrice();

        console.log(`[Staking] ${amount} $LEO staked. Position #${positionIndex} | APR: ${currentAPR}%`);
        res.json({
            success: true,
            tx_hash: stakeTx.hash,
            amount_staked: amount,
            position_index: positionIndex,
            effective_apr: `${currentAPR.toString()}%`,
            eth_price_usd: (Number(ethPrice) / 1e8).toFixed(2),
            unlock_in: '30 days',
        });
    } catch (error) {
        console.error('[Staking] failed:', error.message);
        res.status(500).json({ error: error.message });
    }
});

app.post('/web3/vote', authenticate, requireRole('ROLE_VIP', 'ROLE_ADMIN'), async (req, res) => {
    const { proposal_id, support } = req.body;

    if (proposal_id === undefined || support === undefined) {
        return res.status(400).json({ error: 'proposal_id and support are required' });
    }

    try {
        const daoContract = getContract(daoAddress, DAOArtifact.abi);
        const proposal    = await daoContract.getProposal(proposal_id);

        console.log(`[DAO] Voting on proposal #${proposal_id}: "${proposal.description}" — ${support ? 'FOR' : 'AGAINST'}`);

        const tx = await daoContract.vote(proposal_id, support);
        await tx.wait();

        const updated = await daoContract.getProposal(proposal_id);

        console.log(`[DAO] Vote recorded. Hash: ${tx.hash}`);
        res.json({
            success: true,
            tx_hash: tx.hash,
            proposal_id,
            support,
            current_votes_for:     ethers.formatEther(updated.votesFor),
            current_votes_against: ethers.formatEther(updated.votesAgainst),
        });
    } catch (error) {
        console.error('[DAO] vote failed:', error.message);
        res.status(500).json({ error: error.message });
    }
});

app.post('/web3/create-proposal', authenticate, requireRole('ROLE_VIP', 'ROLE_ADMIN'), async (req, res) => {
    const { description } = req.body;

    if (!description || description.length === 0) {
        return res.status(400).json({ error: 'description is required' });
    }

    try {
        const daoContract = getContract(daoAddress, DAOArtifact.abi);
        const tx          = await daoContract.createProposal(description);
        const receipt     = await tx.wait();

        const event = receipt.logs
            .map(log => { try { return daoContract.interface.parseLog(log); } catch { return null; } })
            .find(e => e && e.name === 'ProposalCreated');

        const proposalId = event ? event.args.proposalId.toString() : 'unknown';

        console.log(`[DAO] Proposal #${proposalId} created`);
        res.json({ success: true, tx_hash: tx.hash, proposal_id: proposalId, description });
    } catch (error) {
        console.error('[DAO] create-proposal failed:', error.message);
        res.status(500).json({ error: error.message });
    }
});

app.listen(PORT, () => {
    console.log(`[Web3 Service] Running on port ${PORT}`);
    console.log(`[Web3 Service] Swagger UI: http://localhost:${PORT}/api-docs`);
    startRabbitMQ();
});
