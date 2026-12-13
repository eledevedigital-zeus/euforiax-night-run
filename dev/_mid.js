  /* ---------- combo / puntos ---------- */
  function multFor(n) { return Math.min(tuning.multMax, 1 + (n - 1) * tuning.multStep); }

  function addCombo(s, name, kind, base, key) {
    var c = s.combo;
    if (key && key === s._lastKey) base = Math.round(base * tuning.repeatFactor);
    s._lastKey = key || '';
    c.count++; c.multiplier = multFor(c.count); c.pending += base;
    s._comboT = tuning.comboWindow; c.window = 1;
    emit(s, { type: 'trick', name: name, kind: kind, points: base, multiplier: c.multiplier, count: c.count });
  }

  function cashCombo(s) {
    var c = s.combo;
    if (c.count > 0) {
      var pts = Math.round(c.pending * c.multiplier);
      s.score += pts;
      emit(s, { type: 'combo', points: pts, multiplier: c.multiplier, count: c.count });
    }
    c.count = 0; c.multiplier = 1; c.pending = 0; c.window = 0; s._comboT = 0; s._lastKey = '';
  }

  function bailOut(s) {
    if (s._bailT > 0) return;
    var c = s.combo;
    c.count = 0; c.multiplier = 1; c.pending = 0; c.window = 0; s._comboT = 0; s._lastKey = '';
    s._bailT = 1e-4 + 1 / 60; s.bail = s._bailT / tuning.bailTime;
    s.trick = null; s.manual = false; s._manT = 0; s.spin = 0; s._air = null;
    s.speed *= tuning.bailSlow;
    emit(s, { type: 'bail' });
  }

