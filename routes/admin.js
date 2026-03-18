// ============================================================
// routes/admin.js — Admin panel API endpoints
// All routes protected — only admin role can access
// ============================================================
const express = require('express')
const db      = require('../db')
const { requireAuth, requireAdmin } = require('../middleware/auth')

const router = express.Router()

// ── GET /api/admin/stats — dashboard summary numbers ─────────
router.get('/stats', requireAdmin, async (req, res) => {
  try {
    const [[orders]]   = await db.execute('SELECT COUNT(*) as total, SUM(total) as revenue FROM orders')
    const [[users]]    = await db.execute('SELECT COUNT(*) as total FROM users')
    const [[pending]]  = await db.execute("SELECT COUNT(*) as total FROM orders WHERE status='pending'")
    const [[today]]    = await db.execute("SELECT COUNT(*) as total, SUM(total) as revenue FROM orders WHERE DATE(created_at)=CURDATE()")
    res.json({
      totalOrders:   orders.total   || 0,
      totalRevenue:  orders.revenue || 0,
      totalUsers:    users.total    || 0,
      pendingOrders: pending.total  || 0,
      todayOrders:   today.total    || 0,
      todayRevenue:  today.revenue  || 0,
    })
  } catch (err) {
    console.error('Stats error:', err)
    res.status(500).json({ error: 'Could not fetch stats.' })
  }
})

// ── GET /api/admin/orders — all orders with items ────────────
router.get('/orders', requireAdmin, async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query
    const offset = (page - 1) * limit
    let where = ''
    let params = []
    if (status && status !== 'all') { where = 'WHERE o.status = ?'; params.push(status) }

    const [orders] = await db.execute(
      `SELECT o.*, u.name as customer_name, u.email as customer_email,
         (SELECT JSON_ARRAYAGG(JSON_OBJECT(
           'name', oi.product_name, 'qty', oi.quantity,
           'price', oi.price, 'subtotal', oi.subtotal
         )) FROM order_items oi WHERE oi.order_id = o.id) AS items
       FROM orders o
       LEFT JOIN users u ON o.user_id = u.id
       ${where}
       ORDER BY o.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), parseInt(offset)]
    )

    const [[{ total }]] = await db.execute(
      `SELECT COUNT(*) as total FROM orders o ${where}`, params
    )

    res.json({ orders, total, page: parseInt(page), pages: Math.ceil(total / limit) })
  } catch (err) {
    console.error('Get orders error:', err)
    res.status(500).json({ error: 'Could not fetch orders.' })
  }
})

// ── PUT /api/admin/orders/:id/status — update order status ──
router.put('/orders/:id/status', requireAdmin, async (req, res) => {
  const { status } = req.body
  const validStatuses = ['pending','confirmed','packed','dispatched','delivered','cancelled']
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: 'Invalid status.' })
  }
  try {
    await db.execute('UPDATE orders SET status=? WHERE id=?', [status, req.params.id])
    res.json({ message: 'Order status updated.' })
  } catch (err) {
    res.status(500).json({ error: 'Could not update status.' })
  }
})

// ── GET /api/admin/users — all registered users ──────────────
router.get('/users', requireAdmin, async (req, res) => {
  try {
    const [users] = await db.execute(
      `SELECT id, name, email, phone, role, created_at,
         (SELECT COUNT(*) FROM orders WHERE user_id=users.id) as order_count,
         (SELECT SUM(total) FROM orders WHERE user_id=users.id) as total_spent
       FROM users ORDER BY created_at DESC`
    )
    res.json({ users })
  } catch (err) {
    res.status(500).json({ error: 'Could not fetch users.' })
  }
})

// ── POST /api/admin/make-admin — promote user to admin ───────
router.post('/make-admin', requireAdmin, async (req, res) => {
  const { email } = req.body
  try {
    const [rows] = await db.execute('SELECT id FROM users WHERE email=?', [email])
    if (!rows.length) return res.status(404).json({ error: 'User not found.' })
    await db.execute("UPDATE users SET role='admin' WHERE email=?", [email])
    res.json({ message: `${email} is now an admin.` })
  } catch (err) {
    res.status(500).json({ error: 'Could not update role.' })
  }
})

module.exports = router
