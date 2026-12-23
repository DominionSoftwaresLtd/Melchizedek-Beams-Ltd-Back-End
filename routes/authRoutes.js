import express from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import User from '../models/User.js';
import OTP from '../models/OTP.js';
import { protect, authorize } from '../middleware/auth.js';
import { sendOtpEmail } from '../utils/email.js';

const router = express.Router();

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE || '30d' });

// Coerce request values to plain strings so objects like {"$ne": ""} can never reach a query
const str = (v) => (typeof v === 'string' ? v.trim() : '');

const userResponse = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  mustChangePassword: user.mustChangePassword,
  avatar: user.avatar,
});

// Shown to the admin under Members
const recordLogin = (user) =>
  User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() }, $inc: { loginCount: 1 } }).catch(() => {});

// Verify a Google OAuth access token: it must be issued to OUR client ID
// (stops tokens minted for other apps being replayed here) and carry a verified email.
const verifyGoogleToken = async (accessToken) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    const err = new Error('Google sign-in is not set up yet. Please use your email and password.');
    err.status = 503;
    throw err;
  }
  const info = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
    { signal: AbortSignal.timeout(8000) }).then((r) => r.json());
  if (info.error || info.aud !== clientId || info.email_verified !== 'true' || !info.email) {
    const err = new Error('Google sign-in could not be verified. Please try again.');
    err.status = 401;
    throw err;
  }
  const profile = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(8000),
  }).then((r) => r.json()).catch(() => ({}));
  return {
    googleId: info.sub,
    email: info.email.toLowerCase(),
    name: profile.name || info.email.split('@')[0],
    avatar: profile.picture,
  };
};

// ── POST /api/auth/login ──────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const email = str(req.body.email);
    const password = str(req.body.password);
    if (!email || !password)
      return res.status(400).json({ success: false, message: 'Please provide email and password' });

    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
    if (!user || !(await user.matchPassword(password)))
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    await recordLogin(user);

    res.json({ success: true, token: signToken(user._id), user: userResponse(user) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/auth/google ─────────────────────────────────────────
// "Continue with Google": signs in an existing account with the same email,
// or creates a new student account. Admins can use it too if their Google
// email matches their admin account.
router.post('/google', async (req, res) => {
  try {
    const accessToken = str(req.body.accessToken);
    if (!accessToken) return res.status(400).json({ success: false, message: 'Missing Google token' });
    const g = await verifyGoogleToken(accessToken);

    let user = await User.findOne({ $or: [{ googleId: g.googleId }, { email: g.email }] });
    if (user) {
      let changed = false;
      if (!user.googleId) { user.googleId = g.googleId; changed = true; }
      if (!user.avatar && g.avatar) { user.avatar = g.avatar; changed = true; }
      if (changed) await user.save();
    } else {
      user = await User.create({ name: g.name, email: g.email, googleId: g.googleId, avatar: g.avatar, role: 'student' });
    }
    await recordLogin(user);
    res.json({ success: true, token: signToken(user._id), user: userResponse(user) });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.status ? err.message : 'Google sign-in failed. Please try again.' });
  }
});

// ── POST /api/auth/register (admin only) ──────────────────────────
router.post('/register', protect, authorize('admin'), async (req, res) => {
  try {
    const name = str(req.body.name);
    const email = str(req.body.email);
    const password = str(req.body.password);
    const role = ['admin', 'student'].includes(req.body.role) ? req.body.role : 'student';
    if (!name || !email || password.length < 8)
      return res.status(400).json({ success: false, message: 'Name, email and a password of at least 8 characters are required' });
    if (await User.findOne({ email: email.toLowerCase() }))
      return res.status(400).json({ success: false, message: 'User already exists' });

    const user = await User.create({ name, email, password, role });
    res.status(201).json({ success: true, token: signToken(user._id), user: userResponse(user) });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ── GET /api/auth/me ──────────────────────────────────────────────
router.get('/me', protect, async (req, res) => {
  const user = await User.findById(req.user._id).populate('progress.programmeId', 'title beamType');
  res.json({ success: true, user });
});

// ── PATCH /api/auth/change-password ──────────────────────────────
router.patch('/change-password', protect, async (req, res) => {
  try {
    const currentPassword = str(req.body.currentPassword);
    const newPassword = str(req.body.newPassword);
    if (newPassword.length < 8)
      return res.status(400).json({ success: false, message: 'New password must be at least 8 characters' });
    const user = await User.findById(req.user._id).select('+password');
    // Google-only accounts have no password yet and may set one directly
    if (user.password && !(await user.matchPassword(currentPassword)))
      return res.status(401).json({ success: false, message: 'Current password is incorrect' });

    user.password = newPassword;
    user.mustChangePassword = false;
    await user.save();
    res.json({ success: true, message: 'Password updated successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/auth/forgot-password ───────────────────────────────
// Generates a 6-digit OTP and emails it
router.post('/forgot-password', async (req, res) => {
  try {
    const email = str(req.body.email).toLowerCase();
    if (!email) return res.status(400).json({ success: false, message: 'Please provide your email' });
    const user = await User.findOne({ email });
    // Always respond success so we don't expose whether email exists
    if (!user) return res.json({ success: true, message: 'If that email exists, an OTP has been sent.' });

    const otp = crypto.randomInt(100000, 1000000).toString();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 min

    // Invalidate old OTPs for this email
    await OTP.deleteMany({ email });
    await OTP.create({ email, otp, expiresAt });

    try {
      await sendOtpEmail({ name: user.name, email: user.email, otp });
    } catch (emailErr) {
      // Don't fail the request if email is not configured — return OTP in dev
      // Only ever reveal the code when explicitly running in development —
      // a server that forgot to set NODE_ENV must not hand out reset codes.
      if (process.env.NODE_ENV === 'development') {
        return res.json({ success: true, message: 'OTP generated (email not configured in dev).', devOtp: otp });
      }
    }

    res.json({ success: true, message: 'If that email exists, an OTP has been sent.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/auth/verify-otp ─────────────────────────────────────
router.post('/verify-otp', async (req, res) => {
  try {
    const email = str(req.body.email).toLowerCase();
    const otp = str(req.body.otp);
    if (!email || !/^\d{6}$/.test(otp))
      return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });
    const record = await OTP.findOne({ email, otp, used: false });
    if (!record || record.expiresAt < new Date())
      return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });

    // Issue a short-lived reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    record.used = true;
    await record.save();

    // Store hashed reset token on user (expires 10 min)
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });
    user.resetToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    user.resetTokenExpiry = new Date(Date.now() + 10 * 60 * 1000);
    await user.save();

    res.json({ success: true, resetToken });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/auth/reset-password ────────────────────────────────
router.post('/reset-password', async (req, res) => {
  try {
    const resetToken = str(req.body.resetToken);
    const newPassword = str(req.body.newPassword);
    if (!resetToken || newPassword.length < 8)
      return res.status(400).json({ success: false, message: 'A valid reset token and a password of at least 8 characters are required' });
    const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');

    const user = await User.findOne({
      resetToken: hashedToken,
      resetTokenExpiry: { $gt: new Date() },
    });
    if (!user)
      return res.status(400).json({ success: false, message: 'Reset link is invalid or has expired' });

    user.password = newPassword;
    user.resetToken = undefined;
    user.resetTokenExpiry = undefined;
    user.mustChangePassword = false;
    await user.save();

    res.json({ success: true, message: 'Password reset successfully. You can now sign in.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
