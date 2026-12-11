// Turns the Apps Script build of Mission Intro to Technology into the Quest Hub version.
//   node tools/port-mission-intro.js <original.html>
// 1) local place names -> {town}/{townTag} tokens that each teacher's settings fill in
// 2) the google.script.run bridge -> Quest Hub (QuestHub SDK), keeping the offline demo
const fs = require('fs'), path = require('path');
const src = process.argv[2]; if (!src) throw new Error('usage: node tools/port-mission-intro.js original.html');
let s = fs.readFileSync(src, 'utf8');

function rep(from, to, count) {
  const n = s.split(from).length - 1;
  if (count !== undefined && n !== count) throw new Error(`expected ${count} of ${JSON.stringify(from)}, found ${n}`);
  if (!n) throw new Error('not found: ' + from);
  s = s.split(from).join(to);
}

// ---- 1. Wording that was specific to one town/state
rep("'Wheatland Wildcats #9'", "'{town} Wildcats #9'", 1);
rep("Parents in Des Moines'", "Parents in the city'", 1);
rep("concert in Des Moines is canceled", "concert in the city is canceled", 1);
rep("LeeMartinez2013_Wheatland", "LeeMartinez2013_{townTag}", 1);
rep("flooded highway in Iowa with the caption 'HAPPENING NOW in Cedar Rapids!!'", "flooded highway near {town} with the caption 'HAPPENING NOW downtown!!'", 1);
rep("@wheatland_newz_247", "@{towntag}_newz_247", 2);
rep("'Iowa 7th Grader Wins State Science Fair", "'Local 7th Grader Wins State Science Fair", 1);
rep("'Iowa Team Wins State Robotics Title'", "'{town} Team Wins State Robotics Title'", 1);
rep("'Wheatland wins 21–14' game recap", "'{town} wins 21–14' game recap", 1);
rep('"student@cal-wheat.net"', '"student@example.org"', 1);
for (const w of [/wheatland/i, /calamus/i, /cal-wheat/i, /\biowa\b/i, /kilker/i, /des moines/i, /cedar rapids/i]) {
  if (w.test(s)) throw new Error('local name still present: ' + w);
}

// ---- 2. Server bridge
rep('if (HAS_GAS) google.script.run.withSuccessHandler(res).withFailureHandler(rej)[fn](...args);',
    'if (window.QHB && QHB.on) QHB.call(fn, args).then(res, rej);\n    else if (HAS_GAS) google.script.run.withSuccessHandler(res).withFailureHandler(rej)[fn](...args);', 1);

// ---- 3. Recorded voice-overs (Grok voices) play when a recording exists; otherwise the browser voice reads it.
rep('speak(text, onend) { if (window.BO_FAST) {', 'speak(text, onend) { if (window.QHVoice && !window.BO_FAST) { const stopRec = QHVoice.play(text, onend, (P && P.settings.rate) || 1); if (stopRec) return stopRec; } if (window.BO_FAST) {', 1);
rep('stop() { if ("speechSynthesis" in window) speechSynthesis.cancel(); }', 'stop() { if (window.QHVoice) QHVoice.stop(); if ("speechSynthesis" in window) speechSynthesis.cancel(); }', 1);

const bridge = fs.readFileSync(path.join(__dirname, 'qhb-mission-intro.js'), 'utf8');
const firstScript = s.indexOf('<script>');
if (firstScript < 0) throw new Error('no <script>');
s = s.slice(0, firstScript) + '<script src="../../js/questhub-sdk.js"></script>\n<script src="../../js/minisheet.js"></script>\n<script src="../../js/qh-voice.js"></script>\n<script>\n' + bridge + '\n</script>\n' + s.slice(firstScript);
s = s.replace('<title>', '<title>').replace(/<title>[^<]*<\/title>/, '<title>Mission Intro to Technology — Quest Hub</title>');

const out = path.join(__dirname, '..', 'public', 'games', 'mission-intro-tech', 'index.html');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, s);
console.log('wrote', out, s.length, 'bytes');
