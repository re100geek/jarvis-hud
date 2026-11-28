# AGENTS.md

Operating rules for any AI agent working in this repository.

## Project

`jarvis-hud` — a zero-build, static, single-page holographic HUD web app
(touch + camera gestures + voice commands + live widgets), served by GitHub
Pages at `https://re100geek.github.io/jarvis-hud/`.

`PRD.md` is the source of truth for scope and acceptance. Read it before
changing behavior.

## Non-negotiables

1. **Static only.** Repo root is the site. No build step, no bundler, no
   `package.json` dependency graph, no server code. ES modules loaded by
   `index.html` directly.
2. **No secrets in the repo, ever.** No API keys, no tokens, no `.env`, no
   example key that looks real. Provider keys are entered by the user and stored
   in `localStorage` only.
3. **No personal data.** No real names, school names, addresses, phone numbers,
   or real calendar content in code, sample data, comments, commit messages, or
   screenshots. Sample events must be obviously generic and removable.
4. **Commit identity** is `re100geek <re100geek@users.noreply.github.com>`.
   Do not add co-author trailers with any other address.
5. **Everything degrades.** No camera, no mic, no speech API, no network, no AI
   provider must all leave a usable app with a clear state message.
6. **Design quality bar.** Follow the eight visual principles in `PRD.md` §1.
   If a change adds a glow, gradient, emoji icon, or looping animation that does
   not encode state, it is wrong.

## Workflow

- Work on a branch, open a pull request against `main`, and keep commits small
  and described in plain English (Korean is fine for user-facing copy).
- Before proposing a PR, self-check every item in `PRD.md` §7 and fix what
  fails. State in the PR body which items you verified and how.
- Keep `README.md` current: what it is, how to open it, how the `#hash`
  auto-connect works (with a placeholder key), how to change the default city.
- Test at 360×640, 390×844, 768×1024, 1280×800 and 1920×1080, and with the
  camera both off and on.
- Accessibility: keyboard reachable controls, visible focus, `aria-label` on
  icon-only buttons, `prefers-reduced-motion` respected.
- Performance: no work in `requestAnimationFrame` that is not drawing; throttle
  resize and pointer handlers; keep the JS bundle-free but split files.

## Definition of done

- `index.html` opens from the repo root and works with no console errors.
- All twelve acceptance checks in `PRD.md` §7 pass, or the failing ones are
  explained in the PR body with evidence.
- No secret or personal-data matches in `git log -p` or tracked files.
