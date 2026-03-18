// ============================================================
// make-admin.js
// Run this ONCE to make your account an admin:
//   node make-admin.js your@email.com
// ============================================================
require('dotenv').config()
const mysql = require('mysql2/promise')

const email = process.argv[2]
if (!email) {
  console.log('Usage: node make-admin.js your@email.com')
  process.exit(1)
}

async function run() {
  const conn = await mysql.createConnection({
    host:     process.env.DB_HOST || 'localhost',
    port:     process.env.DB_PORT || 3306,
    user:     process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'sugandh_shri',
  })

  const [rows] = await conn.execute('SELECT id, name, role FROM users WHERE email = ?', [email])

  if (rows.length === 0) {
    console.log(`\n❌ No user found with email: ${email}`)
    console.log('   Make sure you have signed up first on the website.\n')
    await conn.end()
    process.exit(1)
  }

  const user = rows[0]
  if (user.role === 'admin') {
    console.log(`\n✅ ${email} is already an admin!\n`)
    await conn.end()
    return
  }

  await conn.execute("UPDATE users SET role = 'admin' WHERE email = ?", [email])
  console.log(`\n✅ Success! ${user.name} (${email}) is now an admin.`)
  console.log('   You can now access the admin panel at /admin\n')
  await conn.end()
}

run().catch(err => {
  console.error('\n❌ Error:', err.message)
  process.exit(1)
})
