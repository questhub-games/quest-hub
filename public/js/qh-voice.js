/* Recorded voice-overs for Quest Hub games.
   voice/manifest.json beside the game maps a text key -> mp3 file. QHVoice.play(text, onend, rate)
   plays the recording and returns a stop() function, or returns null so the game falls back to the
   browser's voice. Texts that had no recording are listed in QHVoice.misses (used to make new ones). */
(function () {
  const norm = t => String(t || '').replace(/\s+/g, ' ').trim();
  function key(t) { // FNV-1a 32-bit of the normalized text, as 8 hex digits
    let h = 0x811c9dc5; const s = norm(t);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }
  let manifest = null, audio = null; const misses = new Set();
  fetch('voice/manifest.json').then(r => r.ok ? r.json() : null).then(m => { manifest = m; }).catch(() => {});
  window.QHVoice = {
    key, misses,
    play(text, onend, rate) {
      const k = key(text), f = manifest && manifest.files && manifest.files[k];
      if (!f) { misses.add(norm(text)); return null; }
      this.stop();
      audio = new Audio('voice/' + f); audio.playbackRate = rate || 1;
      let done = false; const fin = () => { if (!done) { done = true; onend && onend(); } };
      audio.onended = fin; audio.onerror = fin;
      audio.play().catch(fin);
      return () => { done = true; if (audio) { audio.pause(); audio = null; } };
    },
    stop() { if (audio) { audio.onended = null; audio.pause(); audio = null; } }
  };
})();
