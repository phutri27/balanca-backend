// server.js — Balanca Tournament API Server
const express = require('express');
const cors = require('cors');

const tournamentsRouter = require('./routes/tournaments');
const playersRouter     = require('./routes/players');
const scheduleRouter    = require('./routes/schedule');
const resultsRouter     = require('./routes/results');
const leaderboardRouter = require('./routes/leaderboard');

const app = express();

// ── Middleware ──
app.use(cors({ origin: '*' })); // Adjust origin in production
app.use(express.json());

// ── Request logger ──
app.use((req, _res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ── Routes ──
// /api/tournaments        → tạo / lấy / xóa giải đấu
// /api/players            → quản lý người chơi trong giải
// /api/schedule           → lịch thi đấu
// /api/results            → nhập và xác nhận kết quả trận
// /api/leaderboard        → bảng xếp hạng
app.use('/api/tournaments', tournamentsRouter);
app.use('/api/players',     playersRouter);
app.use('/api/schedule',    scheduleRouter);
app.use('/api/results',     resultsRouter);
app.use('/api/leaderboard', leaderboardRouter);

// ── Health check ──
app.get('/api/health', (_req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

// ── 404 handler ──
app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));

// ── Error handler ──
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`🏸 Balanca Tournament API running on http://localhost:${PORT}`));
