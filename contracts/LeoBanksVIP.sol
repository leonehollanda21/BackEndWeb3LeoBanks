// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title LeoBanksVIP
 * @dev Cartão VIP NFT (ERC-721) do ecossistema LeoBanks.
 *      Cada cliente Premium recebe um NFT único registrado na blockchain.
 *      Portadores do VIP Pass têm direito a benefícios e podem votar na DAO.
 */
contract LeoBanksVIP is ERC721, Ownable {

    // Contador de IDs dos NFTs
    uint256 private _nextTokenId;

    // Limite de cartões VIP emitíveis: 10.000
    uint256 public constant MAX_SUPPLY = 10_000;

    // Mapeamento de carteira => possui VIP Pass (para checagem rápida)
    mapping(address => bool) public hasVIPPass;

    // Evento emitido quando um novo VIP Pass é mintado
    event VIPPassMinted(address indexed to, uint256 tokenId);

    /**
     * @dev Inicializa o contrato NFT VIP.
     * @param initialOwner Endereço do banco (owner/emissor dos passes).
     */
    constructor(address initialOwner)
        ERC721("LeoBanks VIP Pass", "LEOSVIP")
        Ownable(initialOwner)
    {}

    /**
     * @dev Minta um novo VIP Pass para um cliente. Apenas o banco (Owner) pode chamar.
     *      Cada carteira só pode ter 1 VIP Pass ativo.
     * @param to Endereço do cliente Premium que receberá o NFT.
     */
    function mintVIPPass(address to) external onlyOwner returns (uint256) {
        require(_nextTokenId < MAX_SUPPLY, "LeoBanksVIP: limite de VIP Pass atingido");
        require(!hasVIPPass[to], "LeoBanksVIP: cliente ja possui um VIP Pass");

        uint256 tokenId = _nextTokenId++;
        hasVIPPass[to] = true;

        _safeMint(to, tokenId);

        emit VIPPassMinted(to, tokenId);
        return tokenId;
    }

    /**
     * @dev Retorna o total de VIP Passes já emitidos.
     */
    function totalMinted() external view returns (uint256) {
        return _nextTokenId;
    }

    /**
     * @dev Verifica se um endereço é cliente VIP.
     * @param account Endereço a verificar.
     */
    function isVIP(address account) external view returns (bool) {
        return hasVIPPass[account];
    }
}
