import amqp from 'amqplib';
import { ethers } from 'ethers';
import * as dotenv from 'dotenv';
import express from 'express';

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

app.post('/web3/mint-vip-pass', async (req, res) => {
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

app.post('/web3/stake', async (req, res) => {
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

app.post('/web3/vote', async (req, res) => {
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

app.post('/web3/create-proposal', async (req, res) => {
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
    startRabbitMQ();
});
