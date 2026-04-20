// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title LeoBanksDAO
 * @dev Governança Descentralizada simplificada do ecossistema LeoBanks.
 *      Portadores de $LEO Token podem votar em propostas de atualização de taxas do banco.
 *      Peso do voto é proporcional ao saldo de $LEO do votante no momento do voto.
 *      Uma proposta é aprovada se atingir quórum mínimo de $LEO votados.
 */
contract LeoBanksDAO is Ownable {

    // Referência ao token $LEO para checar elegibilidade de voto
    IERC20 public immutable leoToken;

    // Quórum mínimo para aprovação: 1.000 $LEO (em wei)
    uint256 public constant QUORUM = 1_000 * 10 ** 18;

    // Tempo máximo de votação: 7 dias
    uint256 public constant VOTING_PERIOD = 7 days;

    // Contagem de propostas
    uint256 public proposalCount;

    // Enum de estado da proposta
    enum ProposalState { Active, Approved, Rejected, Expired }

    // Estrutura de uma proposta de governança
    struct Proposal {
        uint256 id;
        string description;     // O que a proposta muda (ex: "Ajustar taxa de saque para 0.1%")
        address proposer;       // Quem criou
        uint256 createdAt;      // Timestamp de criação
        uint256 votesFor;       // $LEO votados a favor
        uint256 votesAgainst;   // $LEO votados contra
        bool executed;          // Se a decisão foi registrada
        ProposalState state;
    }

    // Mapeamento de ID => Proposta
    mapping(uint256 => Proposal) public proposals;

    // Controle de votos: proposalId => (carteira => já votou)
    mapping(uint256 => mapping(address => bool)) public hasVoted;

    // Eventos
    event ProposalCreated(uint256 indexed proposalId, address indexed proposer, string description);
    event Voted(uint256 indexed proposalId, address indexed voter, bool support, uint256 weight);
    event ProposalFinalized(uint256 indexed proposalId, ProposalState result);

    /**
     * @dev Inicializa a DAO com o endereço do token de governança $LEO.
     * @param _leoToken Endereço do contrato LeoToken.
     * @param initialOwner Endereço do banco (owner).
     */
    constructor(address _leoToken, address initialOwner) Ownable(initialOwner) {
        leoToken = IERC20(_leoToken);
    }

    /**
     * @dev Cria uma nova proposta de governança. Requer ter saldo mínimo de $LEO.
     * @param description Descrição da proposta (ex: "Alterar taxa de câmbio interno para 0.5%").
     */
    function createProposal(string calldata description) external returns (uint256) {
        require(leoToken.balanceOf(msg.sender) >= 100 * 10 ** 18, "LeoBanksDAO: saldo minimo de 100 $LEO para propor");
        require(bytes(description).length > 0, "LeoBanksDAO: descricao nao pode ser vazia");

        uint256 proposalId = proposalCount++;
        proposals[proposalId] = Proposal({
            id: proposalId,
            description: description,
            proposer: msg.sender,
            createdAt: block.timestamp,
            votesFor: 0,
            votesAgainst: 0,
            executed: false,
            state: ProposalState.Active
        });

        emit ProposalCreated(proposalId, msg.sender, description);
        return proposalId;
    }

    /**
     * @dev Vota em uma proposta ativa. Peso do voto = saldo de $LEO no momento.
     * @param proposalId ID da proposta.
     * @param support True = a favor | False = contra.
     */
    function vote(uint256 proposalId, bool support) external {
        Proposal storage proposal = proposals[proposalId];

        require(proposal.state == ProposalState.Active, "LeoBanksDAO: proposta nao esta ativa");
        require(block.timestamp <= proposal.createdAt + VOTING_PERIOD, "LeoBanksDAO: periodo de votacao encerrado");
        require(!hasVoted[proposalId][msg.sender], "LeoBanksDAO: voce ja votou nesta proposta");

        uint256 weight = leoToken.balanceOf(msg.sender);
        require(weight > 0, "LeoBanksDAO: nenhum $LEO para votar");

        hasVoted[proposalId][msg.sender] = true;

        if (support) {
            proposal.votesFor += weight;
        } else {
            proposal.votesAgainst += weight;
        }

        emit Voted(proposalId, msg.sender, support, weight);
    }

    /**
     * @dev Finaliza uma proposta após o período de votação.
     *      Qualquer um pode chamar para computar o resultado.
     * @param proposalId ID da proposta a finalizar.
     */
    function finalizeProposal(uint256 proposalId) external {
        Proposal storage proposal = proposals[proposalId];

        require(proposal.state == ProposalState.Active, "LeoBanksDAO: proposta ja finalizada");
        require(
            block.timestamp > proposal.createdAt + VOTING_PERIOD,
            "LeoBanksDAO: periodo de votacao ainda em andamento"
        );

        proposal.executed = true;

        uint256 totalVotes = proposal.votesFor + proposal.votesAgainst;

        if (totalVotes < QUORUM) {
            proposal.state = ProposalState.Expired; // Não atingiu quórum mínimo
        } else if (proposal.votesFor > proposal.votesAgainst) {
            proposal.state = ProposalState.Approved;
        } else {
            proposal.state = ProposalState.Rejected;
        }

        emit ProposalFinalized(proposalId, proposal.state);
    }

    /**
     * @dev Retorna os detalhes de uma proposta.
     */
    function getProposal(uint256 proposalId) external view returns (Proposal memory) {
        return proposals[proposalId];
    }

    /**
     * @dev Retorna o estado atual de uma proposta.
     *      Se o prazo expirou mas ainda não foi finalizada, retorna Expired.
     */
    function getProposalState(uint256 proposalId) external view returns (ProposalState) {
        Proposal storage proposal = proposals[proposalId];
        if (
            proposal.state == ProposalState.Active &&
            block.timestamp > proposal.createdAt + VOTING_PERIOD
        ) {
            return ProposalState.Expired;
        }
        return proposal.state;
    }
}
