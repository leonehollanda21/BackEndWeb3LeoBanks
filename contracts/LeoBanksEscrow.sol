// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title LeoBanksEscrow
 * @dev Contrato de Conta Garantia (Escrow) para uso B2B/P2P do Banco LeoBanks.
 */
contract LeoBanksEscrow {
    
    // O LeoBanks atua como àrbitro
    address public arbiter;

    struct EscrowAgreement {
        address depositor;
        address payable beneficiary;
        uint256 amount;
        bool isFunded;
        bool isReleased;
    }

    mapping(uint256 => EscrowAgreement) public agreements;
    uint256 public nextAgreementId;

    event EscrowInitiated(uint256 agreementId, address depositor, address beneficiary, uint256 amount);
    event EscrowReleased(uint256 agreementId, address beneficiary, uint256 amount);

    constructor() {
        arbiter = msg.sender; // O endereço deployer (carteira do Microsserviço) será o árbitro
    }

    modifier onlyArbiter() {
        require(msg.sender == arbiter, "Apenas o LeoBanks pode autorizar a transacao");
        _;
    }

    /**
     * @dev Inicia a criacao de um acordo Escrow. 
     *      Na pratica, isso receberia ETH ou ERC-20 real, mas para simular 
     *      o "bloqueio fiduciário" do LeoBanks, podemos apenas aceitar pagamentos ETH.
     */
    function initiateEscrow(address payable _beneficiary) external payable returns (uint256) {
        require(msg.value > 0, "O valor de garantia deve ser maior que 0");

        uint256 agreementId = nextAgreementId++;
        
        agreements[agreementId] = EscrowAgreement({
            depositor: msg.sender,
            beneficiary: _beneficiary,
            amount: msg.value,
            isFunded: true,
            isReleased: false
        });

        emit EscrowInitiated(agreementId, msg.sender, _beneficiary, msg.value);
        return agreementId;
    }

    /**
     * @dev O LeoBanks (Oraculo/Arbitro) autoriza a liberacao dos fundos ao fornecedor
     * apos a confirmacao de prestacao de servicos (Regra de Negocio Off-chain).
     */
    function releaseFunds(uint256 _agreementId) external onlyArbiter {
        EscrowAgreement storage agreement = agreements[_agreementId];
        
        require(agreement.isFunded, "Acordo nao financiado");
        require(!agreement.isReleased, "Os fundos ja foram liberados");

        agreement.isReleased = true;
        
        // Transferindo o Ether (Garantia) para o Fornecedor (Beneficiario)
        (bool success, ) = agreement.beneficiary.call{value: agreement.amount}("");
        require(success, "Falha na transferencia para o beneficiario");

        emit EscrowReleased(_agreementId, agreement.beneficiary, agreement.amount);
    }

    /**
     * @dev Permite consultar os dados do contrato de garantia.
     */
    function getAgreementDetails(uint256 _agreementId) external view returns (
        address depositor, 
        address beneficiary, 
        uint256 amount, 
        bool isFunded, 
        bool isReleased
    ) {
        EscrowAgreement storage agreement = agreements[_agreementId];
        return (
            agreement.depositor,
            agreement.beneficiary,
            agreement.amount,
            agreement.isFunded,
            agreement.isReleased
        );
    }
}
