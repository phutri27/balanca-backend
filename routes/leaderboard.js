// routes/leaderboard.js
// ─────────────────────────────────────────────────────────────────────────────
// GET    /api/leaderboard/:tournamentId         → bảng xếp hạng hiện tại
// POST   /api/leaderboard/:tournamentId/sync    → đồng bộ lại toàn bộ stats từ results
// ─────────────────────────────────────────────────────────────────────────────

const express = require('express');
const router  = express.Router({ mergeParams: true });
const { db }  = require('../firebaseConfig');

const COL = 'tournaments';

// GET /api/leaderboard/:tournamentId — Lấy bảng xếp hạng (đọc từ players collection)
router.get('/:tournamentId', async (req, res) => {
  try {
    const snap = await db
      .collection(COL).doc(req.params.tournamentId)
      .collection('players')
      .get();

    if (snap.empty) {
      return res.status(404).json({ error: 'Chưa có dữ liệu người chơi' });
    }

    // Sắp xếp: pts giảm dần, nếu bằng nhau → wins giảm dần, → losses tăng dần
    const players = snap.docs
      .map(d => d.data())
      .sort((a, b) => {
        if (b.pts !== a.pts)     return b.pts - a.pts;
        if (b.wins !== a.wins)   return b.wins - a.wins;
        return a.losses - b.losses;
      })
      .map((p, i) => ({ ...p, rank: i + 1 }));

    res.json(players);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/leaderboard/:tournamentId/sync — Tính lại toàn bộ stats từ kết quả đã lưu
// Dùng khi cần đồng bộ lại sau reset hoặc sửa điểm
router.post('/:tournamentId/sync', async (req, res) => {
  try {
    const tid = req.params.tournamentId;

    // Lấy tournament để biết danh sách players
    const tDoc = await db.collection(COL).doc(tid).get();
    if (!tDoc.exists) return res.status(404).json({ error: 'Không tìm thấy giải đấu' });
    const { players: playerNames } = tDoc.data();

    // Lấy toàn bộ schedule
    const schedSnap = await db.collection(COL).doc(tid)
      .collection('schedule').orderBy('round').get();
    const schedule = schedSnap.docs.map(d => d.data());

    // Lấy toàn bộ results
    const resSnap = await db.collection(COL).doc(tid)
      .collection('results').orderBy('round').get();
    const results = resSnap.docs.map(d => d.data());

    // Tính lại stats
    const stats = {};
    playerNames.forEach(p => {
      stats[p] = { name: p, wins: 0, losses: 0, games: 0, pts: 0 };
    });

    schedule.forEach((round, rIdx) => {
      const res = results[rIdx];
      if (!res) return;

      round.matches.forEach((match, mIdx) => {
        // match có thể là array [a,b,c,d] hoặc object {a,b,c,d} tùy nguồn
        const [a, b, c, d] = Array.isArray(match)
          ? match
          : [match.a, match.b, match.c, match.d];
        const score     = res.scores?.[mIdx];
        const isConfirmed = res.confirmed?.[mIdx];
        if (!isConfirmed || !score?.winner) return;

        const s1 = parseInt(score.t1s), s2 = parseInt(score.t2s);
        const gap = Math.abs(s1 - s2);

        const winTeam  = score.winner === 1 ? [a, b] : [c, d];
        const loseTeam = score.winner === 1 ? [c, d] : [a, b];

        winTeam.forEach(p => {
          if (!stats[p]) return;
          stats[p].wins++;
          stats[p].games++;
          stats[p].pts += 3 + gap;
        });
        loseTeam.forEach(p => {
          if (!stats[p]) return;
          stats[p].losses++;
          stats[p].games++;
        });
      });
    });

    // Ghi lại vào Firestore
    const playerCol = db.collection(COL).doc(tid).collection('players');
    const batch = db.batch();
    Object.values(stats).forEach(s => {
      batch.set(playerCol.doc(s.name), s);
    });
    await batch.commit();

    // Trả về bảng xếp hạng đã sync
    const sorted = Object.values(stats)
      .sort((a, b) => b.pts - a.pts || b.wins - a.wins || a.losses - b.losses)
      .map((p, i) => ({ ...p, rank: i + 1 }));

    res.json(sorted);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
