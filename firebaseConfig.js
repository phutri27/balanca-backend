// firebaseConfig.js
// ─────────────────────────────────────────────────────────────────────────────
// HƯỚNG DẪN CẤU HÌNH FIREBASE:
//
// 1. Truy cập https://console.firebase.google.com
// 2. Tạo project mới (hoặc dùng project có sẵn)
// 3. Vào Project Settings → Service Accounts
// 4. Click "Generate new private key" → tải file JSON
// 5. Copy nội dung vào biến serviceAccount bên dưới
// 6. Vào Firestore Database → Create database (mode: production hoặc test)
// ─────────────────────────────────────────────────────────────────────────────

const admin = require('firebase-admin');
require("dotenv/config")

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = admin.firestore();

module.exports = { db, admin };
