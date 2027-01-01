# JobPilot

<img src="docs/banner.svg" alt="JobPilot desktop job-search assistant" width="100%"/>

JobPilot is a desktop app for managing a job search. Import your résumé once, find openings that match your preferences, tailor an application, and keep track of replies and interviews. The app runs on Windows and macOS and does not require a JobPilot account.

**Distribution:** This repository contains source code, not ready-to-install releases. [Build it locally](#build-and-run) to try it. The illustrations below show the Russian interface.

<img src="docs/flow.svg" alt="Workflow from résumé import to interview preparation" width="100%"/>

## From a résumé to an interview

| Task | What you can do |
| --- | --- |
| Build a master résumé | Import a Word document or paste text. Keep contact details, work history, skills, and education in one editable profile. |
| Tailor your résumé | Draft a version for a specific opening. The résumé assistant uses your experience to highlight relevant achievements in STAR format and suggest keywords from the listing. Review the draft for accuracy before sending it. |
| Explore roles | Compare your skills with role requirements. Get three suggestions with estimated seniority, or choose your own direction. |
| Find openings | Set preferences for location, remote work, relocation, and salary. The match score measures how closely a listing fits your profile, **not** your chances of getting hired. |
| Track applications | Draft a cover letter, mark an application as sent, and record its status and interview date. |
| Practise interviews | Answer questions based on the job description. Review feedback on individual answers; percentage scores are practice feedback, not an employer assessment. |

## Job sources

| Source | How JobPilot uses it |
| --- | --- |
| Habr Career | Reads listings without a separate account connection. |
| Work in Russia | Uses the public API; registration is not required. |
| Jooble | Requires your own API key. Setup instructions are in the app. |
| Telegram | Reads public channel previews without a bot. An optional Telegram login supports additional channels and groups you can access. |
| hh.ru, LinkedIn, SuperJob, and other job boards | Browse in the built-in window and select **Add to JobPilot** on a listing. |

The local database keeps compact listings for 14 days. Listings from different sites are not merged automatically, so you may see the same opening twice.

The source directory includes 277 Telegram channels and about 60 regional job sites, covering Russia and the CIS, Southeast Asia, Europe, remote work, and relocation. Search or filter sources by country, group, or status. You can import a list or enable the sources shown by a filter.

The app periodically checks public Telegram previews (at startup, when the last check was at least 14 days ago). It disables empty or inactive public feeds, including feeds with no posts for over 120 days. A network error does not disable a channel. A source that requires a Telegram account is marked as such. Use **Check** in settings to see which feeds are available.

### Optional Telegram sign-in

Under **Settings → Telegram channels → Telegram account**, enter your own `api_id` and `api_hash` from [Telegram’s API development tools](https://my.telegram.org/). Sign in using a QR code or your phone number and verification code. Telegram may also require your two-step verification password.

- For forum groups, JobPilot reads job-related topics and skips general chat, résumés, and mentoring discussions.
- The optional channel-join action is capped at 20 channels per day. It stops if Telegram asks it to wait.
- The app stores Telegram credentials and session data in `tg.json`, encrypted using the operating system’s secure storage. Use **Sign out of Telegram** to end the session.
- The Telegram client uses GramJS (the `telegram` package). Its upstream repository is archived; `teleproto` is a possible alternative if compatibility problems arise.

## Application modes

<img src="docs/modes.svg" alt="Assisted applications and optional hh.ru autopilot" width="100%"/>

**Assisted mode:** Open a listing in the built-in browser. JobPilot can fill text fields, selections, checkboxes, and radio buttons from your profile. It flags missing information, such as work authorization, visa status, or consent, rather than guessing. You review the form and submit it yourself.

The panel detects Russian or English, with a manual language switch. For English forms, it transliterates names and cities when needed. Select a field and use **Ask AI** for an explanation or a suggested answer. The form assistant does not read or fill password or file-upload fields.

**Autopilot (hh.ru only):** If you explicitly enable it, JobPilot can open listings and submit applications through your signed-in browser session. You set working hours and daily and per-run limits (default: 10). You can stop a run in the app or browser window. It pauses between applications and stops on a CAPTCHA, a sign-in prompt, repeated failures, or a reached limit. It does not bypass these checks or enter login credentials.

**Limits:** Job boards restrict automation; using it may trigger checks or account restrictions. The application flow has been tested on local fixture pages, not on the live hh.ru site. If a page does not match the expected layout, JobPilot skips it and marks the opening for manual application. LinkedIn is supported in assisted mode, not autopilot.

## Data and AI providers

Your profile and application history are stored on your computer. JobPilot does not run an account service. Local storage does **not** mean all processing is offline: when you select a hosted AI provider, the relevant inputs for that task are sent to that provider. Searching job boards and using Telegram also require network access.

- Choose Claude, OpenAI, DeepSeek, a local model, or demo mode without an AI key.
- Demo mode parses résumés by headings and uses rule-based interview scores; it does not perform model-based analysis.
- AI and Jooble keys are encrypted using operating-system facilities (Keychain on macOS, DPAPI on Windows) and excluded from exports.
- You sign in to job boards yourself. Do not share résumés, API keys, Telegram sessions, or applicant or employer data in issues or commits. Use test data instead.

## Build and run

Install Git and Node.js with npm. From a terminal:

```sh
git clone https://github.com/diamostr/JobPilot.git
cd JobPilot
npm install
npm start
```

To package the app, run the appropriate command from the same directory:

| Platform | Command | Output |
| --- | --- | --- |
| Windows 10 or 11 (x64) | `npm run dist:win` | Packaged files in `dist/`; unpacked executable at `dist/win-unpacked/JobPilot.exe`. |
| macOS (Apple Silicon or Intel) | `npm run dist:mac` | Disk images and ZIP archives for arm64 and x64 in `dist/`. |

Local macOS builds are not signed with an Apple Developer ID. If macOS blocks an app **you built yourself from reviewed source**, move it to Applications first. To clear the bundle’s extended attributes and apply a local ad hoc signature:

```sh
xattr -cr /Applications/JobPilot.app
codesign --force --deep --sign - /Applications/JobPilot.app
```

This is not Apple notarization. Do not use these commands for an unknown download.

### Updates

There is no public release channel or automated release workflow in this source snapshot. Network updates are disabled; the updater is retained for local tests with simulated responses. No GitHub token is needed. To update, review the new source and rebuild locally. To prepare a version, update `version` in `package.json`, run the tests, and build locally.

## Code map

| Path | Responsibility |
| --- | --- |
| `main.js` | App windows, IPC, storage, and key encryption |
| `preload.js` | Sandboxed renderer bridge with context isolation |
| `ai.js`, `prompts.js` | AI providers, demo responses, validation, and prompts |
| `cvlib.js`, `professions.js` | Résumé parsing, matching, and role requirements |
| `sources.js` | Job listings from Habr Career, Work in Russia, Jooble, and Telegram |
| `sitebrowser.js`, `formfill.js` | Built-in browser, form assistance, language detection, and transliteration |
| `autoapply.js` | Application runs, limits, and stop conditions |
| `updater.js` | Local updater tests; network updates are disabled |
| `renderer/` | Interface built with plain JavaScript |

The Electron/Chromium test fixtures cover submissions, previous applications, employer questions, CAPTCHA stops, working hours, application limits, manual stops, and the browser panel. Run them with `npm run test:autoapply` in a graphical environment. The app currently uses Electron’s default icon.

## License

JobPilot’s own source code is licensed under the [GNU General Public License v3.0 only](LICENSE) (`GPL-3.0-only`). Third-party dependencies retain their respective licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
