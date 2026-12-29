# Glass UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the Shockwave desktop app as translucent glass panels over a cover-art backdrop, with colours taken from album art, clearer navigation, and sorting on every list.

**Architecture:** A pure palette module turns cover pixels into a five-colour palette; a hook writes it to CSS custom properties on `:root`, and every style rule reads those variables. The 1,500-line `App.tsx` is first split into view and chrome components with no behaviour change, then restyled, then given new Songs/Albums/Artists views and a pure sorting module with per-view persistence in `localStorage`.

**Tech Stack:** Electron 34, React 18 + TypeScript, plain CSS, esbuild (already in `node_modules`) + `node:test` for unit tests. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-29-glass-ui-redesign-design.md`

## Global Constraints

- No new npm dependencies, no UI or CSS framework.
- No changes under `android app/`, to `src/main/sync.ts`, `src/main/sync-reader.ts`, or the sync protocol.
- `AppSettings` (`src/shared/types.ts`) is synced to the phone: do not add fields to it. Per-device UI state goes in `localStorage`.
- No hard-coded colours in CSS outside the variable definitions in `src/renderer/src/styles/theme.css`.
- Playback behaviour must not change (same `Audio` element, same queue, repeat and shuffle rules).
- Every behaviour in the spec's anti-goal list keeps working: search with YouTube results, import by drag or URL, playlists, liked songs, edit and delete, lyrics panel, sync button, update button, changelog, Aftershock install prompt, settings, Discord presence.
- Code style: no semicolons, single quotes, 2-space indent, explicit return types, no comments unless something is non-obvious.
- Commit after each task. Do not push, tag, bump the version or publish; Task 9 prepares the release and stops.
- Commit messages end with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. A cover that is nearly black, nearly white or grey: text must stay readable and the accent must still be visibly coloured (Task 2 tests).
2. A song with no cover starts playing, or the library has no covers at all: the theme stays as it was / uses the neutral palette, with no error (Task 5 tests on `pickStartupTrack` and `themeTrackFor`).
3. Tracks with missing or empty fields (`year` undefined, empty `album`, "Unknown Artist"): sorting must be stable and put missing values last in both directions (Task 3 tests).
4. Corrupt or outdated sort data in `localStorage`: fall back to the default instead of throwing (Task 3 tests).
5. Playing from a sorted or genre-filtered list: the queue is the list as shown, and the clicked row is the one that plays (Task 8 test on `orderedForPlay`).

---

## File Structure

```
scripts/run-tests.mjs                    new: bundles tests/*.test.ts with esbuild, runs node --test
tests/palette.test.ts                    new
tests/sorting.test.ts                    new
tests/themeSource.test.ts                new
src/renderer/src/theme/palette.ts        new: pure colour maths and extraction
src/renderer/src/theme/themeSource.ts    new: pure choice of which track themes the app
src/renderer/src/theme/useTheme.ts       new: loads cover pixels, applies CSS variables
src/renderer/src/theme/Backdrop.tsx      new: blurred cross-fading cover backdrop
src/renderer/src/sorting.ts              new: pure sort/group/filter + localStorage persistence
src/renderer/src/lib/format.ts           new: formatTime, coverUrl, trackUrl, isUnknownAlbum, isUnknownArtist, tracksForAlbum, tracksForArtist (moved from App.tsx)
src/renderer/src/playback/usePlayback.ts new: audio element, queue, transport (moved from App.tsx)
src/renderer/src/components/             new: Sidebar, TopBar, PlayerBar, TrackTable, SortMenu, SettingsModal, YoutubeOffer, ContextMenu, EditTrackModal, ConfirmDelete
src/renderer/src/views/                  new: HomeView, SongsView, AlbumsView, ArtistsView, AlbumView, ArtistView, PlaylistView, SearchView
src/renderer/src/styles/                 new: theme.css (variables), base.css, chrome.css, views.css, modals.css (replace styles.css)
src/renderer/src/App.tsx                 shrinks to state, routing and composition
```

---

### Task 1: Unit test runner

**Files:**
- Create: `scripts/run-tests.mjs`, `tests/smoke.test.ts`
- Modify: `package.json` (scripts block only)

**Interfaces:**
- Produces: `npm test` runs `node scripts/test-sync-reader.mjs` and then every `tests/*.test.ts`. Test files import from `node:test` and `node:assert/strict` and import source with relative paths such as `../src/renderer/src/sorting`.

- [ ] **Step 1:** Write `tests/smoke.test.ts` with one `test('runner works', () => assert.equal(1 + 1, 2))`.
- [ ] **Step 2:** Write `scripts/run-tests.mjs`: use esbuild's `build` (`bundle: true, platform: 'node', format: 'esm', outdir: <os tmp>/shockwave-tests, outExtension .mjs`) on every `tests/*.test.ts`, then spawn `node --test <outdir>` with inherited stdio and exit with its code. Remove the outdir afterwards.
- [ ] **Step 3:** Set `"test": "node scripts/test-sync-reader.mjs && node scripts/run-tests.mjs"`.
- [ ] **Step 4:** Run `npm test`. Expected: 7 sync reader cases pass, then `pass 1`, exit 0. Temporarily change the smoke assertion to `3`, confirm exit 1, revert.
- [ ] **Step 5:** Commit: `chore: unit test runner`.

---

### Task 2: Palette module

**Files:**
- Create: `src/renderer/src/theme/palette.ts`
- Test: `tests/palette.test.ts`

**Interfaces:**
- Produces:

```ts
export interface Rgb { r: number; g: number; b: number }
export interface Palette { tint: Rgb; accent: Rgb; accentText: Rgb; text: Rgb; muted: Rgb }
export const NEUTRAL_PALETTE: Palette   // tint #1b2230, accent #7aa7ff, accentText #0b0d12, text #ffffff, muted #b8bcc6
export const DEFAULT_ACCENT_HUE = 218   // degrees, used when the cover has no usable colour
export function contrastRatio(a: Rgb, b: Rgb): number            // WCAG 2.x relative-luminance ratio, 1..21
export function panelColor(tint: Rgb): Rgb                       // mix(tint, {r:8,g:8,b:12}, 0.78): the dark scrim panels sit on
export function ensureContrast(color: Rgb, against: Rgb, min: number): Rgb  // lighten in HSL steps until ratio >= min; returns white if never reached
export function extractPalette(pixels: Uint8ClampedArray): Palette          // RGBA bytes, any length divisible by 4
export function toCss(color: Rgb): string                        // 'r g b' (space separated, for rgb(var(--x) / a))
```

- [ ] **Step 1: Write failing tests** in `tests/palette.test.ts`. Helper `solid(r,g,b,count=1024)` builds an RGBA array. Assertions:
  - `contrastRatio(white, black)` is 21 within 0.01; `contrastRatio(x, x)` is 1.
  - `ensureContrast({r:20,g:20,b:120}, panelColor({r:20,g:20,b:60}), 4.5)` returns a colour whose ratio against that panel is `>= 4.5`.
  - `extractPalette(solid(200, 30, 40))`: accent hue is within 15° of red (hue of 200,30,40), and `contrastRatio(accent, panelColor(tint)) >= 4.5`.
  - `extractPalette(solid(0,0,0))`, `solid(255,255,255)` and `solid(128,128,128)`: accent hue is within 2° of `DEFAULT_ACCENT_HUE`, accent saturation `>= 0.4`, and contrast against the panel `>= 4.5`.
  - A half red / half blue array where red pixels are 70%: accent is the red family.
  - A mostly grey array (90% grey, 10% saturated orange): accent is orange (saturation beats frequency once a colour covers at least 3% of pixels).
  - For every case above: `contrastRatio(text, panelColor(tint)) >= 7`, `contrastRatio(muted, panelColor(tint)) >= 4.5`, `contrastRatio(accentText, accent) >= 4.5`.
  - `extractPalette(new Uint8ClampedArray(0))` deep-equals `NEUTRAL_PALETTE`.
  - Fully transparent pixels (alpha < 128) are ignored: an array of transparent red plus opaque blue yields a blue accent.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement.** Algorithm for `extractPalette`:
  1. Skip pixels with alpha < 128. If none remain, return `NEUTRAL_PALETTE`.
  2. Bucket remaining pixels by quantising each channel to 4 bits; keep count and channel sums per bucket.
  3. `tint` = average of all opaque pixels, then clamp its HSL lightness to `[0.12, 0.32]` and saturation to `<= 0.6`.
  4. Accent candidate = the bucket maximising `saturation * sqrt(share)` among buckets with `share >= 0.03`, `saturation >= 0.25` and lightness in `[0.15, 0.9]`. If none qualifies, use hue `DEFAULT_ACCENT_HUE`, saturation 0.7, lightness 0.65.
  5. Force accent saturation to `>= 0.45` and lightness to `[0.5, 0.75]`, then `accent = ensureContrast(candidate, panelColor(tint), 4.5)`.
  6. `accentText` = whichever of `#0b0d12` or `#ffffff` has the higher contrast against `accent`.
  7. `text` = `#ffffff`; `muted` = `ensureContrast(mix(tint, white, 0.7), panelColor(tint), 4.5)`.
- [ ] **Step 4:** Run `npm test`. Expected: all palette tests pass.
- [ ] **Step 5:** Commit: `feat: cover palette extraction`.

---

### Task 3: Sorting module

**Files:**
- Create: `src/renderer/src/sorting.ts`
- Test: `tests/sorting.test.ts`

**Interfaces:**
- Consumes: `Track` from `src/shared/types.ts`.
- Produces:

```ts
export type SortDir = 'asc' | 'desc'
export type TrackSortKey = 'manual' | 'title' | 'artist' | 'album' | 'addedAt' | 'duration' | 'year'
export type AlbumSortKey = 'name' | 'artist' | 'year' | 'addedAt' | 'count'
export type ArtistSortKey = 'name' | 'count' | 'addedAt'
export interface Sort<K extends string> { key: K; dir: SortDir }
export interface AlbumEntry { artist: string; album: string; coverId?: string; year?: number; addedAt: string; count: number }
export interface ArtistEntry { artist: string; coverId?: string; addedAt: string; count: number }
export interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }

export function sortTracks(tracks: Track[], sort: Sort<TrackSortKey>): Track[]   // new array; 'manual' returns input order ('desc' reverses it)
export function albumsOf(tracks: Track[]): AlbumEntry[]      // grouped by artist+album, case-insensitive; unknown albums excluded
export function sortAlbums(albums: AlbumEntry[], sort: Sort<AlbumSortKey>): AlbumEntry[]
export function artistsOf(tracks: Track[]): ArtistEntry[]    // unknown artists excluded
export function sortArtists(artists: ArtistEntry[], sort: Sort<ArtistSortKey>): ArtistEntry[]
export function genresOf(tracks: Track[]): string[]          // distinct trimmed genres, case-insensitive dedupe, alphabetical
export function filterByGenre(tracks: Track[], genre: string | null): Track[]   // null = all; case-insensitive match
export function loadSort<K extends string>(storage: StorageLike, viewKey: string, allowed: readonly K[], fallback: Sort<K>): Sort<K>
export function saveSort<K extends string>(storage: StorageLike, viewKey: string, sort: Sort<K>): void   // key 'shockwave.sort.<viewKey>'
export function loadGenre(storage: StorageLike): string | null     // key 'shockwave.genre.songs'
export function saveGenre(storage: StorageLike, genre: string | null): void
export function orderedForPlay(shown: Track[], clickedId: string): { queue: Track[]; index: number }
```

"Unknown" album/artist uses `isUnknownAlbum` / `isUnknownArtist` — import them from `./lib/format` once Task 4 moves them; until then copy the two predicates' logic from `App.tsx` lines 45–63 into `sorting.ts` and Task 4 replaces the copy with the import.

- [ ] **Step 1: Write failing tests.** Build tracks with a `track(overrides)` helper. Assertions:
  - Title sort is case-insensitive and locale-aware (`'élan'` sorts next to `'Elan'`, `'Track 2'` before `'Track 10'` — use `Intl.Collator(undefined, { sensitivity: 'base', numeric: true })`).
  - Each key sorts ascending and descending correctly.
  - Ties keep input order (stable) in both directions.
  - Missing values sort last in both `asc` and `desc`: `year` undefined, empty `album`, empty `artist`, `duration` 0.
  - `sortTracks` does not mutate its input.
  - `{ key: 'manual', dir: 'asc' }` returns input order.
  - `albumsOf`: two tracks with album `'Blue'` / `'blue'` by the same artist make one entry with `count` 2, `addedAt` = the newest of the two, `year` = the first defined year, `coverId` = the first defined coverId; a track with an unknown album makes no entry.
  - `sortAlbums` by `count` desc and by `addedAt` desc.
  - `artistsOf` / `sortArtists` equivalents.
  - `genresOf(['Rock', 'rock ', '', undefined, 'Jazz'])` → `['Jazz', 'Rock']`.
  - `filterByGenre(tracks, 'ROCK')` matches `'rock'`; `null` returns all.
  - `loadSort` returns the fallback when the stored value is missing, is not JSON, has a key not in `allowed`, or has a `dir` that is not `'asc'`/`'desc'`; round-trips with `saveSort`.
  - `loadSort`/`saveSort` do not throw when `storage.getItem`/`setItem` throws.
  - `orderedForPlay(shown, id)` returns `queue === shown` order and the index of `id`; an id that is not present returns index 0.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: sorting and grouping module`.

---

### Task 4: Split the renderer with no behaviour change

**Files:**
- Create: `src/renderer/src/lib/format.ts`, `src/renderer/src/playback/usePlayback.ts`, the component and view files listed under File Structure (except `SortMenu`, `SongsView`, `AlbumsView`, `ArtistsView`, which later tasks add), `src/renderer/src/styles/{theme,base,chrome,views,modals}.css`
- Modify: `src/renderer/src/App.tsx`, `src/renderer/src/main.tsx` (style imports), `src/renderer/src/sorting.ts` (import the predicates from `lib/format`)
- Delete: `src/renderer/src/styles.css`

**Interfaces:**
- Produces:

```ts
// lib/format.ts — moved verbatim from App.tsx
export function formatTime(seconds: number): string
export function coverUrl(track?: Track): string | undefined
export function trackUrl(track: Track): string
export function isUnknownAlbum(album: string): boolean
export function isUnknownArtist(artist: string): boolean
export function tracksForAlbum(tracks: Track[], artist: string, album: string): Track[]
export function tracksForArtist(tracks: Track[], artist: string): Track[]

// playback/usePlayback.ts
export interface Playback {
  current: Track | undefined
  queue: Track[]
  queueIndex: number
  playing: boolean
  elapsed: number
  duration: number
  playList(tracks: Track[], index: number): void
  toggle(): void
  next(): void
  previous(): void
  seek(seconds: number): void
  beginSeek(): void        // what the seek bar's pointer-down does today
}
export function usePlayback(settings: AppSettings, tracks: Track[]): Playback
```

  `usePlayback` owns everything in `App.tsx` that touches `audioRef`, `queueRef`, `queueIndexRef`, `settingsRef`, `seekingRef`, plus the Discord presence updates tied to playback. If `App.tsx` exposes a playback action not listed above, add it to `Playback` with the same name it has today.

- The `View` type moves to `src/renderer/src/views/view.ts` unchanged.
- CSS: move rules into the five files by area, unchanged. In `theme.css` keep the existing `:root` variables and add a variable for every literal colour found elsewhere in the old stylesheet, so no other file contains a hex, `rgb()` or named colour.

- [ ] **Step 1:** Move the helpers to `lib/format.ts`; update imports; `npm run typecheck`.
- [ ] **Step 2:** Extract `usePlayback`; `npm run typecheck`.
- [ ] **Step 3:** Extract chrome components (`Sidebar`, `TopBar`, `PlayerBar`), then `TrackTable`, modals and menus, then one view per file. Each component takes props; `App.tsx` keeps app state, view history and IPC subscriptions. `npm run typecheck` after each group.
- [ ] **Step 4:** Split the stylesheet as described; delete `styles.css`.
- [ ] **Step 5: Verify.** `npm run typecheck` and `npm test` pass. `grep -nE "#[0-9a-fA-F]{3,8}\b|rgba?\(" src/renderer/src/styles/{base,chrome,views,modals}.css` prints nothing. `App.tsx` is under 450 lines and no file under `components/` or `views/` exceeds 350.
- [ ] **Step 6: Run the app** (`npm run dev`) and exercise once: play a song, next/previous, seek, shuffle, repeat one, search, open an album and an artist, like a song, open a playlist, open Settings, open lyrics. Take one screenshot of Home and one of a playlist and compare by eye with the same screens from `git stash`-free `main` (build `main` in a second worktree if needed): they must look the same.
- [ ] **Step 7:** Commit: `refactor: split renderer into views, components and playback hook`.

---

### Task 5: Theme engine

**Files:**
- Create: `src/renderer/src/theme/themeSource.ts`, `src/renderer/src/theme/useTheme.ts`, `src/renderer/src/theme/Backdrop.tsx`
- Modify: `src/renderer/src/App.tsx`, `src/renderer/src/styles/theme.css`; if needed `src/main/index.ts`, `src/preload/index.ts`
- Test: `tests/themeSource.test.ts`

**Interfaces:**
- Consumes: `extractPalette`, `NEUTRAL_PALETTE`, `Palette`, `panelColor`, `toCss` (Task 2); `Playback.current` (Task 4).
- Produces:

```ts
// themeSource.ts
export function pickStartupTrack(tracks: Track[], random: () => number): Track | undefined  // uniformly among tracks with a coverId; undefined if none
export function themeTrackFor(current: Track | undefined, previous: Track | undefined): Track | undefined
// current has a coverId → current; otherwise previous (theme stays put)

// useTheme.ts
export function useTheme(tracks: Track[], current: Track | undefined): { coverId: string | undefined }
// Backdrop.tsx
export function Backdrop({ coverId }: { coverId?: string }): JSX.Element
```

- CSS variables written to `document.documentElement` (values are `r g b` triples): `--tint`, `--panel-rgb`, `--accent-rgb`, `--accent-text-rgb`, `--text-rgb`, `--muted-rgb`. `theme.css` registers each with `@property` (`syntax: '<color>'` is not usable for triples, so register derived colours instead: `--accent`, `--accent-text`, `--tint-color`, `--panel-color`, `--muted` as `<color>` set from JS as `rgb(r g b)`), with `transition: --accent 600ms, --accent-text 600ms, --tint-color 600ms, --panel-color 600ms, --muted 600ms` on `:root`. The triples are kept alongside for `rgb(var(--accent-rgb) / 0.2)` uses.

- [ ] **Step 1: Write failing tests** in `tests/themeSource.test.ts`:
  - `pickStartupTrack([], () => 0)` is `undefined`; with only cover-less tracks it is `undefined`.
  - With three tracks where the first has no cover, `random` returning `0` picks the second and `0.99` picks the third.
  - `themeTrackFor(withCover, prev)` is `withCover`; `themeTrackFor(noCover, prev)` is `prev`; `themeTrackFor(undefined, prev)` is `prev`; `themeTrackFor(noCover, undefined)` is `undefined`.
- [ ] **Step 2:** Run `npm test`; expected FAIL. Implement `themeSource.ts`; expected PASS.
- [ ] **Step 3: Cover pixels.** In `useTheme`, load `shockwave://cover/<coverId>` into an `Image`, draw it to a 32×32 canvas and call `getImageData`. If that throws a security error (tainted canvas), add IPC instead: `ipcMain.handle('cover-pixels', (_e, coverId: string) => Uint8Array)` in `src/main/index.ts` using Electron `nativeImage.createFromPath(<cover file>).resize({ width: 32, height: 32 }).toBitmap()` (BGRA — swap to RGBA before returning), exposed as `window.api.coverPixels(coverId)` in `src/preload/index.ts`. Resolve the cover file path the same way the `shockwave://cover/` protocol handler does. Use whichever works; do not keep both.
- [ ] **Step 4: `useTheme`.** On first non-empty `tracks`, theme from `pickStartupTrack(tracks, Math.random)`, or apply `NEUTRAL_PALETTE` if it returns `undefined`. Whenever `current` changes, theme from `themeTrackFor(current, lastThemed)`. Cache palettes in a `Map<string, Palette>` by `coverId`. If loading or extraction fails, keep the current theme. Ignore a result that arrives after a newer request (compare a request counter).
- [ ] **Step 5: `Backdrop`.** Two stacked full-window layers behind the app; the new cover fades in over 600 ms on top of the old one, then the old one is dropped. Each layer: the cover as `background-image`, `filter: blur(60px) saturate(1.3)`, scaled 1.25×, with a slow `transform` drift animation (60 s, alternate) and a dark overlay `rgb(var(--panel-rgb) / 0.55)`. Honour `prefers-reduced-motion` by disabling the drift. With no `coverId`, show a gradient from `--tint-color` to `--panel-color`.
- [ ] **Step 6:** Mount `<Backdrop>` and call `useTheme` in `App.tsx`. Run the app: the backdrop shows a random cover at launch and changes when a song with a different cover plays; playing a song with no cover changes nothing.
- [ ] **Step 7:** `npm run typecheck && npm test`. Commit: `feat: cover-driven theme and backdrop`.

---

### Task 6: Glass restyle

**Files:**
- Modify: `src/renderer/src/styles/*.css`; class names in components only where a wrapper is needed

**Interfaces:**
- Consumes: the CSS variables from Task 5.
- Produces: a `.glass` utility class used by the sidebar, top bar, main view, player bar, menus and modals.

- [ ] **Step 1: Glass tokens** in `theme.css`: `--glass-bg: rgb(var(--panel-rgb) / 0.55)`, `--glass-bg-strong: rgb(var(--panel-rgb) / 0.78)` (menus and modals), `--glass-border: rgb(255 255 255 / 0.10)`, `--glass-highlight: rgb(255 255 255 / 0.06)`, `--glass-blur: 28px`, `--radius: 16px`, `--gap: 8px`, `--hover: rgb(255 255 255 / 0.07)`, `--active: rgb(var(--accent-rgb) / 0.18)`. `.glass` = background `--glass-bg`, `backdrop-filter: blur(var(--glass-blur)) saturate(1.4)`, 1px `--glass-border`, an inset top highlight, `border-radius: var(--radius)`.
- [ ] **Step 2: Layout.** The app root becomes a grid with `--gap` padding and gaps: top bar across the top, sidebar and main view in the middle, player bar across the bottom, each a separate `.glass` panel. `body` background is transparent over the backdrop. Keep the draggable title-bar region and window controls working.
- [ ] **Step 3: Accent.** Replace every use of the old green variables with `--accent` (fills, active nav item, sliders, liked hearts, focus rings) and text on accent fills with `--accent-text`. Remove `--green`, `--green-press`, `--heart`.
- [ ] **Step 4: Performance guard.** `backdrop-filter` only on the four panels, menus and modals — never on rows, cards or anything inside a scrolling list. Scrolling containers get `contain: paint`.
- [ ] **Step 5: Verify by eye with screenshots**: a bright cover, a dark cover, a grey cover, no cover; Home, a playlist, an album, Settings modal, context menu, lyrics panel. Body text is readable in all of them. Scroll the Songs list quickly with DevTools' FPS meter on: no sustained drop below 50 fps. If it drops, reduce `--glass-blur` or drop `backdrop-filter` from the main view panel (use `--glass-bg-strong` there instead).
- [ ] **Step 6:** `npm run typecheck && npm test`. Commit: `feat: glass panels and accent from cover`.

---

### Task 7: Navigation and new views

**Files:**
- Create: `src/renderer/src/views/SongsView.tsx`, `AlbumsView.tsx`, `ArtistsView.tsx`
- Modify: `src/renderer/src/views/view.ts`, `components/Sidebar.tsx`, `views/HomeView.tsx`, `App.tsx`

**Interfaces:**
- Consumes: `albumsOf`, `artistsOf`, `AlbumEntry`, `ArtistEntry` (Task 3).
- Produces:

```ts
export type View =
  | { kind: 'home' } | { kind: 'search' }
  | { kind: 'songs' } | { kind: 'albums' } | { kind: 'artists' }
  | { kind: 'playlist'; id: string }
  | { kind: 'album'; artist: string; album: string }
  | { kind: 'artist'; artist: string }
export function sectionOf(view: View): 'home' | 'songs' | 'albums' | 'artists' | 'playlist' | null
// album → 'albums', artist → 'artists', search → null
```

- [ ] **Step 1:** Add a `sectionOf` test to a new `tests/view.test.ts` covering every `kind`; run, FAIL; implement in `view.ts`; PASS.
- [ ] **Step 2:** Rename `library` to `songs` everywhere; `SongsView` is the old library view under the heading "Songs".
- [ ] **Step 3:** `Sidebar`: Home, Songs, Albums, Artists; divider; "Playlists" heading with a new-playlist button; Liked Songs first, then the rest. The item matching `sectionOf(view)` (and the open playlist) gets the active style.
- [ ] **Step 4:** `AlbumsView`: a responsive grid of cards (cover, album, artist, song count) from `albumsOf(tracks)`; click opens `{ kind: 'album', ... }`. `ArtistsView`: grid of round-image cards (name, song count) from `artistsOf(tracks)`; click opens `{ kind: 'artist', ... }`. Both show "Nothing here yet." when empty. Covers use `loading="lazy"`.
- [ ] **Step 5:** `HomeView`: "Recently added" (12 newest songs by `addedAt`, as cards that play on click), "Albums" (12 most recently added, with "Show all" → Albums), "Playlists" (all, with Liked Songs first). Keep any import affordance Home has today.
- [ ] **Step 6:** Run the app: every sidebar item opens its view, back/forward move through them, the highlighted item is right on an album page reached from Albums and on an artist page. `npm run typecheck && npm test`.
- [ ] **Step 7:** Commit: `feat: songs, albums and artists sections`.

---

### Task 8: Sorting UI

**Files:**
- Create: `src/renderer/src/components/SortMenu.tsx`
- Modify: `components/TrackTable.tsx`, `views/SongsView.tsx`, `AlbumsView.tsx`, `ArtistsView.tsx`, `AlbumView.tsx`, `ArtistView.tsx`, `PlaylistView.tsx`
- Test: `tests/sorting.test.ts` (extend)

**Interfaces:**
- Consumes: everything from Task 3.
- Produces:

```ts
export function SortMenu<K extends string>(props: {
  options: { key: K; label: string }[]
  value: Sort<K>
  onChange(next: Sort<K>): void
}): JSX.Element
export function nextSortOnHeader<K extends string>(current: Sort<K>, clicked: K): Sort<K>
// same key → flip dir; different key → { key: clicked, dir: 'asc' }, except 'addedAt' and 'year' start 'desc'
```

  `nextSortOnHeader` lives in `sorting.ts`. `TrackTable` gains props `sort: Sort<TrackSortKey>`, `onSort(next): void` and renders already-sorted `tracks`; its sortable headers are Title, Album, Date added, Duration (Artist and Year are menu-only if the table has no such column).

- Defaults and storage keys: Songs `songs` → `addedAt desc`; playlist `playlist:<id>` → `manual asc`; album page `album` → `manual asc`; artist page `artist` → `album asc`; Albums grid `albums` → `name asc`; Artists grid `artists` → `name asc`.
- Labels: "Title", "Artist", "Album", "Date added", "Duration", "Year", "Playlist order" (playlists) / "Album order" (album pages) for `manual`; Albums: "Album", "Artist", "Year", "Date added", "Songs"; Artists: "Name", "Songs", "Date added".

- [ ] **Step 1:** Add `nextSortOnHeader` tests (same key flips; new key starts `asc`; `addedAt` and `year` start `desc`). Run, FAIL; implement; PASS.
- [ ] **Step 2:** `SortMenu`: a button showing the current label and an arrow for direction; opens a `.glass` menu listing the options with a check on the active one; choosing the active option flips direction. Closes on outside click and Escape; arrow keys and Enter work.
- [ ] **Step 3:** Wire each view: state initialised from `loadSort(localStorage, key, allowed, default)`, saved with `saveSort` on change, list rendered through `sortTracks` / `sortAlbums` / `sortArtists`. Column headers in `TrackTable` call `onSort(nextSortOnHeader(sort, key))` and show an arrow on the active column.
- [ ] **Step 4:** Genre filter in `SongsView`: a second menu "All genres" + `genresOf(tracks)`, persisted with `saveGenre`/`loadGenre`; hidden when the library has no genres. If the stored genre no longer exists, show all. The heading shows the filtered count.
- [ ] **Step 5:** Every view's play handler passes the list as shown: `const { queue, index } = orderedForPlay(shown, track.id); playback.playList(queue, index)`.
- [ ] **Step 6:** Run the app: sort Songs by each key and direction; restart and confirm the choice is remembered; filter by a genre and play the third row — the third row plays and "next" goes to the fourth; a playlist still opens in playlist order. `npm run typecheck && npm test`.
- [ ] **Step 7:** Commit: `feat: sorting and genre filter`.

---

### Task 9: Full check and release preparation

**Files:**
- Modify: `CHANGELOG.md`, `package.json`, `package-lock.json`, `src/main/http.ts`, `src/main/metadata.ts`, `src/renderer/src/App.tsx`, `src/renderer/src/UpdateButton.tsx`

- [ ] **Step 1:** Exercise every behaviour in the Global Constraints list once in the running app and note the result of each. Fix anything broken before continuing.
- [ ] **Step 2:** Screenshot Home, Songs, Albums, Artists, an album, a playlist, Settings and the lyrics panel, on one bright and one dark cover. Save them under the session scratchpad, not the repo.
- [ ] **Step 3:** Bump the version to `1.7.0` in all six places and add a `## 1.7.0` entry at the top of `CHANGELOG.md` in the existing format (one-line summary, `### Changed` / `### Added` bullets in plain user language, `### Installer` list).
- [ ] **Step 4:** `npm run typecheck && npm test && npm run build` all succeed.
- [ ] **Step 5:** Commit: `feat: glass UI redesign (1.7.0)`. Stop here: do not push, tag or publish. Report the checklist results and screenshot paths.
