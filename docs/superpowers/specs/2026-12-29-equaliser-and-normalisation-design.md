# Shockwave desktop: equaliser and loudness normalisation

Date: 2026-12-29. Status: approach approved in conversation by Matthew (equaliser as a curve in Settings; normalisation by "measure and adjust at playback"). The detailed calls below are Claude's unless marked as Matthew's.

These are projects 2 and 3 of the desktop work. They share one audio processing chain, so they are designed and planned together. They ship in the same release as the glass UI redesign (Matthew: "one release"), built on the `glass-ui-redesign` branch.

## Intent

Matthew wants Shockwave to sound consistent and to be tunable:

- an equaliser in Settings that lets the user boost or cut frequencies by shaping a sound curve;
- normalised loudness, so that 100% volume is the same loudness for every song. Songs imported from now on are normalised, and songs already in the library are normalised on first start after the update.

## Goals

- A 10-band equaliser, edited by dragging points on a curve, with presets, reset and an on/off switch.
- Every song plays at the same perceived loudness when normalisation is on.
- Existing libraries are measured automatically in the background on first start; the app is usable meanwhile.
- New imports (file, drag and drop, URL) are measured as they are added.
- Audio files are never modified (Matthew's decision).

## Non-goals

- No change to Aftershock (the Android app) or the sync protocol. The phone keeps playing at original loudness until it gains the same feature in a later project. The measurements are stored where the phone can use them later.
- No per-song or per-playlist equaliser settings.
- No album-mode normalisation (keeping the relative loudness of songs within an album).
- No visualiser or spectrum display.

## Anti-goals

- Audible clipping or distortion from boosts.
- A jump in loudness in the middle of a song (for example when its measurement arrives while it is playing).
- Playback that goes silent, stutters, or fails to start because of the new audio chain.
- A first start that blocks the app or makes it sluggish while the library is measured.
- Re-measuring the whole library on every start.

## Constraints

- Electron 34, React, plain CSS, no new dependencies. Web Audio is built in. ffmpeg is already bundled (`resources/ffmpeg`, located by `src/main/ffmpeg.ts`) and has the `ebur128` filter.
- Audio is served from `shockwave://track/<id>`; the scheme is registered with `corsEnabled: true`, so a media element can feed a Web Audio graph. This must be confirmed in the packaged app, not only in preview.
- `AppSettings` (`settings.json`) and `library.json` are sent to the phone on sync. The phone reads only the track fields it knows (`android app/lib/library.dart`), so an extra field on a track is safe. `AppSettings` gets no new fields; equaliser and normalisation preferences are per-device and live in `localStorage`.
- The renderer rules from the UI redesign still apply: no literal colours outside `styles/theme.css`, `backdrop-filter` only on panels, menus and modals, `App.tsx` under 450 lines, components and views under 350.
- Playback rules (queue, shuffle, repeat, seek, volume, Discord presence) must not change.

## Approaches

**Where the audio is processed**

- **Web Audio graph in the renderer (chosen).** The existing audio element feeds `MediaElementAudioSourceNode → gain (normalisation) → 10 biquad filters (equaliser) → limiter → output`. It is built in, changes apply instantly while a song plays, and the element keeps handling decoding, seeking and streaming exactly as today.
- **ffmpeg filters at playback time.** Would mean transcoding every song on the fly and restarting the stream on every equaliser tweak. Rejected.
- **Rewriting files.** Rejected by Matthew for normalisation; it cannot work for a live equaliser at all.

**How loudness is measured**

- **ffmpeg `ebur128` (chosen).** Gives integrated loudness in LUFS (the broadcast and streaming standard for perceived loudness) and true peak, using the binary already shipped.
- **ffmpeg `volumedetect`.** Measures level, not perceived loudness; songs normalised with it still sound unequal. Rejected.
- **Measuring in the renderer with Web Audio.** Would need each file decoded fully into memory in the UI process. Rejected.

**Where measurements are stored**

- **On the track in `library.json` (chosen).** One source of truth, survives restarts, follows the track through edits, is removed with the track, and reaches the phone on sync ready for a later Aftershock feature.
- **A separate cache file.** Extra bookkeeping (pruning, keeping ids in step) for no benefit.

## Design

### Audio chain

- Created once, in the playback hook, around the existing audio element: source → normalisation gain → equaliser filters → limiter → destination.
- The volume slider keeps working as today (element volume); normalisation and the equaliser sit after it.
- The audio context is resumed on the first play; if the context cannot be created or the source cannot be attached, playback falls back to the plain element exactly as today and both features show as unavailable in Settings.
- The limiter is a safety net (a compressor set as a brick-wall limiter at about −1 dB) so equaliser or normalisation boosts cannot clip. It is always in the chain while either feature is on, and it should be inaudible on normal material.
- Turning both features off leaves a chain that does not alter the sound.

### Equaliser

- Ten bands at 31, 62, 125, 250, 500, 1 k, 2 k, 4 k, 8 k and 16 k Hz, each ±12 dB. The lowest is a low shelf, the highest a high shelf, the rest peaking filters.
- **Editor, in Settings:** a wide curve panel. The horizontal axis is frequency (logarithmic, labelled), the vertical axis is dB. Ten draggable points sit on the curve; the line drawn through them is the real combined response of the filters, so what you see is what you hear. Dragging a point changes the sound immediately.
- Keyboard: each point is focusable; up/down arrows change it by 1 dB (Shift for 0.5), and double-click or Delete resets that band to 0.
- **Controls:** an on/off switch; a preset menu (Flat, Bass boost, Treble boost, Vocal, Rock, Electronic, Acoustic, and "Custom" when the curve has been edited); a Reset button (back to Flat).
- The accent colour of the curve follows the theme.
- Settings are saved in `localStorage` on this device and restored on start. Corrupt stored data falls back to Flat, on.

```
 +12 |                                                   |
     |        o                                          |
   0 |--o--o-----o--o--o--o--o-----o--o------------------|
     |                                                   |
 -12 |                                                   |
      31  62  125  250  500  1k  2k  4k  8k  16k
 [ on ]   Preset: Bass boost v            [ Reset ]
```

### Normalisation

- **Target:** −14 LUFS integrated, the level the large streaming services use.
- **Per-song correction:** `target − measured loudness`, then reduced if needed so the song's true peak after the correction stays at or below −1 dBTP, and clamped to between −18 dB and +12 dB. A very quiet, very dynamic song may therefore end up a little under the target instead of distorting.
- **Applied** as the gain of the first node when a song starts, with a short ramp. If a song's measurement arrives while it is playing, the correction is applied from the next time it starts, never mid-song.
- **Unmeasured songs** play with no correction.
- **Setting:** a "Normalise volume" switch in Settings, on by default, saved in `localStorage`.

### Measuring

- Each track gains an optional `loudness` field: integrated loudness (LUFS), true peak (dBTP), or a marker that measuring failed.
- **New imports:** measured as part of import, for local files, drag and drop, and URL downloads. An import still succeeds if measuring fails.
- **Existing library:** after start, tracks with no `loudness` are measured in the background, at most two at a time, at low process priority. The currently playing and queued songs go to the front of the line.
- **Progress:** a small, unobtrusive indicator in the top bar ("Analysing loudness 12 / 42") while the queue is running, and a line in Settings. It disappears when done.
- **Results** are written to `library.json` in batches and pushed to the renderer so the next song that starts uses them.
- **Changed files:** when a library scan finds a file changed (size or modified time), its `loudness` is dropped and it is measured again.
- **Failures** (unreadable or corrupt file, ffmpeg missing) are recorded on the track so it is not retried on every start; it is retried when the file changes. With ffmpeg missing entirely, nothing is recorded, the indicator is not shown, and Settings says normalisation is unavailable.
- **Quitting** while the queue is running stops it cleanly; it resumes on next start with whatever is still unmeasured.

### Release

After this work is complete and checked, the combined release is prepared: version `1.7.0` in all six places and one `CHANGELOG.md` entry covering the redesign, sorting, equaliser and normalisation. Publishing waits for Matthew's go-ahead.

### Testing and verification

- Unit tests (existing runner): the correction calculation (target, peak limit, clamps, missing and failed measurements); parsing of ffmpeg `ebur128` output including silence (`-inf`) and malformed output; equaliser preset and storage handling (corrupt data, out-of-range values); the measuring queue's ordering and "skip measured / skip failed" rules with a fake measurer.
- In the running app: sound is audible through the chain; each band audibly and measurably changes the output (measured with an analyser node in the test harness); toggling features off restores the original level; two test files of very different loudness come out within about 1 LU of each other after correction; a boosted full-scale file does not exceed the limiter ceiling; a first start on a library with no measurements completes in the background while a song plays without dropouts.
- In a packaged build: playback through the chain works (the cross-origin rule for media elements must not silence it).

## Left to the builder

- Filter Q values and the exact preset curves.
- Limiter parameters, within "inaudible on normal material, no clipping".
- The drawing technology for the curve (SVG or canvas) and its exact look, within the glass style.
- Batch size and timing for writing measurements.
- Where the indicator sits in the top bar.
