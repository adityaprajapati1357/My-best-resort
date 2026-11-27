import jwt from 'jsonwebtoken';
import { pool } from '../config/db.js';

const JWT_ISSUER = 'mybestresort-api';

export async function requireAdmin(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ success: false, message: 'Admin authentication required.' });
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET, { issuer: JWT_ISSUER, algorithms: ['HS256'] });
    const result = await pool.query(
      `SELECT id, full_name, email, role, is_active
       FROM admin_users WHERE id = $1 AND is_active = TRUE LIMIT 1`,
      [payload.sub],
    );

    if (result.rowCount === 0) {
      return res.status(401).json({ success: false, message: 'Admin account is inactive or no longer exists.' });
    }

    req.admin = result.rows[0];
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Invalid or expired admin token.' });
    }
    return next(error);
  }
}

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.admin || !allowedRoles.includes(req.admin.role)) {
      return res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
    }
    return next();
  };
}

export { JWT_ISSUER };
