# Shockwave desktop: glass UI redesign

Date: 2026-12-29. Status: approved in conversation by Matthew ("go ahead").

This is the first of three desktop projects, shipped as separate releases in this order:

1. Glass UI redesign with cover-driven colour (this document).
2. Equaliser in Settings.
3. Loudness normalisation.

Projects 2 and 3 get their own design documents. The decisions already made for them are recorded at the end so this work does not block them.

## Intent

Shockwave currently looks like a Spotify clone: fixed black panels and a fixed green accent. Matthew wants it to feel like its own polished player. The interface should take its colours from the music, be easy to find your way around, and let lists be sorted many ways.

## Goals

- A liquid-glass look: translucent, blurred panels floating over a soft backdrop made from album art.
- Colours derived from a random cover in the library at startup, then from the cover of whatever song the user plays.
- Navigation that makes sense at a glance.
- Many sorting options on every list.
- A renderer codebase that is split into sensible files instead of one 1,500-line component and one 1,400-line stylesheet.

## Non-goals

- No changes to Aftershock (the Android app) or to the sync protocol.
- No new features beyond navigation and sorting (the equaliser and normalisation are later projects).
- No light theme.
- No change to how playback works in this project. The audio element stays as it is until project 2.

## Anti-goals

- Text that becomes hard to read on bright or busy covers.
- A theme change that flashes or jumps when the song changes.
- Blur effects that make scrolling a long song list stutter.
- Losing any existing behaviour: search with YouTube results, import by drag or URL, playlists, liked songs, edit and delete, lyrics panel, sync button, update button, changelog, Aftershock install prompt, settings, Discord presence.

## Constraints

- Electron 34, React, plain CSS. No new UI framework and no CSS framework.
- Content Security Policy allows images only from `shockwave:`, `data:`, `blob:` and `i.ytimg.com`. Covers are served from `shockwave://cover/<coverId>`. Reading pixels from a cover on a canvas needs that image not to taint the canvas; if it does, colours are extracted in the main process instead (see "Left to the builder").
- `AppSettings` (`settings.json` in the repository) is sent to the phone on sync. Per-device UI state must not go in it.
- The app version string is repeated in five places (`package.json`, `package-lock.json`, `src/main/http.ts`, `src/main/metadata.ts`, `src/renderer/src/App.tsx`, `src/renderer/src/UpdateButton.tsx`) and every release has a `CHANGELOG.md` entry in the existing format.

## Approaches

Three ways to build the reactive theme were considered.

- **CSS custom properties set from a palette (chosen).** A small palette is extracted from the cover and written to CSS variables on the root element. Every colour in the stylesheet refers to those variables, and transitions on the variables give the cross-fade. It fits the existing plain-CSS setup, adds no dependency, and keeps the theme logic in one small module.
- **A theming library or CSS-in-JS.** More machinery than a handful of variables needs, and it would mean rewriting every style rule into a new system for no visible gain.
- **Restyle in place without restructuring.** Cheapest today, but the 1,500-line component and hard-coded colours would stay, and the equaliser and normalisation work would then be built on top of that. Rejected because Matthew asked for a clean-up as well as a redesign.

For the palette itself, a small hand-written extractor (downscale the cover to a tiny canvas, bucket the pixels, pick by saturation and frequency) was chosen over adding a colour-extraction package: it is about a hundred lines, has no dependency, and its output can be tuned for this app's contrast rules.

## Design

### Layout

The window keeps three zones, each a glass panel with rounded corners and a small gap between them:

```
+--------------------------------------------------------------+
|  [<] [>]   [ Search songs, artists, albums...     ]  sync upd |  top bar
+------------+-------------------------------------------------+
|  Home      |                                                 |
|  Songs     |   main view (header + sort bar + list or grid)  |
|  Albums    |                                                 |
|  Artists   |                                                 |
|  --------  |                                                 |
|  Playlists |                                                 |
|   Liked    |                                                 |
|   ...      |                                                 |
+------------+-------------------------------------------------+
|  cover  title / artist     transport + seek      vol lyrics  |  player bar
+--------------------------------------------------------------+
```

Behind everything sits the backdrop: the current theme cover, heavily blurred and darkened, drifting slowly. When the theme changes, the old backdrop cross-fades to the new one.

### Colour

- A palette has: a background tint, an accent, an accent-text colour that is readable on the accent, and primary and muted text colours.
- **Startup:** pick a random track that has a cover and theme from it. With no covers in the library, use a built-in neutral palette (deep blue-grey with a soft blue accent).
- **Playback:** when a song starts, theme from its cover. A song with no cover leaves the current theme in place.
- **Transitions:** colours and backdrop cross-fade over roughly 600 ms.
- **Readability rules:** the accent is adjusted until it has at least 4.5:1 contrast against the panel colour for text use; near-grey or near-black covers fall back to a default accent hue while keeping the cover's tint; panels always carry a dark scrim so body text stays white-on-dark regardless of the cover.
- The accent replaces the green everywhere: play buttons, active navigation item, progress and volume fills, liked hearts, focus rings.
- Palettes are cached per `coverId` so each cover is analysed once per session.

### Navigation

- Sidebar sections, in order: Home, Songs, Albums, Artists, then the playlists list with Liked Songs first and a "new playlist" button.
- The current "library" view becomes Songs. Albums and Artists are new top-level grid views; today they are only reachable by clicking through from a song.
- Search stays in the top bar and is always visible. Back and forward buttons stay.
- The active section is highlighted in the sidebar, including when viewing an album or artist page reached from its grid.
- Home shows recently added songs, a row of albums, and a row of playlists.

### Sorting

- **Songs and playlist, album, artist pages:** sort by title, artist, album, date added, duration or year, ascending or descending. Clicking a column header sorts by that column and clicking it again flips the direction; a sort menu offers the same choices. Playlists also offer "playlist order", which is their default; album pages default to the order they have today.
- **Albums grid:** sort by album name, artist, year, date added (newest song), or number of songs.
- **Artists grid:** sort by name, number of songs, or date added (newest song).
- **Genre filter:** the Songs view has a genre filter built from the genres present in the library.
- Sort and filter choices are remembered per view in `localStorage` on this device. They are not written to `settings.json`, so they are not synced to the phone.
- Playing from a sorted list queues the songs in the order shown.

### Code structure

The renderer is split so each file has one job. The exact split is the builder's call, but it must include:

- a theme module (palette extraction, contrast rules, applying variables) that can be tested without React;
- a sorting module (comparators and persistence) that can be tested without React;
- one component file per view and per major piece of chrome (sidebar, top bar, player bar, track table, modals);
- a stylesheet built on variables, with no hard-coded colours outside the variable definitions.

Playback state moves into its own hook or module, unchanged in behaviour, so project 2 can replace its internals.

### Testing and verification

- Unit tests for palette extraction and contrast adjustment (fixed pixel inputs, including all-black, all-white, grey and highly saturated covers) and for every sort comparator, run by `npm test` alongside the existing sync reader test.
- `npm run typecheck` passes.
- The app is launched and each view is checked by eye, with screenshots, against the anti-goals: a bright cover, a dark cover, a song with no cover, a long song list while scrolling, and a song change.
- Every item in the "existing behaviour" list under anti-goals is exercised once before release.

## Left to the builder

- The exact file split and component boundaries.
- Whether palette extraction runs in the renderer on a canvas or in the main process. Try the renderer first; if `shockwave://` covers taint the canvas, add an IPC call that returns the palette (or a small pixel sample) from the main process.
- Blur radii, panel opacity, corner radii, spacing and animation timings, within the anti-goals.
- Whether very long lists need virtualisation to keep scrolling smooth under the blur. Measure first.
- The exact contents and ordering of the Home view rows.

## Decisions already made for the later projects

- **Shared audio chain.** The equaliser and normalisation both need playback routed through a Web Audio graph (source, per-track gain, equaliser filters, output). It is built once in project 2 and reused in project 3.
- **Equaliser.** A 10-band draggable curve in Settings with presets, a reset and an on/off switch.
- **Normalisation.** Measure and adjust at playback, chosen by Matthew over rewriting files. Each song's loudness is measured once with the bundled ffmpeg and stored; playback applies the correction. Files are never altered. New imports are measured as they are added. Existing songs are measured in the background on first start with a progress indicator, and playback works meanwhile. The phone keeps original loudness until Aftershock gains the same feature.
