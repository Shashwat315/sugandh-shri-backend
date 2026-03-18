// ============================================================
// routes/auth.js — All authentication API endpoints
//
//  POST /api/auth/signup    — create new account
//  POST /api/auth/login     — sign in, get JWT token
//  GET  /api/auth/me        — get current user (protected)
//  POST /api/auth/logout    — client-side only (clear token)
//  PUT  /api/auth/profile   — update name/phone (protected)
//  POST /api/auth/change-password — (protected)
// ============================================================
const express   = require('express')
const bcrypt    = require('bcryptjs')
const jwt       = require('jsonwebtoken')
const { body, validationResult } = require('express-validator')
const db        = require('../db')
const { requireAuth } = require('../middleware/auth')

const router = express.Router()

// ── Helper: generate JWT ─────────────────────────────────────
function generateToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  )
}

// ── Helper: safe user object (no password hash) ──────────────
function safeUser(user) {
  const { password_hash, reset_token, reset_expires, ...safe } = user
  return safe
}

// ────────────────────────────────────────────────────────────
// POST /api/auth/signup
// Body: { name, email, phone?, password }
// ────────────────────────────────────────────────────────────
router.post('/signup', [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  body('phone').optional().trim(),
], async (req, res) => {

  // Validate input
  const errors = validationResult(req)
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: errors.array()[0].msg })
  }

  const { name, email, phone = '', password } = req.body

  try {
    // 1. Check if email already registered
    const [existing] = await db.execute(
      'SELECT id FROM users WHERE email = ?', [email]
    )
    if (existing.length > 0) {
      return res.status(409).json({ error: 'This email is already registered. Please log in.' })
    }

    // 2. Hash the password (10 salt rounds is secure and fast)
    const password_hash = await bcrypt.hash(password, 10)

    // 3. Generate avatar initials
    const avatar = name.trim().split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)

    // 4. Insert into database
    const [result] = await db.execute(
      `INSERT INTO users (name, email, phone, password_hash, avatar)
       VALUES (?, ?, ?, ?, ?)`,
      [name.trim(), email, phone, password_hash, avatar]
    )

    // 5. Fetch the new user
    const [rows] = await db.execute('SELECT * FROM users WHERE id = ?', [result.insertId])
    const user   = rows[0]

    // 6. Generate JWT token
    const token = generateToken(user)

    res.status(201).json({
      message: 'Account created successfully',
      token,
      user: safeUser(user),
    })

  } catch (err) {
    console.error('Signup error:', err)
    res.status(500).json({ error: 'Server error. Please try again.' })
  }
})

// ────────────────────────────────────────────────────────────
// POST /api/auth/login
// Body: { email, password }
// ────────────────────────────────────────────────────────────
router.post('/login', [
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').notEmpty().withMessage('Password is required'),
], async (req, res) => {

  const errors = validationResult(req)
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: errors.array()[0].msg })
  }

  const { email, password } = req.body

  try {
    // 1. Find user by email
    const [rows] = await db.execute('SELECT * FROM users WHERE email = ?', [email])
    if (rows.length === 0) {
      // Use same message for both wrong email and wrong password (security)
      return res.status(401).json({ error: 'Incorrect email or password. Please try again.' })
    }

    const user = rows[0]

    // 2. Compare password with hash
    const isMatch = await bcrypt.compare(password, user.password_hash)
    if (!isMatch) {
      return res.status(401).json({ error: 'Incorrect email or password. Please try again.' })
    }

    // 3. Generate token
    const token = generateToken(user)

    res.json({
      message: 'Logged in successfully',
      token,
      user: safeUser(user),
    })

  } catch (err) {
    console.error('Login error:', err)
    res.status(500).json({ error: 'Server error. Please try again.' })
  }
})

// ────────────────────────────────────────────────────────────
// GET /api/auth/me  (Protected — needs Bearer token)
// Returns current logged-in user's profile
// ────────────────────────────────────────────────────────────
router.get('/me', requireAuth, async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT * FROM users WHERE id = ?', [req.user.id])
    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' })
    }
    res.json({ user: safeUser(rows[0]) })
  } catch (err) {
    console.error('Get user error:', err)
    res.status(500).json({ error: 'Server error.' })
  }
})

// ────────────────────────────────────────────────────────────
// PUT /api/auth/profile  (Protected)
// Body: { name?, phone? }
// ────────────────────────────────────────────────────────────
router.put('/profile', requireAuth, [
  body('name').optional().trim().notEmpty().withMessage('Name cannot be empty'),
  body('phone').optional().trim(),
], async (req, res) => {
  const errors = validationResult(req)
  if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg })

  const { name, phone } = req.body
  try {
    const avatar = name ? name.trim().split(' ').map(w => w[0]).join('').toUpperCase().slice(0,2) : undefined

    await db.execute(
      `UPDATE users SET
         name  = COALESCE(?, name),
         phone = COALESCE(?, phone),
         avatar = COALESCE(?, avatar)
       WHERE id = ?`,
      [name || null, phone || null, avatar || null, req.user.id]
    )
    const [rows] = await db.execute('SELECT * FROM users WHERE id = ?', [req.user.id])
    res.json({ message: 'Profile updated', user: safeUser(rows[0]) })
  } catch (err) {
    console.error('Update profile error:', err)
    res.status(500).json({ error: 'Server error.' })
  }
})

// ────────────────────────────────────────────────────────────
// POST /api/auth/change-password  (Protected)
// Body: { currentPassword, newPassword }
// ────────────────────────────────────────────────────────────
router.post('/change-password', requireAuth, [
  body('currentPassword').notEmpty().withMessage('Current password required'),
  body('newPassword').isLength({ min: 8 }).withMessage('New password must be at least 8 characters'),
], async (req, res) => {
  const errors = validationResult(req)
  if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg })

  const { currentPassword, newPassword } = req.body
  try {
    const [rows] = await db.execute('SELECT * FROM users WHERE id = ?', [req.user.id])
    const user = rows[0]

    const isMatch = await bcrypt.compare(currentPassword, user.password_hash)
    if (!isMatch) return res.status(401).json({ error: 'Current password is incorrect.' })

    const newHash = await bcrypt.hash(newPassword, 10)
    await db.execute('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, req.user.id])

    res.json({ message: 'Password changed successfully.' })
  } catch (err) {
    console.error('Change password error:', err)
    res.status(500).json({ error: 'Server error.' })
  }
})

module.exports = router
