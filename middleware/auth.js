import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'leobanks-super-secret-key-minimum-256-bits-change-in-production-1234567890';

/**
 * Middleware de autenticação JWT para o Web3 Service.
 *
 * Extrai o Bearer token do header Authorization, valida a assinatura
 * e injeta o payload do token em req.user.
 *
 * Rotas públicas (sem este middleware): GET /health
 * Rotas protegidas: todas as /web3/** rotas
 */
export function authenticate(req, res, next) {
    const authHeader = req.headers['authorization'];

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            error: 'Token de autenticação não fornecido.',
            hint: 'Inclua o header: Authorization: Bearer {seu_token}'
        });
    }

    const token = authHeader.substring(7);

    try {
        const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
        req.user = payload; // { sub, email, name, roles, iat, exp }
        next();
    } catch (err) {
        if (err.name === 'TokenExpiredError') {
            return res.status(401).json({ error: 'Token expirado. Faça login novamente.' });
        }
        return res.status(401).json({ error: 'Token inválido.', detail: err.message });
    }
}
