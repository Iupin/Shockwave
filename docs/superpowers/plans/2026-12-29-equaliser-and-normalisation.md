# Equaliser and Loudness Normalisation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a 10-band curve equaliser in Settings and loudness normalisation (measure once with ffmpeg, correct at playback) to the Shockwave desktop app, then prepare the combined 1.7.0 release.

**Architecture:** The existing audio element feeds a Web Audio graph (gain → 10 biquads → limiter) owned by the playback hook. The main process measures each track's loudness with the bundled ffmpeg `ebur128` filter, stores it on the track in `library.json`, and works through unmeasured tracks in a background queue. Pure logic (gain maths, ffmpeg output parsing, queue ordering, equaliser model) lives in small modules with unit tests.

**Tech Stack:** Electron 34, React 18 + TypeScript, Web Audio API, bundled ffmpeg, plain CSS, esbuild + `node:test`. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-29-equaliser-and-normalisation-design.md`

## Global Constraints

- No new npm dependencies.
- Audio files are never modified.
- No changes under `android app/`, to `src/main/sync.ts`, `src/main/sync-reader.ts`, or the sync protocol.
- `AppSettings` (`src/shared/types.ts`) gets no new fields. Equaliser and normalisation preferences live in `localStorage`. `Track` gains one optional field, `loudness`.
- Playback rules (queue, shuffle, repeat, seek, volume, Discord presence) do not change. If the audio graph cannot be created, playback works exactly as before.
- Normalisation target −14 LUFS; true-peak ceiling −1 dBTP; correction clamped to −18…+12 dB. Equaliser bands 31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000 Hz, each ±12 dB.
- Renderer rules: no literal colours outside `src/renderer/src/styles/theme.css`; `backdrop-filter` only on panels, menus and modals; `App.tsx` under 450 lines; files under `components/` and `views/` under 350.
- Modules imported by unit tests use relative imports only (`import type` for types); the test bundler has no path aliases.
- Code style: no semicolons, single quotes, 2-space indent, explicit return types, no comments unless something is non-obvious.
- Commit after each task. Do not push, tag or publish.

## Review Focus

1. A song whose measurement arrives while it is playing: loudness must not jump mid-song; the correction applies from its next start (Task 3 test on `gainForStart`).
2. ffmpeg output for silent or near-silent files (`I: -inf LUFS`, `-70.0`) and for files ffmpeg cannot read: no NaN or infinite gain, track marked failed, queue continues (Task 2 tests).
3. A boosted loud song: correction is capped by true peak and by the clamp, and never produces a positive gain that pushes peak above −1 dBTP (Task 1 tests).
4. Corrupt or out-of-range equaliser data in `localStorage` (wrong band count, strings, ±100 dB): falls back to Flat/on or clamps, never throws (Task 1 tests).
5. A library change while the queue runs (track deleted, file replaced, new import): the queue skips missing tracks, does not write loudness onto a replaced file's new entry, and does not lose other fields written meanwhile (Task 2 tests on `applyResults`).

---

## File Structure

```
src/shared/types.ts                         modify: TrackLoudness, Track.loudness, LoudnessProgress
src/renderer/src/audio/gain.ts              new: correction maths (pure)
src/renderer/src/audio/eq.ts                new: bands, presets, validation, storage (pure)
src/renderer/src/audio/chain.ts             new: Web Audio graph around the audio element
src/renderer/src/audio/useAudioPrefs.ts     new: equaliser + normalisation prefs in localStorage
src/renderer/src/components/Equaliser.tsx   new: curve editor
src/renderer/src/components/LoudnessBadge.tsx new: top-bar progress indicator
src/main/loudness.ts                        new: ebur128 parsing, measuring one file
src/main/loudness-queue.ts                  new: background queue (pure logic + runner)
src/main/library.ts, importer.ts, index.ts  modify: store results, measure imports, IPC
src/preload/index.ts                        modify: onLoudnessProgress, prioritiseLoudness
tests/gain.test.ts, eq.test.ts, loudness.test.ts, loudnessQueue.test.ts   new
```

---

### Task 1: Pure audio logic (gain maths and equaliser model)

**Files:**
- Create: `src/renderer/src/audio/gain.ts`, `src/renderer/src/audio/eq.ts`
- Modify: `src/shared/types.ts`
- Test: `tests/gain.test.ts`, `tests/eq.test.ts`

**Interfaces:**
- Produces:

```ts
// src/shared/types.ts
export type TrackLoudness = { lufs: number; peak: number } | { failed: true }
// Track gains: loudness?: TrackLoudness
export interface LoudnessProgress { done: number; total: number; running: boolean; available: boolean }

// audio/gain.ts
export const TARGET_LUFS = -14
export const PEAK_CEILING_DB = -1
export const MIN_GAIN_DB = -18
export const MAX_GAIN_DB = 12
export function correctionDb(loudness: TrackLoudness | undefined): number   // 0 when undefined, failed, or non-finite
export function dbToLinear(db: number): number
export function gainForStart(enabled: boolean, loudness: TrackLoudness | undefined): number  // linear; 1 when disabled

// audio/eq.ts
export const EQ_FREQUENCIES: readonly number[]   // the ten from Global Constraints
export const EQ_RANGE_DB = 12
export interface EqState { enabled: boolean; gains: number[] }   // gains.length === 10
export interface EqPreset { id: string; label: string; gains: number[] }
export const EQ_PRESETS: readonly EqPreset[]     // ids: flat, bass, treble, vocal, rock, electronic, acoustic
export const FLAT: EqState                       // enabled true, all 0
export function clampGain(db: number): number    // to ±12, rounded to 0.5; non-finite → 0
export function normaliseEq(value: unknown): EqState   // anything invalid → FLAT; valid gains clamped
export function presetIdFor(gains: number[]): string   // matching preset id, or 'custom'
export function loadEq(storage: StorageLike): EqState          // key 'shockwave.eq'
export function saveEq(storage: StorageLike, state: EqState): void
export function loadNormalise(storage: StorageLike): boolean   // key 'shockwave.normalise'; default true
export function saveNormalise(storage: StorageLike, on: boolean): void
```

  `StorageLike` is imported as a type from `../sorting`.

- [ ] **Step 1: Write failing tests.** `tests/gain.test.ts`:
  - `correctionDb({ lufs: -20, peak: -10 })` is `6`; `{ lufs: -8, peak: -0.5 }` is `-6`.
  - Peak cap: `{ lufs: -24, peak: -3 }` is `2` (would be 10; peak −3 + 2 = −1).
  - Peak already above the ceiling with a quiet song: `{ lufs: -20, peak: 0 }` is `-1` (never a boost that leaves peak above −1; the result is `min(target − lufs, ceiling − peak)`).
  - Clamps: `{ lufs: -40, peak: -30 }` is `12`; `{ lufs: 10, peak: 0 }` is `-18`.
  - `undefined`, `{ failed: true }`, `{ lufs: NaN, peak: 0 }`, `{ lufs: -Infinity, peak: -Infinity }` are all `0`.
  - `dbToLinear(0)` is `1`; `dbToLinear(6)` is within 0.001 of `1.9953`.
  - `gainForStart(false, { lufs: -20, peak: -10 })` is `1`; with `true` it equals `dbToLinear(6)`.

  `tests/eq.test.ts`:
  - `EQ_FREQUENCIES` deep-equals the ten values; every preset has 10 gains within ±12; the `flat` preset is all zeros.
  - `clampGain(20)` is 12, `clampGain(-20)` is −12, `clampGain(3.3)` is 3.5, `clampGain(NaN)` is 0.
  - `normaliseEq` returns `FLAT` for `null`, a string, `{}`, `{ enabled: true, gains: [1, 2] }`, `{ enabled: true, gains: Array(10).fill('x') }`; clamps `{ enabled: false, gains: Array(10).fill(100) }` to twelves and keeps `enabled: false`.
  - `presetIdFor` returns the id for each preset's gains and `'custom'` for an edited curve.
  - `loadEq`/`saveEq` round-trip; `loadEq` returns `FLAT` for missing, non-JSON and throwing storage; `saveEq` does not throw when storage throws. Same for `loadNormalise` (default `true`) / `saveNormalise`.
- [ ] **Step 2:** `npm test` → FAIL (modules not found).
- [ ] **Step 3:** Implement. Presets are gentle (no band beyond ±6 dB).
- [ ] **Step 4:** `npm test` and `npm run typecheck` → PASS.
- [ ] **Step 5:** Commit: `feat: audio gain maths and equaliser model`.

---

### Task 2: Loudness measurement in the main process

**Files:**
- Create: `src/main/loudness.ts`, `src/main/loudness-queue.ts`
- Modify: `src/main/library.ts`, `src/main/importer.ts`, `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/src/env.d.ts` if the API type lives there
- Test: `tests/loudness.test.ts`, `tests/loudnessQueue.test.ts`

**Interfaces:**
- Consumes: `TrackLoudness`, `LoudnessProgress`, `Track.loudness` (Task 1).
- Produces:

```ts
// src/main/loudness.ts  (no Electron imports; testable)
export function parseEbur128(stderr: string): TrackLoudness     // reads the final "Summary:" block: "I: <n> LUFS" and "Peak: <n> dBFS"
export function measureFile(ffmpeg: string, file: string, signal?: AbortSignal): Promise<TrackLoudness>
// spawns: ffmpeg -hide_banner -nostats -i <file> -map 0:a:0 -af ebur128=peak=true -f null -
// rejects only when ffmpeg cannot be spawned; a non-zero exit or unparseable output resolves { failed: true }

// src/main/loudness-queue.ts  (no Electron imports; testable)
export interface QueueDeps {
  listTracks(): Track[]                                   // current library
  pathFor(track: Track): string | null                    // null when the file is missing
  measure(file: string, signal: AbortSignal): Promise<TrackLoudness>
  applyResults(results: Array<{ id: string; size: number; mtimeMs: number; loudness: TrackLoudness }>): void
  onProgress(progress: LoudnessProgress): void
}
export interface LoudnessQueue {
  start(): void            // idempotent
  refresh(): void          // re-read the library (after import, scan, delete)
  prioritise(ids: string[]): void
  stop(): Promise<void>    // aborts running measurements, flushes pending results
}
export function pendingOrder(tracks: Track[], priority: string[]): Track[]   // unmeasured only; priority ids first, in the given order, then library order
export function createLoudnessQueue(deps: QueueDeps, options?: { concurrency?: number; batchSize?: number }): LoudnessQueue
// defaults: concurrency 2, batchSize 5

// src/main/library.ts
export function applyLoudness(layout: RepositoryLayout, results: Array<{ id: string; size: number; mtimeMs: number; loudness: TrackLoudness }>): Track[]
// reloads the library, sets loudness only where id, size and mtimeMs all still match, saves, returns the new list

// preload: window.shockwave
onLoudnessProgress(callback: (progress: LoudnessProgress) => void): () => void
prioritiseLoudness(ids: string[]): Promise<void>
getLoudnessProgress(): Promise<LoudnessProgress>
```

- [ ] **Step 1: Write failing tests.** `tests/loudness.test.ts`, using literal ffmpeg output samples:
  - A normal summary (`I:         -9.8 LUFS` … `Peak:       0.3 dBFS`) → `{ lufs: -9.8, peak: 0.3 }`.
  - Output with many per-frame lines before the summary uses the summary values, not a frame's.
  - Silence (`I: -inf LUFS`, `Peak: -inf dBFS`), `I: -70.0 LUFS`, empty string, and output with no summary → `{ failed: true }`.
  - Windows line endings parse the same.

  `tests/loudnessQueue.test.ts`, with fake deps and a controllable `measure`:
  - `pendingOrder` excludes tracks that have `loudness` (measured or failed), puts priority ids first in the given order, ignores unknown ids, keeps library order for the rest.
  - The queue never runs more than `concurrency` measurements at once.
  - Results reach `applyResults` in batches of `batchSize`, and a final partial batch is flushed when the queue drains and on `stop()`.
  - A track whose `pathFor` is `null` is skipped without being marked failed; a `measure` that resolves `{ failed: true }` is recorded as failed; a `measure` that rejects stops the queue and reports `available: false` (ffmpeg missing).
  - `prioritise` during a run makes those ids next.
  - `refresh()` after a track is removed from `listTracks()` drops it from the queue; a newly listed unmeasured track is added.
  - `onProgress` reports `done`/`total` that only count this run's work and ends with `running: false`.
  - `stop()` aborts in-flight measurements (their signal is aborted) and resolves.
  - A test of `applyLoudness`-style matching through the fake: a result whose `size` or `mtimeMs` no longer matches the library entry is not applied. (Test `applyLoudness` itself against a temporary directory if `library.ts` can be imported without Electron; otherwise extract the matching into a pure helper in `loudness-queue.ts` and test that.)
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement `loudness.ts` and `loudness-queue.ts`. Run ffmpeg with `windowsHide: true` and below-normal priority (`os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL)`, ignoring errors).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Wire into the app.**
  - `library.ts`: add `applyLoudness`. Confirm that `scanLibrary` keeps `loudness` for unchanged files (it reuses the previous entry) and drops it for changed files (it builds a fresh entry); adjust if not.
  - `index.ts`: create one queue after the repository layout is known (and recreate it when the repository changes); deps use `loadLibrary`, `resolveTrackPath` + `existsSync`, `measureFile(ffmpegBinary(), …)`, `applyLoudness` followed by `refreshRenderer()`, and `send('loudness-progress', …)`. Start it after the first `buildState()` so it does not delay the window. Call `refresh()` after imports, scans and deletes. `app.on('before-quit')` awaits `stop()`. Add the three IPC handlers. If the bundled ffmpeg is missing (`ffmpegDir()` is null), do not start the queue and report `available: false`.
  - `importer.ts`: nothing blocks on measuring; imports finish as today and the queue picks the new track up via `refresh()`, with the new track's id prioritised.
  - `preload/index.ts` and the renderer API type: expose the three functions.
- [ ] **Step 6: Verify against real files** from a script in the scratchpad (not the repo): generate two short test tones with the bundled ffmpeg (`-f lavfi -i sine=frequency=440:duration=5` at `volume=0.05` and `volume=0.9`), run `measureFile` on each, and confirm the loud one measures roughly 25 LU above the quiet one and both parse. Then run the built app against a COPY of a few files in a scratch repository folder (see the dispatch notes for how) and confirm `library.json` gains `loudness` for each and that progress events arrive.
- [ ] **Step 7:** `npm run typecheck && npm test`. Commit: `feat: measure track loudness in the background`.

---

### Task 3: Audio chain and playback integration

**Files:**
- Create: `src/renderer/src/audio/chain.ts`, `src/renderer/src/audio/useAudioPrefs.ts`
- Modify: `src/renderer/src/playback/usePlayback.ts`, `src/renderer/src/App.tsx`

**Interfaces:**
- Consumes: Task 1 (`gainForStart`, `EqState`, `EQ_FREQUENCIES`, `loadEq`, `saveEq`, `loadNormalise`, `saveNormalise`); `window.shockwave.prioritiseLoudness` (Task 2).
- Produces:

```ts
// audio/chain.ts
export interface AudioChain {
  readonly available: boolean
  resume(): void                               // call on play; resumes a suspended context
  setTrackGain(linear: number): void           // 30 ms ramp
  setEq(state: EqState): void                  // disabled → all bands 0 dB; 30 ms ramps
  frequencyResponse(frequencies: Float32Array): Float32Array   // combined magnitude in dB, from the live filters
  dispose(): void
}
export function createAudioChain(audio: HTMLAudioElement): AudioChain
// source → GainNode → 10 BiquadFilterNodes (lowshelf, 8 peaking with Q 1.41, highshelf) → DynamicsCompressorNode (threshold −1, knee 0, ratio 20, attack 0.003, release 0.25) → destination
// any failure during construction returns { available: false, … no-ops } and leaves the element playing directly

// audio/useAudioPrefs.ts
export interface AudioPrefs {
  eq: EqState
  normalise: boolean
  setEq(next: EqState): void
  setNormalise(on: boolean): void
}
export function useAudioPrefs(): AudioPrefs       // state + localStorage persistence

// usePlayback gains a third parameter and two members
export function usePlayback(settings: AppSettings, tracks: Track[], audio: { eq: EqState; normalise: boolean }): Playback
// Playback gains: audioAvailable: boolean; frequencyResponse(frequencies: Float32Array): Float32Array
```

- The audio element gets `crossOrigin = 'anonymous'` before its first `src` is set (required for a media element to feed Web Audio from another origin).
- Track gain rule: whenever a song starts (the same places `audio.src` is assigned, including repeat-one restarts), call `chain.setTrackGain(gainForStart(normalise, track.loudness))` using the track object from the latest library state. Do not change the gain when `tracks` updates mid-song. Toggling `normalise` applies immediately to the current song.
- When the queue or current track changes, call `prioritiseLoudness` with the current and next few (up to 5) queued ids that have no `loudness`.

- [ ] **Step 1:** Implement `chain.ts` and `useAudioPrefs.ts`.
- [ ] **Step 2:** Integrate into `usePlayback` and `App.tsx` (pass prefs in; keep `App.tsx` under 450 lines).
- [ ] **Step 3: Verify in the mocked harness and the real app** (see dispatch notes): sound is produced (attach an `AnalyserNode` in the verification script, or read the chain's nodes, and confirm non-zero signal while playing); with normalisation off and a flat equaliser the output level equals the element's direct level within 0.5 dB; a quiet and a loud test tone come out within 1 dB of each other with normalisation on; setting one band to +12 raises a tone at that frequency by roughly 12 dB and a tone three octaves away by under 2 dB; a full-scale tone with +12 dB applied does not exceed 0 dBFS at the output; seeking, next/previous, repeat-one, shuffle and volume behave as before; if `AudioContext` is stubbed to throw, playback still works and `audioAvailable` is false.
- [ ] **Step 4:** Verify playback through the chain in a packaged (unpacked) build produced outside `release/`.
- [ ] **Step 5:** `npm run typecheck && npm test`. Commit: `feat: audio chain with normalisation gain and equaliser filters`.

---

### Task 4: Settings UI — equaliser editor, normalisation switch, progress

**Files:**
- Create: `src/renderer/src/components/Equaliser.tsx`, `src/renderer/src/components/LoudnessBadge.tsx`
- Modify: `src/renderer/src/components/SettingsModal.tsx`, `src/renderer/src/components/TopBar.tsx`, `src/renderer/src/App.tsx`, `src/renderer/src/styles/modals.css`, `src/renderer/src/styles/chrome.css`, `src/renderer/src/styles/theme.css` if a new token is needed
- Test: `tests/eq.test.ts` (extend)

**Interfaces:**
- Consumes: `AudioPrefs` and `Playback.frequencyResponse`, `Playback.audioAvailable` (Task 3); `EQ_FREQUENCIES`, `EQ_PRESETS`, `presetIdFor`, `clampGain`, `EQ_RANGE_DB` (Task 1); `onLoudnessProgress`, `getLoudnessProgress` (Task 2).
- Produces (add to `audio/eq.ts`, tested):

```ts
export function xForFrequency(hz: number, width: number): number     // log scale, 20 Hz at 0, 20 kHz at width
export function yForGain(db: number, height: number): number         // +12 at top padding, −12 at bottom; linear
export function gainForY(y: number, height: number): number          // inverse, clamped and rounded via clampGain
```

- Settings layout: the modal becomes wider for an "Audio" section above the existing rows, containing (1) "Normalise volume" switch with one line of help ("Plays every song at the same loudness. Your files are not changed.") and, while measuring, "Analysing loudness 12 / 42"; (2) the equaliser: on/off switch, preset menu (reuse `OptionMenu`), Reset button, and the curve.
- Curve: SVG, about 560×220, grid lines at 0 dB and ±6/±12, frequency labels under each band, the response line drawn from `frequencyResponse` sampled at 128 log-spaced frequencies and refreshed when gains change, ten draggable handles. Pointer capture while dragging; vertical movement only. Each handle is a focusable `role="slider"` with `aria-valuemin/max/now` and `aria-label` ("125 hertz"); Up/Down change by 1 dB, Shift+Up/Down by 0.5, Home/End to ±12, Delete or double-click resets the band to 0. The line and handles use `--accent`; when the equaliser is off the curve is drawn muted and flat response is shown, but handles stay editable.
- When `audioAvailable` is false, both controls are disabled with a note: "Audio processing is unavailable on this device."
- `LoudnessBadge` in the top bar: shown only while `running` and `total > 0`; text "Analysing loudness {done} / {total}" with a small spinner; no layout shift of neighbouring controls at 980 px (hide the text and keep the spinner with a tooltip below 1120 px).

- [ ] **Step 1:** Add tests for `xForFrequency`, `yForGain`, `gainForY` (end points, 1 kHz position, round trip for each 0.5 dB step, clamping beyond the edges). `npm test` → FAIL; implement; PASS.
- [ ] **Step 2:** Build `Equaliser.tsx` and wire it into `SettingsModal` with the normalisation switch.
- [ ] **Step 3:** Build `LoudnessBadge.tsx` and place it in `TopBar`.
- [ ] **Step 4: Verify in the harness and real app** with screenshots at 980 and 1280 wide: drag a handle and confirm the stored gains, the drawn line and the audible/measured output all change; choose each preset; Reset; toggle off and on; reload the app and confirm the curve and switches are restored; operate one handle entirely by keyboard; confirm text contrast and that nothing is clipped in the modal at 980×640; the badge appears during a measuring run in the harness and disappears at the end.
- [ ] **Step 5:** `npm run typecheck && npm test`. Commit: `feat: equaliser editor and normalisation setting`.

---

### Task 5: Full check and release preparation

**Files:**
- Modify: `CHANGELOG.md`, `package.json`, `package-lock.json`, `src/main/http.ts`, `src/main/metadata.ts`, `src/renderer/src/App.tsx`, `src/renderer/src/UpdateButton.tsx`

- [ ] **Step 1: First-start behaviour on a copy of a real-sized library** (scratch repository, never the owner's library): with no measurements, start the app, play a song immediately, and confirm no dropouts while the queue runs, the badge counts up, the app stays responsive, quitting mid-run and restarting resumes with only the remaining tracks, and a second start with everything measured does no measuring.
- [ ] **Step 2:** Repeat the UI redesign's full regression checklist items that touch playback (play, pause, seek, next/previous, shuffle, repeat one/all, volume, lyrics sync, Discord presence updates) with the chain active.
- [ ] **Step 3:** Packaged (unpacked) build outside `release/`: playback through the chain, equaliser audible, loudness queue runs with the packaged ffmpeg path.
- [ ] **Step 4:** Bump the version to `1.7.0` in all six places. Add a `## 1.7.0` entry at the top of `CHANGELOG.md` in the existing format (one-line summary; `### Added` / `### Changed` bullets in plain user language covering the glass redesign with cover-driven colours, Songs/Albums/Artists sections, sorting and genre filter, the equaliser, and loudness normalisation including the first-start analysis; `### Installer` list).
- [ ] **Step 5:** `npm run typecheck && npm test && npm run build` succeed.
- [ ] **Step 6:** Commit: `feat: equaliser, loudness normalisation and glass redesign (1.7.0)`. Stop: do not build the installer, push, tag or publish.
