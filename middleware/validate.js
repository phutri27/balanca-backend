// middleware/validate.js
// Các middleware validate tái sử dụng cho các route

/**
 * Kiểm tra :tournamentId tồn tại trong request params
 * Dùng: router.use(requireTournamentId)
 */
function requireTournamentId(req, res, next) {
  const id = req.params.tournamentId || req.params.id;
  if (!id || id.trim() === '') {
    return res.status(400).json({ error: 'tournamentId là bắt buộc' });
  }
  next();
}

/**
 * Validate body có các field bắt buộc
 * Dùng: requireFields(['name', 'players'])
 */
function requireFields(fields) {
  return (req, res, next) => {
    const missing = fields.filter(f => req.body[f] === undefined || req.body[f] === null);
    if (missing.length > 0) {
      return res.status(400).json({ error: `Thiếu field bắt buộc: ${missing.join(', ')}` });
    }
    next();
  };
}

/**
 * Đảm bảo courtIdx là số nguyên hợp lệ
 */
function validateCourtIdx(req, res, next) {
  const idx = parseInt(req.params.courtIdx);
  if (isNaN(idx) || idx < 0) {
    return res.status(400).json({ error: 'courtIdx không hợp lệ' });
  }
  req.courtIdx = idx;
  next();
}

module.exports = { requireTournamentId, requireFields, validateCourtIdx };
