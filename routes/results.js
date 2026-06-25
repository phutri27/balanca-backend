// routes/results.js
const express = require('express');
const router  = express.Router({ mergeParams: true });
const { db }  = require('../firebaseConfig');

const COL = 'tournaments';

const roundRef = (tid, round) =>
  db.collection(COL).doc(tid).collection('results').doc(String(round));

// POST /api/results/:tournamentId — Khởi tạo toàn bộ kết quả rỗng
router.post('/:tournamentId', async (req, res) => {
  try {
    const { schedule } = req.body;
    if (!Array.isArray(schedule)) {
      return res.status(400).json({ error: 'schedule là bắt buộc' });
    }

    const batch = db.batch();
    schedule.forEach((round, idx) => {
      const numMatches = round.matches.length;
      const ref = roundRef(req.params.tournamentId, idx);
      batch.set(ref, {
        round: idx,
        // scores và confirmed là flat arrays of objects — KHÔNG lồng array
        scores:    Array.from({ length: numMatches }, () => ({ t1s: '', t2s: '', winner: null })),
        confirmed: Array.from({ length: numMatches }, () => false),
        updatedAt: Date.now(),
      });
    });
    await batch.commit();
    res.status(201).json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/results/:tournamentId
router.get('/:tournamentId', async (req, res) => {
  try {
    const snap = await db
      .collection(COL).doc(req.params.tournamentId)
      .collection('results')
      .orderBy('round', 'asc')
      .get();

    if (snap.empty) return res.status(404).json({ error: 'Chưa có kết quả' });
    res.json(snap.docs.map(d => d.data()));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/results/:tournamentId/:round
router.get('/:tournamentId/:round', async (req, res) => {
  try {
    const doc = await roundRef(req.params.tournamentId, req.params.round).get();
    if (!doc.exists) return res.status(404).json({ error: 'Không tìm thấy vòng' });
    res.json(doc.data());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/results/:tournamentId/:round/:courtIdx — Cập nhật điểm (chưa confirm)
router.patch('/:tournamentId/:round/:courtIdx', async (req, res) => {
  try {
    const { t1s, t2s } = req.body;
    const ref = roundRef(req.params.tournamentId, req.params.round);
    const doc = await ref.get();
    if (!doc.exists) return res.status(404).json({ error: 'Không tìm thấy vòng' });

    const data  = doc.data();
    const idx   = parseInt(req.params.courtIdx);
    const scores = data.scores.map(s => ({ ...s })); // clone

    if (data.confirmed[idx]) {
      return res.status(400).json({ error: 'Trận này đã xác nhận, không thể sửa điểm' });
    }

    const s1 = parseInt(t1s ?? '');
    const s2 = parseInt(t2s ?? '');
    scores[idx] = {
      t1s:    t1s !== undefined ? String(t1s) : scores[idx].t1s,
      t2s:    t2s !== undefined ? String(t2s) : scores[idx].t2s,
      winner: (!isNaN(s1) && !isNaN(s2)) ? (s1 > s2 ? 1 : s2 > s1 ? 2 : null) : null,
    };

    await ref.update({ scores, updatedAt: Date.now() });
    res.json({ scores, courtIdx: idx });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/results/:tournamentId/:round/:courtIdx/confirm
router.post('/:tournamentId/:round/:courtIdx/confirm', async (req, res) => {
  try {
    const { t1s, t2s, team1, team2 } = req.body;
    // team1: [playerA, playerB], team2: [playerC, playerD]

    const tid = req.params.tournamentId;
    const ref = roundRef(tid, req.params.round);
    const doc = await ref.get();
    if (!doc.exists) return res.status(404).json({ error: 'Không tìm thấy vòng' });

    const data      = doc.data();
    const idx       = parseInt(req.params.courtIdx);
    const scores    = data.scores.map(s => ({ ...s }));
    const confirmed = [...data.confirmed];

    if (confirmed[idx]) {
      return res.status(400).json({ error: 'Trận này đã được xác nhận' });
    }

    const s1 = parseInt(t1s), s2 = parseInt(t2s);
    if (isNaN(s1) || isNaN(s2)) return res.status(400).json({ error: 'Điểm số không hợp lệ' });
    if (s1 === s2)               return res.status(400).json({ error: 'Không được phép hoà' });

    scores[idx]    = { t1s: String(s1), t2s: String(s2), winner: s1 > s2 ? 1 : 2 };
    confirmed[idx] = true;

    await ref.update({ scores, confirmed, updatedAt: Date.now() });

    // Cập nhật stats — đọc giá trị hiện tại từ Firestore trước khi cộng
    if (Array.isArray(team1) && Array.isArray(team2)) {
      const playerCol = db.collection(COL).doc(tid).collection('players');
      const allPlayers = [...team1, ...team2];

      // Đọc stats hiện tại của cả 4 người
      const snapshots = await Promise.all(allPlayers.map(p => playerCol.doc(p).get()));
      const current = {};
      snapshots.forEach((snap, i) => {
        const p = allPlayers[i];
        current[p] = snap.exists
          ? snap.data()
          : { name: p, wins: 0, losses: 0, games: 0, pts: 0 };
      });

      const winner    = scores[idx].winner;
      const winTeam   = winner === 1 ? team1 : team2;
      const loseTeam  = winner === 1 ? team2 : team1;
      const scoreGap  = Math.abs(s1 - s2);

      const batch = db.batch();
      winTeam.forEach(p => {
        batch.set(playerCol.doc(p), {
          name:   p,
          wins:   (current[p].wins   || 0) + 1,
          games:  (current[p].games  || 0) + 1,
          pts:    (current[p].pts    || 0) + 3 + scoreGap,
          losses: (current[p].losses || 0),
        });
      });
      loseTeam.forEach(p => {
        batch.set(playerCol.doc(p), {
          name:   p,
          losses: (current[p].losses || 0) + 1,
          games:  (current[p].games  || 0) + 1,
          pts:    (current[p].pts    || 0),
          wins:   (current[p].wins   || 0),
        });
      });
      await batch.commit();
    }

    res.json({ success: true, scores, confirmed });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/results/:tournamentId/:round/:courtIdx/edit — Huỷ xác nhận
router.post('/:tournamentId/:round/:courtIdx/edit', async (req, res) => {
  try {
    const ref = roundRef(req.params.tournamentId, req.params.round);
    const doc = await ref.get();
    if (!doc.exists) return res.status(404).json({ error: 'Không tìm thấy vòng' });

    const confirmed = [...doc.data().confirmed];
    confirmed[parseInt(req.params.courtIdx)] = false;

    await ref.update({ confirmed, updatedAt: Date.now() });
    res.json({ success: true, confirmed });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
