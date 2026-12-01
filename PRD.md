# PRD — J.A.R.V.I.S. HUD

A single-page, installable, zero-build web system that turns a phone or desktop
browser into a holographic HUD: a set of live widgets arranged on a dark
instrument panel, driven by **touch**, **hand gestures through the camera**, and
**voice or typed commands**.

Live target: `https://re100geek.github.io/jarvis-hud/`

---

## 0. Hard constraints

| Area | Rule |
| --- | --- |
| Stack | Static files only. Plain HTML + CSS + ES modules. **No build step, no bundler, no npm install** — GitHub Pages must serve the repo root as-is. |
| Dependencies | CDN `<script>` / `import` from a CDN only (MediaPipe Hands, optionally a font). Nothing that needs a server. |
| Secrets | **No API key, token, or personal detail may be committed.** Keys live in `localStorage` on the user's device only. |
| Privacy | **No real names, no school name, no real personal schedule, no home address** anywhere in the code, demo data, comments, commits, or screenshots. Sample events use plainly generic text (`예시: 팀 회의`, `Sample: project review`). |
| Author | Commits by `re100geek <re100geek@users.noreply.github.com>`. |
| Language | UI copy in Korean, with an EN toggle if cheap to add. Code comments in English. |
| Performance | First paint under ~1.5 s on a mid-range Android over 4G. 60 fps for the core visualizer on desktop, ≥30 fps on a phone. No layout thrash from `requestAnimationFrame`. A power-saving mode caps the visualizer at 30 fps and stops idle animation. |
| Compatibility | Latest Chrome / Edge / Samsung Internet / Safari. Graceful degradation everywhere: no camera → everything still works by touch; no Web Speech → the command bar still works by typing; no network → cached/placeholder widget states. |

## 1. Visual direction — "precision instrument, not neon soup"

The reference feeling is a Stark Industries heads-up display: thin precise
geometry, restrained cyan/amber data light, dense but legible telemetry, real
typographic hierarchy. It must **not** look like generic AI output.

Required principles (all eight must be visible in the result):

1. **Precise geometry** — 1px hairlines, 8px baseline grid, circular arcs and
   tick rings drawn as SVG with exact angles, no random "tech" noise.
2. **Restrained glow** — glow is a *state* (active / alert / scanning), never a
   default decoration. No text-shadow blur on body copy, no bloom on every box.
3. **Typographic discipline** — one condensed/technical display face for
   numerals and labels, one clean sans for prose. Uppercase labels at 0.12em
   tracking, tabular numerals for all live values, consistent 4-step size scale.
4. **Data density with quiet zones** — widgets carry real values and units, not
   lorem. Empty space is deliberate; at most 2 accent colors on screen at once.
5. **Motion with intent** — every animation explains a state change (open,
   collapse, scan, acquire). Durations 120–320 ms, eased; nothing loops forever
   except the audio visualizer and a slow radar sweep.
6. **Depth without blur-slop** — layered panels via precise borders, inner
   hairlines, and very low-opacity fills. No glassmorphism blur over content, no
   gradient-vomit backgrounds.
7. **Legibility under movement** — every touch target ≥44×44 px, contrast of
   body text ≥ 4.5:1, values readable at a glance while the camera view is live.
8. **Graceful states** — loading, empty, offline, permission-denied, and error
   states are designed, not afterthoughts. Never a dead button.

Banned: purple/blue "AI gradient" hero, emoji as icons, drop-shadow on every
card, particle clouds, glitch text, autoplaying video background.

## 2. Layout & responsiveness

- **Desktop (≥1024px)**: 3-column dashboard grid; center column = AI core +
  visualizer; left = weather + schedule; right = launcher + settings/telemetry.
- **Tablet (640–1023px)**: 2-column grid, core stays centered at top.
- **Phone portrait (≤639px)**: single column, fixed bottom command bar, widget
  stack with collapse headers, safe-area insets respected.
- **Phone landscape**: 2 columns, core shrinks to a side rail; the HUD must stay
  usable at 360×640 up to 2560×1440, and on notched devices.
- Widgets are **cards** on one continuous HUD surface: header (icon, title,
  status dot, collapse chevron, drag grip) + body. Collapsed state shows one
  summary line only.

## 3. Input layer

### 3.1 Touch / pointer (must be 100% functional with the camera off)

- Drag a widget by its header to reorder/reposition within its grid area;
  positions persist in `localStorage` and restore on reload and across
  orientation changes without breaking the layout.
- Tap header chevron → collapse/expand (persisted).
- Long-press header → widget context sheet (collapse, expand, reset position,
  close).
- A `전체 정리` / *Tidy* action restores the default layout.
- Swipe left/right on the core area cycles focus between widgets.

### 3.2 Camera gestures (MediaPipe Hands, CDN)

- Camera toggle in the top bar. Starts on explicit user tap only (never
  auto-start). Show a live small mirrored preview with the detected hand
  skeleton, plus a "인식 중" state; handle permission denial with a clear
  message and a retry path.
- Recognition mapping:
  - **Open palm** held ~600 ms → open the focused/next widget (radial switcher).
  - **Pinch (thumb+index)** → grab the widget under the cursor; move hand to
    drag it; release pinch to drop. Desktop uses the index fingertip as the
    pointer; on phone map the fingertip to the screen via normalized coords.
  - **Swipe** (fast lateral palm/fist move) → page between widget groups.
- Gesture feedback: cursor reticle, "acquire" ring animation, and a gesture log
  line. Never leave the user guessing whether the gesture registered.
- If MediaPipe CDN fails to load, the camera feature reports unavailability and
  touch input continues unchanged.

### 3.3 Voice + text

- Mic button using `SpeechRecognition` / `webkitSpeechRecognition` with
  `lang = ko-KR`; shows interim transcript; falls back to a clear notice if
  unsupported.
- Recognized intents:
  `날씨` (weather), `일정` (schedule), `시간표` (routine), `전체 정리` (tidy),
  `초기화` (reset layout + settings with confirmation), `요약해줘` (summarise the
  last answer), `다시` (retry), `복사` (copy), `멈춰` (stop speech and playback),
  `카메라 켜` / `카메라 꺼`, `설치`, `백업` / `복원`, `도움말`, plus free-form
  questions sent to the configured AI provider.
- A wake word (`자비스`, `자비스야`, `헤이 자비스`, `jarvis`) and trailing
  punctuation are stripped before matching, so a spoken sentence and a typed
  command reach the same intent. Anything that does not match a command stays a
  question for the AI provider.
- Commands answer both in the HUD (the relevant widget opens and reacts) and in
  a one-line HUD log. Unknown input goes to the AI if a provider is connected,
  otherwise to a helpful hint.

## 4. Widgets

### 4.1 Weather — Open-Meteo (no API key)

- `https://api.open-meteo.com/v1/forecast` with current + hourly + 3-day daily:
  temperature, apparent temperature, humidity, wind, precipitation probability,
  weather code → icon + Korean label.
- Default location: Gimhae (`35.2342, 128.8894`). User can pick another city by
  name (Open-Meteo geocoding API) or use device location (`navigator.geolocation`,
  on tap only). Choice persists.
- Refresh every 10 minutes and on visibility regain; show `마지막 갱신` time and
  an offline state if the fetch fails.
- Visual: a compact arc-dial for temperature plus a 12-hour sparkline for
  temperature and precipitation bars. No stock weather illustrations.

### 4.2 Schedule & D-day

- Local-only (`localStorage`). Add / edit / delete events: title, date, optional
  time, optional tag. D-day counts computed from the device date.
- Views: next 3 upcoming events + a D-day strip (nearest 3). Completed events can
  be archived, not silently deleted.
- Ships **empty** with an empty-state that teaches the add flow, plus one
  removable sample event clearly labeled as an example.

### 4.3 Project quick launcher

- Editable list of links: label, URL, optional accent. Ships with the owner's own
  public projects (`Studia AI`, `Don't go far!`) as removable defaults; user can
  add/remove/reorder. Opens in a new tab. Stored locally.

### 4.4 AI core & audio visualizer

- Canvas/SVG core: concentric tick rings, a slow radar sweep, and a state ring
  (idle / listening / thinking / speaking / error).
- Real audio visualizer: `getUserMedia` mic → `AnalyserNode` → radial spectrum
  mapped onto the core rings; gracefully static when mic is denied.
- Optional synthesized UI blips via WebAudio, off by default with a mute toggle.

### 4.5 MacroDroid webhook (phone automation bridge)

- New widget **모바일 자동화 (MacroDroid)**: the HUD can fire the user's own
  MacroDroid webhook, so a tap or a spoken command can run an Android macro
  (open an app, toggle a setting, send a notification).
- Settings fields (stored in `localStorage` only):
  - **Base URL** of the MacroDroid webhook trigger, e.g.
    `https://trigger.macrodroid.com/<device-id>/`,
  - optional **action name** appended to the base (`.../<device-id>/<action>`),
  - optional extra query parameters as `key=value` lines.
- **The user's own device id is never hardcoded.** The repo ships the field
  empty with a placeholder (`<device-id>`) and a one-paragraph explanation of
  where a user finds their own trigger URL in the MacroDroid app.
- Actions: a row of quick-action buttons (labels editable locally, defaults
  `앱 열어`, `집중 모드`, `모바일 자동화`) plus command-bar / voice intents
  (`앱 열어`, `모바일 자동화`, `자동화 실행 …`).
- Once a Base URL is saved, a bare trigger name typed into the command bar runs
  that trigger without an `자동화 실행` prefix: `open gpt`, `Open GPT`, a saved
  quick-action label or trigger name (case-insensitive), the setting's action
  name, and short imperative Korean forms such as `유튜브 열어`, `지피티 켜줘`,
  `유튜브 실행해`. Built-in HUD commands (`날씨`, `일정`, `전체 정리`, `초기화`),
  questions with `?`, and sentences longer than 40 characters still go to the
  widget or the AI provider.
- Each trigger does a `fetch(url, { method: 'GET', mode: 'cors' })` (POST when
  the action has a body), and every attempt writes one line to the HUD console:
  timestamp, action name, HTTP status or error reason. No silent failures.
- If no webhook is configured, the action opens the settings panel at the
  MacroDroid field instead of failing.
- The webhook URL never leaves the browser except as the request to that URL.

### 4.6 Status / telemetry strip

- Clock, connection state, camera state, provider state, FPS, battery (when the
  Battery API exists). Small, monospaced, tabular.

### 4.7 One-tap mobile deck (v1.4)

- Everything a thumb reaches without scrolling: the fixed deck at the bottom of
  the screen holds a widget dock, a command chip bar, the HUD log and the input
  row, and never covers widget content (its measured height drives `--dock`).
- **Widget dock:** `코어`, `날씨`, `루틴`, `일정`, `자동화`, `런처`, `설정`. One tap focuses
  and opens that widget; the matching button carries `aria-current`.
- **Command chips:** `날씨`, `일정`, `시간표`, `전체 정리`, every saved MacroDroid quick
  action, then the last five typed commands (newest first, case- and
  whitespace-insensitive duplicates removed). A chip runs on one tap without
  using the input. Recent commands are stored in `localStorage`; entries longer
  than 2,000 characters, URLs, and key-like strings are not kept. History clears
  with a settings reset. The chip bar scrolls horizontally and every chip is
  keyboard reachable with an `aria-label`.
- **Voice:** the mic button is 56 px on phones and exposes `aria-pressed` while
  listening. Interim recognition text is previewed in the command bar in a
  distinct style and mirrored in the log; the final transcript runs the command.
- **AI response tools:** copy (clipboard, with a failure message) and Korean TTS
  play/stop. Both are disabled while there is no answer; playback also stops
  when a new command starts.
- **Quick actions:** add, edit and delete from the automation widget with a stable
  id per action (no index slots), a confirmation before deleting, `전송 중…`
  on the running button, and a toast plus `navigator.vibrate(15)` on the result.
  Saved v2 slot data (labels, triggers, POST bodies) migrates in place.
- **Keyboard:** `100dvh` sizing, safe-area inset padding, and a `visualViewport`
  lift so an Android soft keyboard does not cover the input row.
- **Short landscape:** the dock and the chip bar share one row and the log line
  is hidden, keeping the deck near a third of the height.

### 4.8 Connection onboarding, diagnostics, and fallback notices (v1.5)

- **First-run panel** `1분 연결 안내` sits above the widget grid: it is a panel, not
  a widget, so the six-item dock and the saved order do not change. It lists
  three steps (① AI 연결 ② MacroDroid 웹훅 ③ 한 손 조작) with a status badge each
  and a `n/3 연결됨` progress line, collapses by itself on short landscape
  screens, and can be closed for the session or dismissed for good
  (`onboardingDismissed`, cleared by a settings reset). It never blocks the HUD
  behind it. Step ② offers one-tap MacroDroid presets (`open gpt`,
  `유튜브 열어`, `집중 모드`; a label that already exists is disabled, not
  duplicated) and a copy button for the `https://trigger.macrodroid.com/<device-id>/`
  template. The device id stays a placeholder.
- **연결 진단** at the top of the settings card: one row per connection — AI,
  MacroDroid, weather, camera, microphone, speech recognition, TTS, local
  storage — each with a status dot, one line of state, and a one-tap action.
  `연결 테스트` sends one minimal provider request and prints the HTTP status or
  the error reason in that row; `테스트 전송` fires one GET to the first saved
  trigger (then the settings action name, then `ping`) and says to check the
  trigger name when it answers 404. Rows use `aria-live` and every button keeps
  working after a failure.
- **Fallback notice bar** `#notice-bar` above the dock: one persistent message
  with a primary action and a close button, separate from the toast. Camera
  denial or MediaPipe failure offers `다시 시도`, the camera button becomes
  `다시 시도`, and telemetry shows `CAM DENIED`; a microphone or speech failure
  offers `입력창으로`; a webhook failure offers `설정 열기` and focuses the webhook
  field; going offline offers `다시 시도`. While the bar is shown the one-line
  HUD log hides so the same sentence is not printed twice.
- **AI response tools:** `응답 복사` · `요약` · `재실행` · `응답 재생` (TTS) plus an
  `원문` toggle after a summary, and a meta line with the character count and an
  estimated reading time in seconds or minutes. Summary and retry send a second
  request to the same provider and report a failure inside the card, keeping the
  original answer.

### 4.9 Routine: timetable and exam D-day (v1.6)

- Widget **루틴** (dock label `루틴`, card code `ROUTINE`) turns the HUD into a
  school-day instrument: **the only two questions a student asks at 7:50 are
  "what class is now" and "what is coming next".**
- Data is local only (`localStorage.routine`): a display label (`서울고 1학년`),
  up to 12 period start times (`08:50`), five weekday subject rows, and an exam
  list (`title`, `date`, removable `예시` sample). Every shipped sample is
  generic — no real school, class, or exam name may appear in the repo.
- Header panel: today's date and weekday, the live period (`3교시 영어`), the
  start–end window, minutes remaining, the next subject, and a 2px progress
  rule. Before the first period it counts to the start, after the last it names
  the next school day's first period, and on a day without classes it says so.
- Week grid: period number and start time, 월–금 columns, today's column framed
  with hairlines and marked `aria-current="date"`, the live period's row in the
  accent colour. Cells never wrap or push the card wider than the viewport; the
  host scrolls horizontally only if a subject name is unusually long.
- Exam strip: the nearest three exams as `D−n / D-DAY / D+n` chips with the date
  and a manage button per exam (edit, delete). Adding an exam asks for a name and
  date in the same editor the schedule uses.
- `시간표 편집` edits the label, the period times (comma separated, validated as
  `HH:MM`) and the table as one textarea (`월: 국어, 수학` per line) so the mobile
  keyboard opens once, not six times. `예시 복원` returns the widget to the
  generic sample after a confirmation.
- An empty day stays empty; the sample table is only used when no routine has
  been saved yet.

### 4.10 MacroDroid notification bridge (v1.6)

- The automation card carries an **알림 브리지** section: a title field, a body
  field, `알림 보내기`, `매크로 안내`, `안내 복사` and `HUD 링크 복사`.
- Sending performs one GET to `<base>` + `notify` with `title` and `text` query
  parameters (plus any saved query parameters). The phone-side macro is a
  webhook trigger named `notify` with an "알림 표시" action that reads those
  query variables — the guide states this and says the exact variable names are
  listed in the MacroDroid magic-text picker of the installed version.
- Every attempt writes one line to the automation console (`알림 브리지 ·
  HTTP 200`) and reports a failure in the section and the notice bar; a missing
  webhook opens the settings field instead of failing silently.
- `HUD 링크 복사` copies `<origin><path>#open=routine`; MacroDroid's notification
  action can open it so a device notification lands directly on the timetable.
  The HUD reads `open=` from the hash or the query on start and reload.

### 4.11 Permission re-request and gesture calibration (v1.6)

- **Permission path over copy:** when camera or microphone access fails, the HUD
  reads `navigator.permissions` and says which state it is in. A denied camera
  explains that Chrome will not ask again and offers `권한 안내`, a sheet with the
  three real steps for the current platform (Android: address-bar lock icon →
  권한 → 카메라 허용 → 다시 시도; iOS: aA/사이트 설정; desktop: site information
  icon), the current permission state, a `권한 확인` re-read, and `다시 시도`
  which calls `getUserMedia` again from that sheet. The notice bar itself offers
  `다시 시도` when the permission is merely in the `prompt` state.
- **Hand-size normalisation:** every gesture measurement is divided by the palm
  span (wrist→middle knuckle averaged with index→pinky knuckle), so a small hand
  far from the camera and a large hand close to it produce the same numbers.
  Frames whose palm spans less than 3.5% of the frame are ignored and the preview
  says `손을 조금 더 가까이`.
- **Calibration:** while an open hand is visible the HUD samples the resting
  thumb–index ratio (median of the last 10 frames, slowly smoothed) and derives
  the pinch thresholds from it (enter ≈ 0.3 × resting, capped to 0.2–0.5, exit
  1.35 × enter). A pinch must hold for two frames to start a grab, which removes
  the single-frame false grabs that previously dropped widgets.
- The preview shows the calibration progress (`손 크기 보정 중 60%`) with a 2px
  amber rule and switches to `인식 중 · 손 추적` once calibrated. Nothing about the
  camera is sent anywhere; the landmarks stay in the page.

### 4.12 Install, update and cache policy (v1.6, names follow the app version since v1.7)

- **Install:** `beforeinstallprompt` is captured at load. When the browser offers
  an install (or on Android/iOS where a menu install exists) a `설치` control
  appears in the top bar and in `데이터 · 앱`; it either calls the deferred
  `prompt()` or opens a three-step guide for the platform. The control hides when
  the app already runs standalone. `manifest.webmanifest` declares shortcuts for
  루틴 / 날씨 / 일정 (`#open=routine` etc.).
- **Update banner:** the service worker no longer takes over a live tab. A new
  build installs and waits; the HUD detects `registration.waiting` (or an
  `updatefound` worker reaching `installed` under an existing controller) and
  shows `새 버전 <version> 준비됨 · [새로고침] [나중에]` inside the command deck, so
  the bar can never cover widget content. `새로고침` posts `SKIP_WAITING`, reloads
  once the new worker controls the page, and falls back to a plain reload if the
  browser does not answer in 1.6 s. A first install still activates immediately.
- **Cache policy:** two named caches per version. `jarvis-hud-v1.7` holds the app
  shell (precached on install, then stale-while-revalidate per file).
  `jarvis-hud-runtime-v1.7` holds cross-origin answers: Open-Meteo forecasts are
  network-first with the last good answer as the offline fallback, CDN files are
  cache-first. Navigations are network-first with the cached document as the
  fallback; a non-document frame (MediaPipe) never receives `index.html` in its
  place. Activating a version deletes every other `jarvis-hud-*` cache.

### 4.13 JSON backup and restore (v1.6)

- `데이터 · 앱` in the settings card shows the app version and install state and
  offers `JSON 내보내기` / `JSON 가져오기`.
- The export is `{format:"jarvis-hud-backup", formatVersion, app, stateVersion,
  exportedAt, excluded, data}` where `data` holds layout order, collapsed state,
  sound, city, links, events, quick actions, routine and the onboarding flag.
  **The AI provider (API key) and the MacroDroid webhook (device URL) are never
  written to the file** and the panel says so.
- Import accepts files up to 500 KB, rejects anything without the format marker,
  runs the same sanitiser a reload runs, then shows a confirmation listing what
  was found (`일정 n · 링크 n · 빠른 실행 n · 시험 n · 과목 n · 도시`). On confirm every
  widget re-renders from the restored state; a failing `localStorage` write is
  reported instead of silently losing the data.

### 4.14 Self-check (v1.6)

- `자체 검사` at the bottom of the settings card runs an in-app regression pass and
  prints one row per check with a status dot: console errors since load, every
  visible control ≥ 44×44 px, every button has an accessible name,
  `aria-expanded` matches the collapsed state, no horizontal overflow, storage
  writable, the expected `jarvis-hud-v1.7` cache present, a measured frame rate,
  the deck's share of the viewport, the motion preference, the effective
  performance mode, and how many modules loaded.
- The pass runs once by itself after load and on demand; `보고서 복사` copies a
  plain-text report (verdict, label, detail) for a bug report. A failing row is a
  warning, never a blocked action.

### 4.15 Glance strip (v1.7)

- A sticky three-cell strip sits directly under the telemetry row and answers the
  three questions a phone user has before scrolling: **which class is now**, **what
  the weather asks of them**, and **what is next**.
  - 루틴 cell: `지금 · 3교시 수학 · 45분 · 다음 한국사`; before school `곧 · 1교시
    영어 · 08:50 · 50분 후` (a start clock instead of a minute count beyond 90
    minutes), after school `오늘 · 수업 끝 · 다음 목 1교시 …`, on a day without
    classes `오늘 · 수업 없음`.
  - 날씨 cell: `12° 흐림` plus the one advice part that changes a decision
    (`우산 필수`, `우산 확인`, `두꺼운 겉옷`); the condition word is never repeated
    in the detail line, and no forecast shows `— · 불러오는 중`.
  - 일정 cell: the nearest upcoming event with `D−n`/`오늘` and its time; with no
    events the nearest exam with its D-day (opening 루틴); with neither, `없음 ·
    일정 추가`.
- Each cell is a button that opens the widget it summarises; every cell is at
  least 44 px tall, and only the live period is cyan, only a today/next-day item
  is amber.
- It repaints on every store write, every 30 s, when the tab becomes visible, and
  therefore across the day boundary.
- Height: one line per cell in short landscape (45 px), three short lines in
  portrait and on desktop (60 px); its measured height is written to
  `--glance` so `scroll-margin` keeps a focused card's header below the strip.
- The strip is drawn from the same stores as the widgets and never ships sample
  personal data.

### 4.16 Power-saving mode (v1.7)

- `설정 → 화면 · 성능` offers `자동 / 절전 / 최대`; the choice persists and is
  cleared by a settings reset.
- **자동** picks 절전 when the Battery API reports ≤ 20% and not charging, or
  when `navigator.connection.saveData` is on; otherwise 최대.
- **절전** (`data-perf="eco"` on `<html>`): the core visualizer draws at most
  30 fps, paced by a timer instead of a 60 Hz animation frame; with the mic
  visualizer idle it draws nothing and polls once a second, so the frame loop
  stops; the FPS readout shows `—` instead of a token 1 fps. CSS stops the radar
  sweep, reveal transitions, state-ring glow and progress easing.
- **최대** keeps 60 fps and every transition.
- Telemetry gains `PWR MAX|ECO`; an automatic switch says so once in a toast
  (`배터리 12% · 절전 모드로 전환했습니다.`), and the settings line always names
  the effective mode plus `자동 판단` when the setting is 자동.

### 4.17 Pinned command chips (v1.7)

- A user can pin up to six of their own commands. Each chip is
  `{id, label, command}` in `localStorage.presets`, shown **first** in the chip
  bar with a 2 px cyan inset edge so it never reads as a built-in.
- Tap runs the command through the normal command path (built-in intent,
  MacroDroid trigger or AI question). Long-press, right-click or the keyboard
  menu key opens a sheet: `이름·명령 수정`, `앞으로`, `뒤로`, `삭제`.
- `고정 추가` is the last chip and opens the same editor, prefilled from the
  command input; long-pressing any other chip offers `이 명령을 고정` prefilled
  with that chip's command. The onboarding step ③ and `도움말` both mention the
  long-press.
- Limits and hygiene: label ≤ 14 characters, command ≤ 200, at most six,
  duplicates (case/space-insensitive) refused, URLs and anything key-shaped
  refused; the list is sanitised on load and on import. The backup carries the
  pins; the AI provider key and webhook URL still never leave the device.

## 5. AI provider settings + one-click `#` connect

- Settings panel with provider select: **OpenRouter / OmniRoute (custom base URL
  + model)**, **OpenAI**, **Google Gemini**.
- Fields: API key, base URL (OpenRouter/OmniRoute/custom), model. Defaults:
  - OpenRouter: `https://openrouter.ai/api/v1`, model `openrouter/auto`
  - OpenAI: `https://api.openai.com/v1`, model `gpt-4o-mini`
  - Gemini: `https://generativelanguage.googleapis.com/v1beta`, model
    `gemini-2.0-flash`
- Key stored in `localStorage` only, never sent anywhere except the chosen
  provider's endpoint. A "연결 테스트" button performs a minimal request and
  reports success/failure with the HTTP status.
- **One-click auto-connect via URL hash**: opening
  `.../#provider=openai&key=YOUR_API_KEY&model=gpt-4o-mini&baseUrl=https://...`
  immediately parses the hash, saves to `localStorage`, calls
  `history.replaceState(null, '', location.pathname + location.search)` to strip
  it from the address bar, and shows a "연결 완료" toast naming the provider.
  Unknown/invalid parameters are ignored safely and reported in the toast.
- Requests: OpenAI-compatible `/chat/completions` for OpenAI and
  OpenRouter/OmniRoute; Gemini `:generateContent`. Streaming is optional; if
  added it must degrade to a single response.
- All AI answers appear in a HUD response panel with the provider name; errors
  show the real reason (401, 429, CORS) in plain Korean.

## 6. Structure

```
index.html
assets/css/base.css        tokens, reset, typography
assets/css/hud.css         grid, panels, widgets, motion
assets/js/app.js           bootstrap, layout, event bus
assets/js/state.js         persistent state (localStorage schema + migration)
assets/js/widgets/*.js     weather, schedule, launcher, core, telemetry, macrodroid
assets/js/input/touch.js   drag, collapse, context sheet
assets/js/input/gesture.js MediaPipe Hands pipeline
assets/js/input/voice.js   Web Speech + command parser
assets/js/ai/providers.js  OpenAI / OpenRouter / Gemini adapters
assets/js/ai/hashconnect.js #hash parser + auto-connect
assets/js/audio.js         analyser + optional blips
README.md                  what it is, how to run, how to connect a provider via #hash
```

## 7. Acceptance checklist

1. Loads on a phone browser with no console errors; layout correct in portrait
   and landscape; safe-area insets respected.
2. Camera off: drag, collapse, reorder, tidy, swipe, command bar — all work, and
   survive reload.
3. Camera on: palm opens a widget, pinch drags a widget, swipe pages; denial and
   load failure both handled.
4. Voice button requests mic; typed `날씨` / `일정` / `전체 정리` / `초기화` all act.
5. Weather loads real data for the default location and after changing city.
6. Schedule add/edit/delete persists; D-day correct across month boundaries.
7. Launcher opens links in a new tab and can be edited.
8. `#provider=...&key=...` connect strips the hash, persists, toasts, and the
   AI panel answers with the selected provider (verified with a mock/echo test;
   no real key in the repo).
9. `grep -rniE "s[k]-|api[_-]?key *= *['\"][A-Za-z0-9]|Beare[r] [A-Za-z0-9]{8,}"` over
   the tracked files returns nothing.
10. No personal data (name, school, address, real events) in files or commits.
11. Lighthouse: Performance ≥ 85 mobile, Accessibility ≥ 90, Best Practices ≥ 90.
12. `README.md` explains the hash connect format in one copy-paste example with a
    placeholder key.
13. MacroDroid: with no webhook saved, the action opens settings; with a saved
    URL, the request fires and a console line records the status. No device id
    in the repo (`grep -rn "trigger.macrodroid.com"` shows only the placeholder
    and documentation).
14. v1.4 one-tap deck: a chip runs a built-in command and a MacroDroid action in
    one tap; recent commands survive reload (max five, deduplicated); the dock
    opens all six widgets with `aria-current` on the focused one; a quick action
    can be added, called and deleted, with delete confirmed and v2 data migrated;
    copy and TTS stay disabled without an answer; at 390×844 the deck stays under
    a third of the screen and widget content is never covered; `sw.js` cache name
    is `jarvis-hud-v1.4`; console errors 0.
15. v1.5 onboarding and diagnostics: the 1분 연결 안내 panel shows 0/3 on a fresh
    profile, counts a saved provider and webhook, marks step ③ after the dock is
    used, keeps `다시 보지 않기` across reloads, and returns after a reset; the
    연결 진단 rows report AI, MacroDroid, weather, media permissions and storage
    with working one-tap tests (HTTP status shown in the row); a denied camera or
    unavailable speech shows the notice bar with `다시 시도` / `입력창으로`, and a
    404 webhook test shows `설정 열기`; the response card offers copy, summary,
    retry and TTS with the original restored by `원문`; every visible button is at
    least 44×44 px at 390×844, 844×390 and 1280×800; `sw.js` cache name is
    `jarvis-hud-v1.5`; console errors 0.
16. v1.6 routine: the sample week renders with exactly one `is-today` column and
    an `aria-current="date"` header; with a stubbed clock the panel reports the
    live period before/during/after school and the next school day on a weekend;
    editing label, period times and table persists across reload; adding and
    deleting an exam updates the strip; `예시 복원` restores the generic sample; a
    day missing from the data stays empty (no sample subjects leak in); a v1.5
    state migrates with routine inserted after weather and its events, provider
    and collapsed flags intact; `sw.js` cache name is `jarvis-hud-v1.6`; console
    errors 0.
17. v1.6 weather advice: a dry 6 °C forecast yields a garment line, a 78% rain
    forecast yields `우산 필수` with `data-tone="alert"`, snow yields
    `눈 가능 · 미끄럼 주의`, and no fixture produces `undefined` or raw JSON.
18. v1.6 permissions and gestures: a denied camera shows the platform steps (lock
    icon on Android), the guide re-reads the permission state, `다시 시도` calls
    `getUserMedia` again, and a prompt-state denial offers `다시 시도` in the notice
    bar; an unsupported speech API still offers `입력창으로`; the gesture module
    ignores a hand below 3.5% palm span, needs two pinch frames before a grab,
    completes calibration after eight open frames, reports progress, and still
    swipes with an open palm.
19. v1.6 install and update: with an installed waiting worker the bar reads
    `새 버전 1.6 준비됨`, `새로고침` posts `SKIP_WAITING` and the page reloads under
    the new worker, `나중에` hides it; a first install still activates at once; the
    install control is hidden without a prompt on desktop, appears and calls
    `prompt()` when the event fires, and hides when standalone; the manifest
    shortcuts open 루틴 / 날씨 / 일정; the runtime cache exists after a controlled
    load.
20. v1.6 data and self check: the export file carries the backup marker, the
    event/link counts, and no provider key or webhook URL; importing it replaces
    city, events and layout and re-renders every widget; a foreign JSON file is
    refused with a readable message; the self check lists every row, reports 0
    console errors, no control below 44 px, no horizontal overflow, and copies a
    text report; all three viewports stay overflow-free with the deck under 150 px
    in landscape.
21. v1.7 glance strip: the strip shows the live period, the weather advice and
    the nearest event on a fresh load and after a schedule edit; the exam
    fallback opens 루틴 and the empty state reads `없음 · 일정 추가`; tapping a cell
    opens its widget; the strip stays at the top while scrolling and a focused
    card header is never hidden beneath it; each cell is ≥ 44 px and the strip is
    about 60 px in portrait and 45 px in short landscape; console errors 0.
22. v1.7 power saving: `절전` sets `data-perf="eco"`, `PWR ECO`, no radar
    animation, no idle animation frames (≤ 3 per second), and `—` for FPS; a
    12% battery with the charger off switches 자동 to eco and says so once; the
    choice survives a reload; `최대` restores the sweep; the self check lists
    `성능 모드`.
23. v1.7 pinned chips: a chip can be added, renamed, reordered and deleted from
    its long-press sheet; a duplicate command and a seventh pin are refused with a
    readable message; pins survive reload, are counted in the backup and restored
    by it; a tap runs the command; `sw.js` cache name is `jarvis-hud-v1.7`;
    console errors 0.
