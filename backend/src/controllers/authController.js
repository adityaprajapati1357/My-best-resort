import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../config/db.js';
import { JWT_ISSUER } from '../middleware/requireAdmin.js';

export async function loginAdmin(req, res, next) {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password || email.length > 255 || password.length > 200) {
      return res.status(400).json({ success: false, message: 'Valid email and password are required.' });
    }

    const result = await pool.query(
      `SELECT id, full_name, email, password_hash, role, is_active
       FROM admin_users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [email],
    );
    const admin = result.rows[0];
    if (!admin || !admin.is_active || !(await bcrypt.compare(password, admin.password_hash))) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    await pool.query('UPDATE admin_users SET last_login_at = NOW() WHERE id = $1', [admin.id]);
    const token = jwt.sign(
      { role: admin.role },
      process.env.JWT_SECRET,
      { subject: admin.id, issuer: JWT_ISSUER, expiresIn: process.env.JWT_EXPIRES_IN || '8h' },
    );

    return res.status(200).json({
      success: true,
      message: 'Admin login successful.',
      token,
      expiresIn: process.env.JWT_EXPIRES_IN || '8h',
      admin: { id: admin.id, fullName: admin.full_name, email: admin.email, role: admin.role },
    });
  } catch (error) {
    return next(error);
  }
}

export function getCurrentAdmin(req, res) {
  return res.status(200).json({
    success: true,
    admin: {
      id: req.admin.id,
      fullName: req.admin.full_name,
      email: req.admin.email,
      role: req.admin.role,
    },
  });
}
