# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Kayfabe** — a choice-driven wrestling RPG (fictional "Apex Wrestling" promotion). A branching narrative where relationships with the roster accumulate `heat` (rivalry) and `trust` (alliance), gating which storylines unlock. Matches are played as a real-time 90s-arcade fighter. Single-player, fully client-side, no backend.

## Commands

```bash
npm run dev         # Vite dev server at http://localhost:5173 (HMR)
npm run build       # tsc -b (typecheck via project refs) then vite build → dist/
npm run preview     # serve the production build at http://localhost:4173
npm test            # vitest run (one-shot)
npm run test:watch  # vitest in watch mode
npm run typecheck   # tsc -b --noEmit

# Run a single test file or filter by name:
npx vitest run src/engine/arcade.test.ts
npx vitest run -t "finisher"
```

TypeScript is **strict**, including `noUncheckedIndexedAccess` and `noUnusedLocals`. Note that `noUncheckedIndexedAccess` makes both indexed *and dotted* access on an index-signature type return `T | undefined` — define lookup tables as plain object literals (concrete keys) rather than `Record<string, X>` when you need dotted access without `!`.

## Core architecture: content is data, engine is code

This is the single most important rule. **The engine never hardcodes story.** Chapters, scenes, choices, characters, matches, and entrance themes are declared as typed data in `src/content/`; the engine in `src/engine/` reads that data and renders it. Adding a Chapter 4 should mean writing a new content file and registering it — **zero engine changes**.

### Engine (`src/engine/`) — pure logic, all unit-tested
- `types.ts` — all shared types. `GameState` is the authoritative save shape (see `save.ts`).
- `store.ts` — the **single Zustand store**: game state, screen routing (`title|creator|scene|match|summary`), and the active match. The `advance(set, get, baseGame, sceneId)` helper is the spine of scene flow: it enters a scene, applies its `onEnter` effects (guarded against re-application via an `__entered_<id>` flag), autosaves, and decides whether to launch a match or show a scene/summary. `choose()` applies a choice's effects then advances; `finishMatch(outcome)` is the seam the real-time match calls on KO to route via `onMatchWin`/`onMatchLoss`.
- `effects.ts` / `conditions.ts` — declarative, **pure** functions. `Effect` is a discriminated union (`adjustHeat`, `adjustTrust`, `adjustRep`, `setFlag`, `adjustStat`); `applyEffect` returns new state and never mutates. Conditions are composable builders (`statAtLeast`, `heatAtLeast`, `flagIsTrue`, `all`/`any`/`not`) — a choice's `condition` is just `(state) => boolean`.
- `relationships.ts` — heat/trust/tier/alignment helpers. Heat tiers and `getAlignment` (face vs heel = which rep is higher) are derived here, never stored.
- `save.ts` — versioned localStorage persistence (`SAVE_VERSION`, key `apex_save_v1`, plus 3 manual slots). All reads are wrapped so a corrupt/absent save degrades to a fresh game. `migrate()` is the forward-compat hook — add a migration step when bumping `SAVE_VERSION` so old saves don't brick.
- `match.ts` — the original **turn-based** resolution (`resolveTurn`, damage scaling by STR/TEC/CHA). The UI no longer uses turn-based combat, but this module is **still load-bearing**: the arcade reuses its damage-scaling functions, and `content.test.ts` uses `resolveTurn` as a deterministic headless simulator for the divergence test. Don't delete it.
- `arcade.ts` — the **real-time arcade fighter** (what actually plays). Pure, `dt`-stepped, RNG-injected (`stepArcade(prev, input, dt, rng)` returns `{ state, events }` and never mutates `prev`). Models entrances → countdown → fight, movement, jump (gravity; airborne dodges grounded attacks), block, four attacks (punch/kick/grapple/finisher), and the opponent AI. `skipEntrance()` exists for tests.
- `audio.ts` — **synthesized** Web Audio SFX and `playSequence()` for entrance themes. No audio asset files — everything is generated, keeping the game fully offline. Lazily unlocks the AudioContext on first gesture; honors a persisted mute pref and no-ops when muted/unavailable.

### Content (`src/content/`) — the story, as data
- `index.ts` — assembles all chapters into the `content` registry the engine imports. `validateContent()` checks every `next`/`onMatchWin`/`onMatchLoss` target resolves and every match opponent exists; `App.tsx` runs it in dev and logs dangling links.
- `chapter1.ts`–`chapter3.ts` — `Scene[]`. A scene has either `choices` or a `match` (+ `onMatchWin`/`onMatchLoss` routing). `body` may be a `(state) => string` for state-reactive prose. **Every chapter must visibly react to prior state** (heat/trust/flags) — two opposing playthroughs must diverge (enforced by `content.test.ts`).
- `characters.ts` — the 5-person roster. `combatant: false` marks non-fighters (the promoter, Calloway).
- `archetypes.ts` — the four player archetypes and their base stats.
- `themes.ts` — per-character entrance themes as note sequences fed to `audio.playSequence`.

### UI (`src/components/`) — thin views over the store
React + CSS Modules (`ui.module.css`, shared). Components select state from `useGame` and render; they hold no game logic. `App.tsx` switches on `screen`. `ArcadeMatchView.tsx` is the exception in scale: it runs its own `requestAnimationFrame` loop driving `stepArcade`, reads keyboard/touch input into refs, plays SFX from the returned `events`, and calls `finishMatch` on KO. Arcade controls: ←→ move, ↑ jump, ↓ block, J punch, K kick, L grapple, Space finisher.

## Conventions
- Engine logic stays **pure and tested** (effects, conditions, match/arcade resolution, save migration). Tests live beside the code (`*.test.ts`, jsdom environment).
- New narrative content = new/edited files in `src/content/` only. Reach into `src/engine/` only to add a genuinely new *mechanic* (e.g. a new `Effect` variant — add it to the union in `types.ts` and the `switch` in `effects.ts`, which is exhaustiveness-checked).
- All match outcomes must route back into the story through `store.finishMatch` so heat/trust/rep effects and scene transitions stay centralized.
