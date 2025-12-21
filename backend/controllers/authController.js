const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const User = require('../models/User');

// Generate JWT token
const generateToken = (user) => {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );
};

// Register new user
exports.register = async (req, res) => {
  try {
    // Validate input
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password } = req.body;

    // Check if user already exists
    // Check if user already exists
    const existingUser = await User.findOne({ email }).lean();
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    // Hash password and create user
    const passwordHash = await bcrypt.hash(password, 10);
    const created = await User.create({ email, password_hash: passwordHash, role: 'user' });

    const user = {
      id: created._id,
      email: created.email,
      role: created.role
    };

    // Generate token
    const token = generateToken(user);

    res.status(201).json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
};

// Login user
exports.login = async (req, res) => {
  try {
    // Validate input
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password } = req.body;

    // Find user
    const user = await User.findOne({ email }).lean();
    if (!user) return res.status(401).json({ error: 'Invalid email or password' });

    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Generate token
    const token = generateToken(user);

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
};

// Google OAuth (placeholder - requires Google OAuth setup)
exports.googleAuth = async (req, res) => {
  try {
    const { google_token } = req.body;

    // TODO: Verify Google token with Google API
    // For now, return error
    res.status(501).json({ 
      error: 'Google OAuth not yet implemented',
      message: 'Please use email/password authentication'
    });
  } catch (error) {
    console.error('Google auth error:', error);
    res.status(500).json({ error: 'Google authentication failed' });
  }
};

// Get current user
exports.getCurrentUser = async (req, res) => {
  try {
    const user = await User.findById(req.user.id, 'email role created_at').lean();
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user });
  } catch (error) {
    console.error('Get current user error:', error);
    res.status(500).json({ error: 'Failed to get user information' });
  }
};

// Request password reset (placeholder)
exports.requestPasswordReset = async (req, res) => {
  try {
    const { email } = req.body;

    // Check if user exists
    const [users] = await promisePool.query(
      'SELECT id FROM users WHERE email = ?',
      [email]
    );

    // Always return success (don't reveal if email exists)
    res.json({
      success: true,
      message: 'If the email exists, a password reset link has been sent'
    });

    // TODO: Implement email sending with reset token
  } catch (error) {
    console.error('Password reset request error:', error);
    res.status(500).json({ error: 'Password reset request failed' });
  }
};

// Confirm password reset (placeholder)
exports.confirmPasswordReset = async (req, res) => {
  try {
    const { token, newPassword } = req.body;

    // TODO: Verify reset token and update password
    res.status(501).json({ 
      error: 'Password reset not yet implemented'
    });
  } catch (error) {
    console.error('Password reset confirm error:', error);
    res.status(500).json({ error: 'Password reset failed' });
  }
};