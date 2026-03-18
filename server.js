// ============================================================
// server.js — Sugandh Shri Backend API (complete)
// ============================================================
require('dotenv').config()

const express   = require('express')
const cors      = require('cors')
const helmet    = require('helmet')
const rateLimit = require('express-rate-limit')

const authRoutes   = require('./routes/auth')
const orderRoutes  = require('./routes/orders')
const adminRoutes  = require('./routes/admin')

const app  = express()
const PORT = process.env.PORT || 5000

app.use(helmet())

app.use(cors({
  origin:      process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
  methods:     ['GET','POST','PUT','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization'],
}))

app.use(express.json({ limit: '10kb' }))
app.use(express.urlencoded({ extended: true, limit: '10kb' }))

// Rate limiting
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 20,
  message: { error: 'Too many attempts. Please wait 15 minutes.' },
})
const generalLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 300 })

app.use('/api/auth',   authLimiter)
app.use('/api',        generalLimiter)

// ── Routes ───────────────────────────────────────────────────
app.use('/api/auth',   authRoutes)
app.use('/api/orders', orderRoutes)
app.use('/api/admin',  adminRoutes)

// ── Health check ─────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', service: 'Sugandh Shri API', time: new Date().toISOString() })
})

app.use('*', (req, res) => {
  res.status(404).json({ error: `Route ${req.originalUrl} not found.` })
})

app.use((err, req, res, next) => {
  console.error('Error:', err)
  res.status(500).json({ error: 'Unexpected server error.' })
})

app.listen(PORT, () => {
  console.log(`\n🚀 Sugandh Shri API  →  http://localhost:${PORT}`)
  console.log(`   Health:           →  http://localhost:${PORT}/api/health\n`)
})

module.exports = app
