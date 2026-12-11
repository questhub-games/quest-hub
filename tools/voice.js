// Makes Grok voice-overs for a game.
//   XAI_API_KEY=... node tools/voice.js <gameId> <texts.json> [voice]
// texts.json: an array of strings (the bot test writes one from QHVoice.misses).
// Writes public/games/<gameId>/voice/<key>.mp3 and voice/manifest.json. Existing recordings are kept.
const fs = require('fs'), path = require('path');
global.window = {}; global.fetch = global.fetch || (() => Promise.reject());
const [gameId, list, voice = 'rex'] = process.argv.slice(2);
if (!gameId || !list) throw new Error('usage: node tools/voice.js <gameId> <texts.json> [voice]');
const KEY = process.env.XAI_API_KEY; if (!KEY) throw new Error('Set XAI_API_KEY');
const dir = path.join(__dirname, '..', 'public', 'games', gameId, 'voice'); fs.mkdirSync(dir, { recursive: true });
require(path.join(__dirname, '..', 'public', 'js', 'qh-voice.js'));
const key = window.QHVoice.key;
const mf = path.join(dir, 'manifest.json');
const manifest = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : { voice, files: {} };
const texts = JSON.parse(fs.readFileSync(list, 'utf8'));
(async () => {
  let made = 0, chars = 0;
  for (const t of texts) {
    const k = key(t); if (manifest.files[k]) continue;
    if (/\{(town|teacher|school)/.test(t)) continue; // personalized lines stay with the browser voice
    const res = await fetch('https://api.x.ai/v1/tts', { method: 'POST', headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: t, voice_id: voice, language: 'en' }) });
    if (!res.ok) { console.error('TTS failed', res.status, (await res.text()).slice(0, 200)); process.exit(1); }
    fs.writeFileSync(path.join(dir, k + '.mp3'), Buffer.from(await res.arrayBuffer()));
    manifest.files[k] = k + '.mp3'; made++; chars += t.length;
    if (made % 20 === 0) { fs.writeFileSync(mf, JSON.stringify(manifest)); console.log(made, 'made'); }
  }
  fs.writeFileSync(mf, JSON.stringify(manifest));
  console.log(`done: ${made} new recordings, ${chars} characters`);
})();
