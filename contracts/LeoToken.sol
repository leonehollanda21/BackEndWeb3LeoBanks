// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// Importa o padrão de token ERC20 da biblioteca OpenZeppelin (padrão de ouro da indústria)
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
// Importa o controle de acesso para que apenas o "dono" (o banco) possa executar certas funções
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title LeoToken ($LEO)
 * @dev Este é o "Dinheiro Digital" do projeto LeoBanks.
 *      Imagine que ele funciona como o saldo que você tem no aplicativo do seu banco,
 *      mas aqui ele é registrado publicamente na blockchain Ethereum.
 */
contract LeoToken is ERC20, Ownable {

    // MAX_SUPPLY: É a "lei de emissão" do banco. 
    // Definimos que NUNCA existirão mais de 100 milhões de tokens $LEO. 
    // O número "10 ** 18" serve para adicionar as casas decimais (similar aos centavos).
    uint256 public constant MAX_SUPPLY = 100_000_000 * 10 ** 18;

    // Evento: É como um "comprovante" que fica gravado no histórico da blockchain.
    event TokensMinted(address indexed to, uint256 amount);

    /**
     * @dev O Construtor: Roda apenas uma única vez no momento que o contrato nasce (deploy).
     * @param initialOwner O endereço da carteira que será o "Gerente" (Dono) do banco.
     */
    constructor(address initialOwner)
        ERC20("LeoBanks Token", "$LEO") // Define o nome completo e a sigla do token
        Ownable(initialOwner)           // Define quem manda no contrato
    {
        // Ao iniciar, o banco já "imprime" 10 milhões de tokens para si mesmo para ter reserva.
        _mint(initialOwner, 10_000_000 * 10 ** 18);
    }

    /**
     * @dev mint: Função para criar novos tokens "do nada". 
     *      O modificador 'onlyOwner' garante que nenhum hacker possa imprimir dinheiro;
     *      apenas a carteira do banco tem esse poder.
     */
    function mint(address to, uint256 amount) external onlyOwner {
        // Verifica se a nova impressão não vai ultrapassar o limite de 100 milhões.
        require(totalSupply() + amount <= MAX_SUPPLY, "LeoToken: supply maximo atingido");
        
        _mint(to, amount); // Cria os tokens e envia para o destinatário
        emit TokensMinted(to, amount); // Avisa ao mundo que novos tokens foram criados
    }

    /**
     * @dev Função simples para qualquer um consultar qual o limite máximo do token.
     */
    function maxSupply() external pure returns (uint256) {
        return MAX_SUPPLY;
    }
}
