// Logic shared by the browser and the server (copied to functions/shared.js by tools/sync.js).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.QHShared = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // Join codes avoid look-alike characters (0/O, 1/I/L).
  const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  function makeJoinCode(rand) {
    rand = rand || Math.random;
    let s = '';
    for (let i = 0; i < 6; i++) s += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)];
    return s;
  }
  function normCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  function teacherDisplay(s) {
    const t = (s.teacherTitle || '').trim();
    const n = (s.teacherLastName || '').trim();
    return (t ? t + ' ' : '') + n;
  }

  // Words that mean a student may be in danger. The helper never tries to counsel;
  // it points to a trusted adult and flags the message for the teacher.
  const SAFETY_PATTERNS = [
    /\bkill(ing)? (my ?self|me)\b/i, /\bsuicid/i, /\bwant to die\b/i, /\bend (my|it all)\b.*\blife\b/i,
    /\bhurt(ing)? my ?self\b/i, /\bcut(ting)? my ?self\b/i, /\bself[- ]?harm/i,
    /\b(abus(e|ed|ing)|hits? me|beats? me|touch(ed|es) me)\b/i,
    /\b(bring|have) a (gun|knife|weapon) to school\b/i, /\bshoot (up|the school)\b/i
  ];
  function safetyCheck(text) {
    const t = String(text || '');
    return SAFETY_PATTERNS.some(r => r.test(t));
  }
  const SAFETY_REPLY = "It sounds like something serious might be going on. I'm just a study helper, so please talk to your teacher, a school counselor, or another adult you trust right away. If you're in danger right now, call 911. In the U.S. you can also call or text 988 any time to reach someone who can help.";

  // Builds the instructions for the AI helper. The game sends only what the student
  // sees on screen — never the answer key.
  function buildHelperMessages(ctx, question, history) {
    ctx = ctx || {};
    const sys = [
      'You are the study helper inside "' + (ctx.gameTitle || 'a classroom game') + '", a school game for a ' + (ctx.course || 'school') + ' class (grades ' + (ctx.grades || '6-12') + ').',
      "The student's teacher is " + (ctx.teacherName || 'their teacher') + '.',
      'Your job: help the student understand and get unstuck. Coach; do not do the work for them.',
      'Rules:',
      '- Never give the letter or exact answer to a graded question, quiz, test, escape-room lock or code. Explain the idea, give a hint, or walk through a similar example with different numbers or names.',
      '- If the student is stuck on how to use the game (buttons, where to go), you may tell them directly.',
      '- Keep replies short: 2 to 5 sentences, plain words, friendly and encouraging. Reading level about grade ' + (ctx.readingGrade || 7) + '.',
      '- Stay on schoolwork and this course. Politely steer back if asked about anything else.',
      '- No religious content, no politics, nothing romantic, violent or unkind. No links.',
      '- Never ask for or repeat personal information (full name, address, phone, passwords).',
      '- If the student mentions being hurt, unsafe, or wanting to hurt themselves or others, tell them to talk to their teacher or a trusted adult now, and that in the U.S. they can call or text 988.',
      '- If you are not sure, say so and suggest asking ' + (ctx.teacherName || 'the teacher') + '.'
    ].join('\n');
    const where = [];
    if (ctx.day) where.push('Day ' + ctx.day + (ctx.dayTitle ? ' — ' + ctx.dayTitle : ''));
    if (ctx.activity) where.push('Activity: ' + ctx.activity);
    if (ctx.screenText) where.push('On screen: ' + String(ctx.screenText).slice(0, 1500));
    if (ctx.studentAttempt) where.push("Student's attempt: " + String(ctx.studentAttempt).slice(0, 500));
    if (ctx.graded) where.push('This item IS graded — hints only.');
    const msgs = [{ role: 'system', content: sys }];
    (history || []).slice(-6).forEach(m => {
      if (m && (m.role === 'user' || m.role === 'assistant')) msgs.push({ role: m.role, content: String(m.content).slice(0, 800) });
    });
    msgs.push({ role: 'user', content: (where.length ? '[' + where.join(' | ') + ']\n' : '') + String(question || '').slice(0, 600) });
    return msgs;
  }

  // Simple rolling-hour limit. state = {windowStart, count}
  function rateLimit(state, now, perHour) {
    state = state || {};
    if (!state.windowStart || now - state.windowStart > 3600000) state = { windowStart: now, count: 0 };
    if (state.count >= perHour) return { ok: false, state, retryMin: Math.ceil((state.windowStart + 3600000 - now) / 60000) };
    return { ok: true, state: { windowStart: state.windowStart, count: state.count + 1 } };
  }

  // Grade policy shared by all games: full credit at 70%+ on regular days.
  function recordedPct(raw, type) {
    if (type === 'test' || type === 'retake') return raw;
    return raw >= 70 ? 100 : raw;
  }

  return { makeJoinCode, normCode, teacherDisplay, safetyCheck, SAFETY_REPLY, buildHelperMessages, rateLimit, recordedPct, CODE_CHARS };
});
