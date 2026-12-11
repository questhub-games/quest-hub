# Quest Hub

Full-course classroom adventure games, plus the hub teachers use to run them.

- **Teachers** sign in with Google or Microsoft, set the teacher name, town, school and state the games use (default **Mr. Kilker**, **Cal-Wheat**, **Iowa**), create classes with join codes, assign games, set retake codes, see every student's daily scores, and read what students ask the study helper.
- **Students** sign in, enter the class code, and play the games assigned to their class. Progress saves to their account.
- **Study helper:** a built-in "Ask for help" panel powered by Grok (xAI). It gives hints, not answers, and teachers can turn it off per class.

## Games

| Game | Course | Status |
|---|---|---|
| Sample Quest | Platform demo | Ready |
| Mission Intro to Technology | Intro to Technology / Digital Citizenship (grades 6–8, 40 days) | Beta |
| Alpha Quest Arcade | Career Exploration (40 days) | Beta |
| Market Conquest | Marketing, Sales & Entrepreneurship (80 days) | Beta |
| Main Street: Hired | Employment Strategies (85 days) | Beta |
| Ledger Quest | Fundamentals of Accounting (48 days) | Beta |

## Try it

Open `public/index.html` from any static web server (for example `python3 -m http.server -d public`). With no Firebase settings it runs in **demo mode**, with fake sign-in and data kept in the browser.

## How it's built

- `public/` is the website (plain HTML/CSS/JS, no build step).
- `functions/` holds the server code (Firebase Cloud Functions): classes, join codes, tests, the study helper.
- `firestore.rules` controls who can read what.
- `test/` holds the automated tests. Run them with `node test/core.test.js` and `python3 test/e2e.py`.

New to the code? Start with **[docs/FOR-AI.md](docs/FOR-AI.md)**. It's written for AI assistants (Claude, Grok) and people alike.

## What is NOT in this repository

Boss-battle question banks, briefing exit codes, retake codes and answer keys are kept private on the server, so students can't look them up here. (Practice questions and escape-room puzzles are part of the games themselves.)

## License

Copyright © 2026 Kevin Kilker. All rights reserved. You may read this code. You may not copy, host, sell or redistribute it without written permission. See [LICENSE](LICENSE).
