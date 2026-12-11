# Guide for AI assistants (and people) working on Quest Hub

Two AI assistants work on this project: **Claude** (platform, game code, tests, deployment) and **Grok** (voice-overs, reviews, ideas, and code when asked). Kevin Kilker, a public-school teacher, owns the project and makes the decisions. Read this guide before you change anything.

## Rules that never change

1. **Public school.** No religious content. Virtue themes in a Tolkien-like style are fine. No politics, nothing romantic or violent beyond cartoon battles.
2. **Answer keys stay private.** Never put boss-test banks, briefing exit codes, retake codes or answer keys in this repository. They live in the server-only `gameBanks` collection.
3. **No student data in code, logs or examples.** Use made-up names like "Ava Stone" and `@example.org` emails.
4. **No hard-coded teacher or town.** Write `{teacher}`, `{town}`, `{townTag}` (no spaces, for usernames) or `{school}`. The hub fills them in from each class's settings. Defaults: Mr. Kilker, Cal-Wheat.
5. **Nothing traps a student.** Every step needs a way forward that works on a filtered school Chromebook without the teacher.
6. **Grade policy.** Regular days: 70%+ counts as 100%. Boss tests: raw score, one retake that needs the teacher's code and is capped at 90%, best score counts. Days unlock in order at 70%.
7. **Test before shipping.** Run every test in `test/`. A change isn't done until the tests pass with no page errors.

## Map of the code

```
public/                      the website (no build step)
  index.html                 sign in as teacher or student
  teacher.html, js/teacher.js   Teacher Hub: classes, codes, games, progress, helper log, settings
  student.html               join a class, list of assigned games
  play.html                  runs a game in an iframe and answers its requests; study helper panel
  js/config.js               MODE (mock | firebase), default names, Firebase settings
  js/backend.js              MockBackend (browser storage) and FirebaseBackend, same functions
  js/shared.js               shared by browser and server: join codes, helper prompt, safety check, rate limit
  js/questhub-sdk.js         THE GAME API (see below)
  js/minisheet.js            in-game spreadsheet for Data Labs (formulas, auto-grading)
  js/qh-voice.js             plays recorded voice-overs; falls back to the browser voice
  games/catalog.json         list of games and their status
  games/<gameId>/index.html  each game is one HTML file
  games/<gameId>/voice/      recorded voice-overs + manifest.json
functions/core.js            server logic (classes, join codes, boss tests, briefing codes, study helper)
functions/index.js           Firebase wiring; the xAI key is a server secret
firestore.rules              who can read and write what
tools/                       port scripts (Apps Script game -> Quest Hub), voice-over maker
test/                        core.test.js (server), e2e.py (hub), mission_intro.py (game in hub)
```

## The game API (`js/questhub-sdk.js`)

Every game loads `../../js/questhub-sdk.js` and talks to the hub only through `QuestHub`:

```js
const hub = await QuestHub.init();
// hub.player {name, email, firstName}; hub.teacherName "Mr. Kilker"; hub.town; hub.school; hub.className
// hub.save (what the game saved last), hub.grades {day: {raw, pct, type}}, hub.extra, hub.preview (teacher), hub.helper
await QuestHub.save(saveObjectOrString, { 5: { raw: 82, pct: 100, type: 'day' } }, { day: 6 });
await QuestHub.call('startBoss', day, retakeCode);        // server-run tests; answers never reach the browser
await QuestHub.call('submitBoss', day, attemptId, answers);
await QuestHub.call('checkBriefing', day, code);
await QuestHub.store('lab10', gridData);                  // small extra data kept with progress
QuestHub.setContext({ day, activity, screenText, graded }); // tells the study helper what the student sees
QuestHub.openHelper();
QuestHub.fill('Ask {teacher} about {town}');
```

Outside the hub (opening the HTML file directly) the SDK runs offline with the default names, so games can be previewed anywhere.

## Names in games: tokens

Write `[[QH:teacher]]`, `[[QH:teacherLast]]`, `[[QH:town]]`, `[[QH:townTag]]`, `[[QH:towntag]]`, `[[QH:school]]` or `[[QH:state]]` anywhere in a game file. `play.html` fills them with the class's settings before the game runs (values are cleaned so they are safe inside JS strings). (Mission Intro uses its older `{town}` tokens, filled by its bridge.)

## Porting an older Apps Script game (current method)

1. Write `tools/wording/<game>.py`: ordered `(old, new)` rules (plus optional `REGEX`) and a `BANNED` list. Run `python3 tools/apply_wording.py` to see unused rules, banned words left and every remaining "Iowa".
2. Write `tools/servers/<gameId>.js`: a `window.QHServer` object with the same function names the game calls on `google.script.run`. `js/gas-shim.js` provides `google.script.run` inside Quest Hub and routes each call there, so the game code itself is unchanged.
3. `python3 tools/port.py <gameId> <source.html> tools/wording/<game>.py` builds `public/games/<gameId>/index.html`.
4. Test: `python3 test/game_smoke.py <gameId>` and `python3 test/game_start.py <gameId>`.

## Porting the first game (Mission Intro, older method)

The original games call `google.script.run`. Each port script in `tools/` (see `port-mission-intro.js`):
1. Replaces local names (Wheatland, Calamus, Iowa towns, Kilker) with `{town}`/`{teacher}` tokens or neutral wording, and fails if any remain.
2. Routes the game's server calls to a small bridge (`tools/qhb-<game>.js`) that uses the SDK.
3. Replaces Google Sheets Data Labs with MiniSheet.
4. Lets recorded voice-overs play.

## Voice-overs (Grok's job)

`tools/voice.js` sends each line to xAI text-to-speech and saves `games/<gameId>/voice/<key>.mp3` plus `manifest.json`. The key is an FNV-1a hash of the normalized text (`QHVoice.key`). Lines with `{town}`/`{teacher}` aren't recorded; they use the browser voice so they can say each teacher's own names.

## How Claude and Grok hand work back and forth

- Kevin's GitHub: `questhub-games/quest-hub`. Link straight to a file when asking about it.
- Keep each change small and focused on one thing. Say which files changed and why.
- Grok's suggestions are reviewed and tested by Claude before they go live, and the other way around.
- If a request conflicts with the rules above, stop and ask Kevin.
