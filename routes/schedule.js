// routes/schedule.js
// ─────────────────────────────────────────────────────────────────────────────
// POST  /api/schedule/:tournamentId         → lưu toàn bộ lịch đấu đã generate
// GET   /api/schedule/:tournamentId         → lấy toàn bộ lịch đấu
// GET   /api/schedule/:tournamentId/:round  → lấy lịch 1 vòng (0-indexed)
// ─────────────────────────────────────────────────────────────────────────────

const express = require('express');
const router  = express.Router({ mergeParams: true });
const { db }  = require('../firebaseConfig');

const COL = 'tournaments';

// Helper: convert match array [a,b,c,d] → object (Firestore không cho nested array)
function matchToObj(m) {
  if (Array.isArray(m)) return { a: m[0], b: m[1], c: m[2], d: m[3] };
  return m; // đã là object rồi
}
// Helper: convert object → array [a,b,c,d]
function matchToArr(m) {
  if (Array.isArray(m)) return m;
  return [m.a, m.b, m.c, m.d];
}

// POST /api/schedule/:tournamentId — Lưu lịch đấu (gọi 1 lần khi bắt đầu giải)
router.post('/:tournamentId', async (req, res) => {
  try {
    const { schedule } = req.body;
    // schedule: [{ round: 0, matches: [[a,b,c,d],...], byes: [...] }, ...]

    if (!Array.isArray(schedule) || schedule.length === 0) {
      return res.status(400).json({ error: 'schedule phải là mảng không rỗng' });
    }

    const batch = db.batch();
    const col = db
      .collection(COL).doc(req.params.tournamentId)
      .collection('schedule');

    schedule.forEach((roundData, idx) => {
      const docRef = col.doc(String(idx));
      batch.set(docRef, {
        round:   idx,
        // Firestore không cho nested array → lưu dưới dạng array of objects
        matches: roundData.matches.map(matchToObj),
        byes:    roundData.byes || [],
      });
    });

    await batch.commit();
    res.status(201).json({ success: true, rounds: schedule.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/schedule/:tournamentId — Lấy toàn bộ lịch đấu
router.get('/:tournamentId', async (req, res) => {
  try {
    const snap = await db
      .collection(COL).doc(req.params.tournamentId)
      .collection('schedule')
      .orderBy('round', 'asc')
      .get();

    if (snap.empty) return res.status(404).json({ error: 'Chưa có lịch đấu' });

    // Trả về matches dưới dạng array để frontend dùng được [a,b,c,d]
    const schedule = snap.docs.map(d => {
      const data = d.data();
      return { ...data, matches: data.matches.map(matchToArr) };
    });
    res.json(schedule);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/schedule/:tournamentId/:round — Lịch 1 vòng cụ thể
router.get('/:tournamentId/:round', async (req, res) => {
  try {
    const doc = await db
      .collection(COL).doc(req.params.tournamentId)
      .collection('schedule').doc(String(req.params.round))
      .get();

    if (!doc.exists) return res.status(404).json({ error: `Không tìm thấy vòng ${req.params.round}` });
    const data = doc.data();
    res.json({ ...data, matches: data.matches.map(matchToArr) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
