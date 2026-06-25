// routes/tournaments.js
// ─────────────────────────────────────────────────────────────────────────────
// POST   /api/tournaments              → tạo giải đấu mới
// GET    /api/tournaments              → lấy danh sách tất cả giải
// GET    /api/tournaments/:id          → lấy chi tiết 1 giải
// PATCH  /api/tournaments/:id          → cập nhật meta giải (vòng hiện tại, trạng thái)
// DELETE /api/tournaments/:id          → xóa giải
// POST   /api/tournaments/:id/finish   → kết thúc giải (lưu winner)
// ─────────────────────────────────────────────────────────────────────────────

const express = require('express');
const router  = express.Router();
const { db }  = require('../firebaseConfig');

const COL = 'tournaments';

// POST /api/tournaments — Tạo giải đấu mới
router.post('/', async (req, res) => {
  try {
    const { name, mode, numCourts, totalRounds, players } = req.body;

    if (!players || players.length < 4) {
      return res.status(400).json({ error: 'Cần ít nhất 4 người chơi' });
    }
    if (!totalRounds || totalRounds < 1) {
      return res.status(400).json({ error: 'Số vòng không hợp lệ' });
    }

    const now = Date.now();
    const docRef = db.collection(COL).doc();

    const data = {
      id:           docRef.id,
      name:         name || `Tournament ${new Date(now).toLocaleDateString('vi-VN')}`,
      mode:         mode || '3court',        // '3court' | '2court' | '1court' | 'custom'
      numCourts:    numCourts || 3,
      totalRounds:  totalRounds,
      currentRound: 0,
      status:       'active',               // 'active' | 'finished'
      players:      players,
      winner:       null,
      createdAt:    now,
      updatedAt:    now,
    };

    await docRef.set(data);
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/tournaments — Danh sách tất cả giải
router.get('/', async (_req, res) => {
  try {
    const snap = await db.collection(COL).orderBy('createdAt', 'desc').get();
    const list = snap.docs.map(d => d.data());
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/tournaments/:id — Chi tiết 1 giải
router.get('/:id', async (req, res) => {
  try {
    const doc = await db.collection(COL).doc(req.params.id).get();
    if (!doc.exists) return res.status(404).json({ error: 'Không tìm thấy giải đấu' });
    res.json(doc.data());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/tournaments/:id — Cập nhật giải (vòng hiện tại, trạng thái…)
router.patch('/:id', async (req, res) => {
  try {
    const allowed = ['currentRound', 'status', 'name', 'totalRounds'];
    const updates = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });
    updates.updatedAt = Date.now();

    await db.collection(COL).doc(req.params.id).update(updates);
    const doc = await db.collection(COL).doc(req.params.id).get();
    res.json(doc.data());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/tournaments/:id/finish — Kết thúc giải, lưu winner
router.post('/:id/finish', async (req, res) => {
  try {
    const { winner } = req.body; // { name, pts, wins, losses }
    await db.collection(COL).doc(req.params.id).update({
      status:    'finished',
      winner:    winner || null,
      updatedAt: Date.now(),
    });
    const doc = await db.collection(COL).doc(req.params.id).get();
    res.json(doc.data());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/tournaments/:id — Xóa giải (và các sub-collection liên quan)
router.delete('/:id', async (req, res) => {
  try {
    const tid = req.params.id;
    // Xóa các sub-collection: schedule, results, leaderboard
    const subcols = ['schedule', 'results', 'leaderboard', 'players'];
    for (const sub of subcols) {
      const snap = await db.collection(COL).doc(tid).collection(sub).get();
      const batch = db.batch();
      snap.docs.forEach(d => batch.delete(d.ref));
      await batch.commit();
    }
    await db.collection(COL).doc(tid).delete();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
