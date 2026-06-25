// routes/players.js
// ─────────────────────────────────────────────────────────────────────────────
// GET    /api/players/:tournamentId          → danh sách người chơi trong giải
// POST   /api/players/:tournamentId          → thêm/cập nhật danh sách người chơi
// PATCH  /api/players/:tournamentId/:player  → cập nhật stats 1 người chơi
// GET    /api/players/:tournamentId/:player  → lấy stats 1 người chơi
// ─────────────────────────────────────────────────────────────────────────────

const express = require('express');
const router  = express.Router({ mergeParams: true });
const { db }  = require('../firebaseConfig');

const COL = 'tournaments';

// GET /api/players/:tournamentId — Lấy tất cả người chơi + stats
router.get('/:tournamentId', async (req, res) => {
  try {
    const snap = await db
      .collection(COL).doc(req.params.tournamentId)
      .collection('players').get();

    if (snap.empty) {
      // Fallback: lấy từ field players của tournament doc
      const tDoc = await db.collection(COL).doc(req.params.tournamentId).get();
      if (!tDoc.exists) return res.status(404).json({ error: 'Không tìm thấy giải đấu' });
      const players = (tDoc.data().players || []).map(name => ({
        name, wins: 0, losses: 0, games: 0, pts: 0,
      }));
      return res.json(players);
    }

    const players = snap.docs.map(d => d.data());
    res.json(players);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/players/:tournamentId — Khởi tạo danh sách người chơi với stats mặc định
router.post('/:tournamentId', async (req, res) => {
  try {
    const { players } = req.body; // [{ name, wins, losses, games, pts }]
    if (!Array.isArray(players) || players.length === 0) {
      return res.status(400).json({ error: 'players phải là mảng không rỗng' });
    }

    const batch = db.batch();
    const col = db.collection(COL).doc(req.params.tournamentId).collection('players');

    players.forEach(p => {
      const docRef = col.doc(p.name);
      batch.set(docRef, {
        name:    p.name,
        wins:    p.wins    ?? 0,
        losses:  p.losses  ?? 0,
        games:   p.games   ?? 0,
        pts:     p.pts     ?? 0,
      }, { merge: true });
    });

    await batch.commit();
    res.status(201).json({ success: true, count: players.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/players/:tournamentId/:player — Cập nhật stats 1 người chơi
router.patch('/:tournamentId/:player', async (req, res) => {
  try {
    const { wins, losses, games, pts } = req.body;
    const updates = {};
    if (wins    !== undefined) updates.wins    = wins;
    if (losses  !== undefined) updates.losses  = losses;
    if (games   !== undefined) updates.games   = games;
    if (pts     !== undefined) updates.pts     = pts;

    const ref = db
      .collection(COL).doc(req.params.tournamentId)
      .collection('players').doc(req.params.player);
    await ref.set(updates, { merge: true });
    const doc = await ref.get();
    res.json(doc.data());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/players/:tournamentId/:player — Stats 1 người chơi
router.get('/:tournamentId/:player', async (req, res) => {
  try {
    const doc = await db
      .collection(COL).doc(req.params.tournamentId)
      .collection('players').doc(req.params.player).get();
    if (!doc.exists) return res.status(404).json({ error: 'Người chơi không tồn tại' });
    res.json(doc.data());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
