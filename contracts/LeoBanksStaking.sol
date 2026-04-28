// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@chainlink/contracts/src/v0.8/shared/interfaces/AggregatorV3Interface.sol";

/**
 * @title LeoBanksStaking
 * @dev Contrato de Staking do ecossistema LeoBanks.
 *      Permite que clientes travem $LEO por 2 minutos (modo teste) e recebam recompensas.
 *      A taxa APR é ajustada dinamicamente com base no preço ETH/USD via Chainlink Oracle.
 *      Proteção contra reentrância via ReentrancyGuard da OpenZeppelin.
 */
contract LeoBanksStaking is Ownable, ReentrancyGuard {

    // Referência ao token $LEO
    IERC20 public immutable leoToken;

    // Oracle Chainlink ETH/USD na rede Sepolia
    AggregatorV3Interface public immutable priceFeed;

    // Período de lock: 2 minutos em segundos (modo TESTE — alterar para 30 days em produção)
    uint256 public constant LOCK_PERIOD = 2 minutes;

    // APR base em porcentagem (ex: 10 = 10% ao ano).
    // Será ajustado por getEffectiveAPR() com base no preço ETH.
    uint256 public baseAPR = 10;

    // Estrutura de cada posição de staking
    struct StakePosition {
        uint256 amount;       // Quantidade de $LEO travados
        uint256 stakedAt;     // Timestamp do depósito
        bool withdrawn;       // Flag de saque
    }

    // Mapeamento carteira => lista de posições
    mapping(address => StakePosition[]) public positions;

    // Pool de recompensas: tokens $LEO depositados pelo banco para pagar yields
    uint256 public rewardPool;

    // Eventos
    event Staked(address indexed user, uint256 amount, uint256 positionIndex);
    event Withdrawn(address indexed user, uint256 amount, uint256 reward);
    event RewardPoolFunded(uint256 amount);
    event APRUpdated(uint256 newAPR);

    /**
     * @dev Inicializa o contrato com endereços do token e do oracle.
     * @param _leoToken Endereço do contrato LeoToken.
     * @param _priceFeed Endereço do Chainlink ETH/USD Price Feed (Sepolia).
     * @param initialOwner Endereço do banco (owner).
     */
    constructor(
        address _leoToken,
        address _priceFeed,
        address initialOwner
    ) Ownable(initialOwner) {
        leoToken = IERC20(_leoToken);
        priceFeed = AggregatorV3Interface(_priceFeed);
    }

    /**
     * @dev Consulta o preço atual do ETH em USD via Chainlink Oracle.
     * @return Preço do ETH em USD com 8 casas decimais.
     */
    function getLatestETHPrice() public view returns (int256) {
        (
            /* uint80 roundId */,
            int256 price,
            /* uint256 startedAt */,
            /* uint256 updatedAt */,
            /* uint80 answeredInRound */
        ) = priceFeed.latestRoundData();
        return price;
    }

    /**
     * @dev Calcula o APR efetivo com base no preço do ETH.
     *      Lógica: Se ETH > $3.000 → APR sobe para 15%; se < $1.500 → cai para 5%.
     *      Caso contrário: usa o baseAPR configurado.
     * @return APR efetivo em porcentagem.
     */
    function getEffectiveAPR() public view returns (uint256) {
        int256 price = getLatestETHPrice();
        // Chainlink retorna preço com 8 decimais. $3000 = 3000 * 1e8
        if (price > 3_000 * 1e8) {
            return 15; // Mercado aquecido: APR premium de 15%
        } else if (price < 1_500 * 1e8) {
            return 5;  // Mercado deprimido: APR conservador de 5%
        }
        return baseAPR; // Faixa neutra: APR padrão
    }

    /**
     * @dev Trava $LEO no contrato por 30 dias.
     * @param amount Quantidade de $LEO a travar (em wei).
     */
    function stake(uint256 amount) external nonReentrant {
        require(amount > 0, "LeoBanksStaking: valor invalido");
        require(leoToken.transferFrom(msg.sender, address(this), amount), "LeoBanksStaking: transferencia falhou");

        uint256 posIndex = positions[msg.sender].length;
        positions[msg.sender].push(StakePosition({
            amount: amount,
            stakedAt: block.timestamp,
            withdrawn: false
        }));

        emit Staked(msg.sender, amount, posIndex);
    }

    /**
     * @dev Saca $LEO + recompensa após o período de lock de 30 dias.
     * @param positionIndex Índice da posição a sacar.
     */
    function withdraw(uint256 positionIndex) external nonReentrant {
        StakePosition storage pos = positions[msg.sender][positionIndex];

        require(!pos.withdrawn, "LeoBanksStaking: posicao ja sacada");
        require(
            block.timestamp >= pos.stakedAt + LOCK_PERIOD,
            "LeoBanksStaking: periodo de lock ainda ativo"
        );

        uint256 effectiveAPR = getEffectiveAPR();

        // Cálculo da recompensa proporcional a 30 dias: amount * APR% * (30/365)
        uint256 reward = (pos.amount * effectiveAPR * 30) / (365 * 100);

        require(rewardPool >= reward, "LeoBanksStaking: pool de recompensas insuficiente");

        pos.withdrawn = true;
        rewardPool -= reward;

        uint256 totalToTransfer = pos.amount + reward;
        require(leoToken.transfer(msg.sender, totalToTransfer), "LeoBanksStaking: saque falhou");

        emit Withdrawn(msg.sender, pos.amount, reward);
    }

    /**
     * @dev Retorna todas as posições de staking de um endereço.
     */
    function getPositions(address user) external view returns (StakePosition[] memory) {
        return positions[user];
    }

    /**
     * @dev Banco deposita $LEO no pool de recompensas para pagar yields.
     * @param amount Quantidade de $LEO a depositar.
     */
    function fundRewardPool(uint256 amount) external onlyOwner {
        require(leoToken.transferFrom(msg.sender, address(this), amount), "LeoBanksStaking: fundo falhou");
        rewardPool += amount;
        emit RewardPoolFunded(amount);
    }

    /**
     * @dev Banco pode ajustar o APR base manualmente (fora da lógica do oracle).
     * @param newAPR Novo APR em porcentagem (ex: 12 = 12% ao ano).
     */
    function setBaseAPR(uint256 newAPR) external onlyOwner {
        require(newAPR > 0 && newAPR <= 50, "LeoBanksStaking: APR invalido");
        baseAPR = newAPR;
        emit APRUpdated(newAPR);
    }
}
