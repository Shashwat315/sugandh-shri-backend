// ============================================================
// db.js — MySQL connection pool
// Uses mysql2 with promises for async/await support.
// The pool automatically manages multiple connections.
// ============================================================
const mysql = require('mysql2/promise')
require('dotenv').config()

const pool = mysql.createPool({
  host:              process.env.DB_HOST     || 'localhost',
  port:              process.env.DB_PORT     || 3306,
  user:              process.env.DB_USER     || 'root',
  password:          process.env.DB_PASSWORD || '',
  database:          process.env.DB_NAME     || 'sugandh_shri',
  waitForConnections: true,
  connectionLimit:   10,       // max 10 simultaneous connections
  queueLimit:        0,
  timezone:          '+05:30', // IST
  charset:           'utf8mb4',
})

// Test the connection on startup
pool.getConnection()
  .then(conn => {
    console.log('✅ MySQL connected successfully')
    conn.release()
  })
  .catch(err => {
    console.error('❌ MySQL connection failed:', err.message)
    console.error('   Check your .env DB_HOST, DB_USER, DB_PASSWORD, DB_NAME values.')
  })

module.exports = pool
