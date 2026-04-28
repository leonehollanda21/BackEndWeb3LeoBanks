/**
 * Middleware de autorização por Role para o Web3 Service.
 *
 * Deve ser usado APÓS o middleware authenticate().
 *
 * Uso:
 *   app.post('/web3/stake', authenticate, requireRole('ROLE_VIP', 'ROLE_ADMIN'), handler)
 *
 * Roles disponíveis (definidas pelo Auth Service):
 *   ROLE_USER    → Operações básicas
 *   ROLE_VIP     → Stake, DAO voting, criação de proposals
 *   ROLE_ADMIN   → Mint VIP Pass, operações administrativas
 */
export function requireRole(...allowedRoles) {
    return (req, res, next) => {
        const userRoles = req?.user?.roles || [];

        const hasAccess = allowedRoles.some(role => userRoles.includes(role));

        if (!hasAccess) {
            return res.status(403).json({
                error: 'Acesso negado.',
                detail: `Role necessária: ${allowedRoles.join(' ou ')}`,
                yourRoles: userRoles
            });
        }

        next();
    };
}
