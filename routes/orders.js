// routes/orders.js — Razorpay only initializes if keys are present
const express  = require('express')
const crypto   = require('crypto')
const db       = require('../db')
const { requireAuth } = require('../middleware/auth')

const router = express.Router()

// ── Razorpay — only load if keys exist in .env ───────────────
let razorpay = null

function getRazorpay() {
  if (razorpay) return razorpay
  const key_id     = process.env.RAZORPAY_KEY_ID
  const key_secret = process.env.RAZORPAY_KEY_SECRET
  if (!key_id || key_id.includes('xxxx') || !key_secret || key_secret.includes('your_')) {
    return null   // Keys not configured yet — skip
  }
  try {
    const Razorpay = require('razorpay')
    razorpay = new Razorpay({ key_id, key_secret })
    console.log('✅ Razorpay initialized')
    return razorpay
  } catch (err) {
    console.warn('⚠️  Razorpay init failed:', err.message)
    return null
  }
}

// Try to initialize on startup (non-fatal if it fails)
try { getRazorpay() } catch(e) { /* ignore */ }

// ── Helper: generate order number ────────────────────────────
function genOrderNumber() {
  const year = new Date().getFullYear()
  const rand = Math.floor(Math.random() * 90000 + 10000)
  return `SH-${year}-${rand}`
}

// ────────────────────────────────────────────────────────────
// POST /api/orders/create-razorpay-order
// ────────────────────────────────────────────────────────────
router.post('/create-razorpay-order', async (req, res) => {
  const rzp = getRazorpay()
  if (!rzp) {
    return res.status(503).json({
      error: 'Payment gateway not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to your .env file.'
    })
  }
  const { amount } = req.body
  if (!amount || amount <= 0) return res.status(400).json({ error: 'Invalid amount.' })
  try {
    const order = await rzp.orders.create({
      amount:   Math.round(amount * 100),
      currency: 'INR',
      receipt:  genOrderNumber(),
    })
    res.json({ id: order.id, amount: order.amount, currency: order.currency })
  } catch (err) {
    console.error('Razorpay create order error:', err)
    res.status(500).json({ error: 'Could not create payment order.' })
  }
})

// ────────────────────────────────────────────────────────────
// POST /api/orders/verify-payment
// ────────────────────────────────────────────────────────────
router.post('/verify-payment', (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: 'Missing payment verification fields.' })
  }
  const secret = process.env.RAZORPAY_KEY_SECRET
  if (!secret || secret.includes('your_')) {
    return res.status(503).json({ error: 'Razorpay not configured.' })
  }
  const body     = razorpay_order_id + '|' + razorpay_payment_id
  const expected = crypto.createHmac('sha256', secret).update(body).digest('hex')
  if (expected !== razorpay_signature) {
    return res.status(400).json({ error: 'Payment verification failed.' })
  }
  res.json({ verified: true, message: 'Payment verified successfully.' })
})

// ────────────────────────────────────────────────────────────
// POST /api/orders/save
// ────────────────────────────────────────────────────────────
router.post('/save', async (req, res) => {
  const { items, shippingAddress, totals, paymentId, userId = null } = req.body
  if (!items?.length) return res.status(400).json({ error: 'No items in order.' })

  const conn = await db.getConnection()
  try {
    await conn.beginTransaction()
    const orderNum = genOrderNumber()
    const [orderResult] = await conn.execute(
      `INSERT INTO orders (user_id, order_number, status, subtotal, shipping, total, payment_method, payment_id, shipping_address)
       VALUES (?, ?, 'confirmed', ?, ?, ?, 'razorpay', ?, ?)`,
      [userId||null, orderNum, totals.subtotal, totals.shipping, totals.grand, paymentId||null, JSON.stringify(shippingAddress)]
    )
    const orderId = orderResult.insertId
    for (const item of items) {
      await conn.execute(
        `INSERT INTO order_items (order_id, product_id, product_name, product_slug, price, quantity, subtotal) VALUES (?,?,?,?,?,?,?)`,
        [orderId, item.id, item.name, item.slug||'', item.price, item.qty, item.price*item.qty]
      )
    }
    await conn.commit()
    res.status(201).json({ message: 'Order saved.', orderNumber: orderNum, orderId })
  } catch (err) {
    await conn.rollback()
    console.error('Save order error:', err)
    res.status(500).json({ error: 'Could not save order.' })
  } finally {
    conn.release()
  }
})

// ────────────────────────────────────────────────────────────
// GET /api/orders/my  (Protected)
// ────────────────────────────────────────────────────────────
router.get('/my', requireAuth, async (req, res) => {
  try {
    const [orders] = await db.execute(
      `SELECT o.*, (SELECT JSON_ARRAYAGG(JSON_OBJECT('name',oi.product_name,'qty',oi.quantity,'price',oi.price)) FROM order_items oi WHERE oi.order_id=o.id) AS items
       FROM orders o WHERE o.user_id=? ORDER BY o.created_at DESC`,
      [req.user.id]
    )
    res.json({ orders })
  } catch (err) {
    console.error('Get orders error:', err)
    res.status(500).json({ error: 'Could not fetch orders.' })
  }
})

module.exports = router
