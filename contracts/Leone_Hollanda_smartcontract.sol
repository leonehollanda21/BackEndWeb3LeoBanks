// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

/* =========================================================================
 * CONCEITOS FUNDAMENTAIS 
 * =========================================================================
 *
 * 1. O que é Gas?
 * Gas é a unidade de medida do esforço computacional necessário para executar 
 * operações na rede Ethereum. Cada ação em um Smart Contract (como gravar um dado
 * ou fazer uma transferência) custa uma quantidade específica de Gas. Isso evita 
 * loops infinitos que travariam a rede e serve para remunerar os validadores 
 * que processam as transações.
 *
 * 2. Como funciona a EVM (Ethereum Virtual Machine)?
 * A EVM é o ambiente de execução descentralizado onde os Smart Contracts operam. 
 * Ela funciona como um "computador mundial" de estado global. O código escrito 
 * em Solidity é compilado para "bytecode", que a EVM consegue ler e executar. 
 * Todos os nós da rede executam a EVM para garantir que as transações sigam as 
 * mesmas regras e o estado da blockchain seja atualizado de forma unânime.
 *
 * 3. Diferença para contratos tradicionais:
 * Enquanto contratos tradicionais dependem de intermediários humanos e legais 
 * (advogados, cartórios, justiça) para garantir a confiança e o cumprimento das 
 * cláusulas, os Smart Contracts são autoexecutáveis. Uma vez feitos o deploy na 
 * blockchain, suas regras tornam-se imutáveis e a execução é garantida 
 * automaticamente pelo código, sem possibilidade de censura ou fraude.
 */

contract RegistroDeUsuariosComRecompensa {

    // --- ESTRUTURAS DE DADOS ---

    // Struct para representar o usuário
    struct Usuario {
        string nome;
        bool isRegistrado;
    }

    // Mapping para armazenar os usuários (Carteira => Usuario)
    mapping(address => Usuario) public usuarios;

    // Simulação de Token (ERC-20 Conceitual)
    // Mapping para controle de saldo (Carteira => Saldo de Tokens)
    mapping(address => uint256) public saldos;

    // --- EVENTOS ---

    // Evento emitido quando um usuário é registrado com sucesso
    event UsuarioRegistrado(address indexed carteira, string nome);

    // Evento emitido quando uma recompensa é enviada
    event RecompensaEnviada(address indexed carteira, uint256 valor);

    // --- FUNÇÕES ---

    /**
     * @dev Registra um novo usuário no contrato.
     * @param _nome O nome do usuário a ser registrado.
     */
    function registrarUsuario(string memory _nome) public {
        // Segurança: Valida se o nome não está vazio
        require(bytes(_nome).length > 0, "O nome nao pode ser vazio");
        
        // Segurança: Evita registros duplicados verificando o mapping
        require(!usuarios[msg.sender].isRegistrado, "Usuario ja esta registrado");

        // Cria e armazena o usuário
        usuarios[msg.sender] = Usuario({
            nome: _nome,
            isRegistrado: true
        });

        // Emite o evento na rede
        emit UsuarioRegistrado(msg.sender, _nome);
    }

    /**
     * @dev Consulta as informações de um usuário registrado.
     * @param _carteira O endereço da carteira a ser consultada.
     * @return O nome do usuário e seu status de registro.
     */
    function consultarUsuario(address _carteira) public view returns (string memory, bool) {
        Usuario memory user = usuarios[_carteira];
        return (user.nome, user.isRegistrado);
    }

    /**
     * @dev Simula o envio de tokens de recompensa para um usuário registrado.
     * @param _carteira O endereço da carteira que receberá a recompensa.
     */
    function recompensarUsuario(address _carteira) public {
        // Segurança: Valida se o endereço informado pertence a um usuário registrado
        require(usuarios[_carteira].isRegistrado, "Usuario nao registrado. Impossivel recompensar.");

        // Define o valor fixo da recompensa simulada (ex: 50 tokens)
        uint256 valorRecompensa = 50;

        // Atualiza o mapping de saldos (Simulação de Token)
        saldos[_carteira] += valorRecompensa;

        // Emite o evento de recompensa enviada
        emit RecompensaEnviada(_carteira, valorRecompensa);
    }
}

/* =========================================================================
 * CASO DE USO REAL
 * =========================================================================
 * Este contrato poderia ser implementado em uma plataforma educacional Web3 
 * gamificada. Alunos conectariam suas carteiras (MetaMask, por exemplo) para se 
 * registrarem na plataforma através da função 'registrarUsuario'. Ao concluírem 
 * módulos de um curso (como tarefas da própria Residência em TIC), um sistema 
 * backend chamaria a função 'recompensarUsuario' para distribuir um utility 
 * token nativo. Posteriormente, os alunos poderiam usar o saldo desses tokens 
 * para desbloquear certificados premium, obter descontos em mentorias exclusivas 
 * ou acessar fóruns VIPs da comunidade.
 */