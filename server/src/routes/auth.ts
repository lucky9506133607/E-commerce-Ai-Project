import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import nodemailer from 'nodemailer';
import db from '../db';
import { JWT_SECRET } from '../middleware/auth';

const router = Router();

function createTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

router.post('/register', (req: Request, res: Response): void => {
  try {
    const { first_name, last_name, email, password } = req.body;
    if (!first_name || !last_name || !email || !password) {
      res.status(400).json({ error: 'All fields are required' });
      return;
    }

    if (db.findUserByEmail(email)) {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }

    const id = uuidv4();
    const hashedPassword = bcrypt.hashSync(password, 10);
    db.createUser({ id, first_name, last_name, email, password: hashedPassword });

    const token = jwt.sign({ userId: id }, JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({ token, user: { id, first_name, last_name, email } });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/login', (req: Request, res: Response): void => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    const user = db.findUserByEmail(email);
    if (!user || !bcrypt.compareSync(password, user.password)) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, first_name: user.first_name, last_name: user.last_name, email: user.email } });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Request password reset — sends email with token link
router.post('/reset-password', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email } = req.body;
    if (!email) {
      res.status(400).json({ error: 'Email is required' });
      return;
    }

    const user = db.findUserByEmail(email);
    // Always respond with success to avoid email enumeration
    res.json({ message: 'If an account with that email exists, a reset link has been sent.' });

    if (!user) return;

    const token = uuidv4();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hour
    db.createResetToken({ token, user_id: user.id, expires_at: expiresAt });

    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const resetLink = `${clientUrl}/reset-password/${token}`;

    const transporter = createTransporter();
    await transporter.sendMail({
      from: `"Exploratory QA" <${process.env.SMTP_USER}>`,
      to: email,
      subject: 'Reset your password',
      html: `
        <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
          <h2 style="margin-bottom:8px;">Reset your password</h2>
          <p style="color:#374151;margin-bottom:24px;">Click the button below to set a new password. This link expires in 1 hour.</p>
          <a href="${resetLink}" style="display:inline-block;padding:12px 28px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none;font-weight:600;">Reset Password</a>
          <p style="color:#6b7280;font-size:13px;margin-top:24px;">If you did not request this, you can safely ignore this email.</p>
        </div>
      `,
    });
  } catch (error) {
    console.error('Reset password error:', error);
  }
});

// Verify reset token (GET) — called by the confirm page on load
router.get('/reset-password/:token', (req: Request, res: Response): void => {
  const { token } = req.params;
  const record = db.findResetToken(token);
  if (!record || new Date(record.expires_at) < new Date()) {
    res.status(400).json({ error: 'Invalid or expired reset link.' });
    return;
  }
  res.json({ valid: true });
});

// Confirm new password (POST)
router.post('/reset-password/:token', (req: Request, res: Response): void => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    if (!password || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const record = db.findResetToken(token);
    if (!record || new Date(record.expires_at) < new Date()) {
      res.status(400).json({ error: 'Invalid or expired reset link.' });
      return;
    }

    const hashedPassword = bcrypt.hashSync(password, 10);
    db.updateUserPassword(record.user_id, hashedPassword);
    db.deleteResetToken(token);

    res.json({ message: 'Password updated successfully.' });
  } catch (error) {
    console.error('Reset confirm error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
