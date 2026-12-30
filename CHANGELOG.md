# Changelog

## 1.7.0

Shockwave has a new look that takes its colours from your album art, new ways to browse and sort your music, an equaliser, and songs that play at the same loudness.

### Added

- The colours and the background come from album art. Shockwave starts with a cover from your library, then follows the song you are playing.
- Albums and Artists have their own sections in the sidebar, next to Home and Songs.
- Songs, playlists, albums and artists can be sorted from a menu, in either direction. Songs sort by title, artist, album, date added, duration or year, and clicking a column heading works too.
- The Songs section can show a single genre.
- Your sorting and genre choices are remembered.
- Settings has an equaliser. Drag the ten points on the curve to shape the sound, pick a preset, reset it, or switch it off.
- Every song plays at about the same loudness, so you do not have to reach for the volume between songs. You can turn this off with Normalise volume in Settings.

### Changed

- The sidebar, top bar, player and menus are see-through glass panels over a soft, blurred cover.
- Your Library in the sidebar is now called Songs, and Search has left the sidebar because the search box is always at the top.
- Home also shows recently added albums.
- The first time this version starts, it analyses the loudness of the songs you already have. This happens in the background with a progress indicator at the top, and you can play music meanwhile. A song plays at its original loudness until it has been analysed, and new songs are analysed as you add them.
- Your music files are not changed. Aftershock still plays songs at their original loudness for now.

### Installer

- `Shockwave-Setup-1.7.0.exe`
- `Shockwave-Setup-1.7.0.exe.blockmap`
- `latest.yml`

## 1.6.26

Syncing to Aftershock starts after you accept on the phone, instead of waiting forever.

### Fixed

- Shockwave no longer loses the phone's reply when it arrives in one piece, which left the sync stuck on waiting for the phone to accept.

### Installer

- `Shockwave-Setup-1.6.26.exe`
- `Shockwave-Setup-1.6.26.exe.blockmap`
- `latest.yml`

## 1.6.25

The repeat-one mark sits in the top-right corner of the button.

### Fixed

- Repeating the current song shows the circled 1 at the top right of the loop button, instead of in the middle.

### Installer

- `Shockwave-Setup-1.6.25.exe`
- `Shockwave-Setup-1.6.25.exe.blockmap`
- `latest.yml`

## 1.6.24

Repeat one song and repeat the playlist use different icons.

### Fixed

- Repeating the playlist shows the loop icon.
- Repeating the current song shows that loop with a circled 1.

### Installer

- `Shockwave-Setup-1.6.24.exe`
- `Shockwave-Setup-1.6.24.exe.blockmap`
- `latest.yml`

## 1.6.23

Lyrics are looked up in more than one place when the first source has nothing.

### Changed

- Shockwave tries LRCLIB, then NetEase for timed lyrics, then lyrics.ovh for plain lyrics.
- A song previously saved as having no lyrics is looked up once more so the new sources get a chance.

### Installer

- `Shockwave-Setup-1.6.23.exe`
- `Shockwave-Setup-1.6.23.exe.blockmap`
- `latest.yml`

## 1.6.22

Highlighted lyrics keep their line breaks, and the close arrow stays put at the end of a song.

### Fixed

- Highlighting the current line changes its color only, so the words do not jump onto a new line.
- The lyrics close arrow stays at the top of the screen instead of scrolling away near the end of a song.
- Shockwave shows its window on startup even when Windows skips the usual ready signal, and launching it again brings that window forward.

### Installer

- `Shockwave-Setup-1.6.22.exe`
- `Shockwave-Setup-1.6.22.exe.blockmap`
- `latest.yml`

## 1.6.21

Search lists the YouTube matches, and a title YouTube's search leaves blank is tried again in a shorter form.

### Changed

- A search with nothing in the library shows each YouTube match, with its own Download button.
- Enter downloads the first match.

### Fixed

- `intimate fontaines` comes back empty from YouTube's search, so Shockwave retries a shorter form and still finds the song.

### Installer

- `Shockwave-Setup-1.6.21.exe`
- `Shockwave-Setup-1.6.21.exe.blockmap`
- `latest.yml`

## 1.6.20

A YouTube lookup stays visible, and pressing Enter runs it again when the first one comes back empty.

### Fixed

- The search no longer says a song is missing before YouTube has answered.
- A cancelled lookup can no longer wipe a result that already came back.
- Pressing Enter on the same search runs the YouTube lookup again.

### Installer

- `Shockwave-Setup-1.6.20.exe`
- `Shockwave-Setup-1.6.20.exe.blockmap`
- `latest.yml`

## 1.6.19

A search that matches nothing in the library looks up the best YouTube result and can download it.

### Added

- Search offers a YouTube match when the song is not already downloaded.
- Enter or Download saves that match as M4A.

### Installer

- `Shockwave-Setup-1.6.19.exe`
- `Shockwave-Setup-1.6.19.exe.blockmap`
- `latest.yml`

## 1.6.18

Library sync sends several songs at the same time instead of waiting for each one to finish.

### Changed

- Up to four songs transfer together, so a batch does not take as long as one song times the number of songs.
- Shockwave starts the sync as soon as the phone answers.
- The progress text says how many songs are sending, instead of naming each file.
- Aftershock 1.1.6 is required before a sync.

### Installer

- `Shockwave-Setup-1.6.18.exe`
- `Shockwave-Setup-1.6.18.exe.blockmap`
- `latest.yml`

## 1.6.17

YouTube imports are converted to M4A with ffmpeg shipped inside Shockwave.

### Changed

- ffmpeg is included with Shockwave, so a URL import no longer depends on ffmpeg being installed on the PC.
- New imports save M4A instead of the original WebM.

### Installer

- `Shockwave-Setup-1.6.17.exe`
- `Shockwave-Setup-1.6.17.exe.blockmap`
- `latest.yml`

## 1.6.16

Library sync is packed into one archive, and an older Aftershock has to update before it can sync.

### Changed

- Shockwave compresses uncompressed audio such as wav and aiff, then sends the library as one archive for Aftershock to unpack. Songs that are already compressed, such as mp3 and m4a, stay as they are so the transfer is not slowed down.
- Aftershock 1.1.5 is required before a sync. If the phone is older, Shockwave sends the update and waits until that install is done.

### Installer

- `Shockwave-Setup-1.6.16.exe`
- `Shockwave-Setup-1.6.16.exe.blockmap`
- `latest.yml`

## 1.6.15

The lyrics screen uses the song’s cover, and the player stays on top of it. Aftershock does the same.

### Changed

- Shockwave lyrics sit on a blurred, slowly rotating cover, with the playback controls kept above the words.
- Aftershock 1.1.4 uses the same lyrics screen.

### Installer

- `Shockwave-Setup-1.6.15.exe`
- `Shockwave-Setup-1.6.15.exe.blockmap`
- `latest.yml`

## 1.6.14

Timed lyrics for the song that is playing, on Shockwave and Aftershock.

### Added

- A lyrics button beside the current song opens a screen that follows the line being sung.
- Lyrics are looked up, then saved with the library so they are not fetched again.
- Deleting a song, or changing its title, artist, or album, removes its saved lyrics.
- Sync sends the saved lyrics to Aftershock, which has its own lyrics view.

### Installer

- `Shockwave-Setup-1.6.14.exe`
- `Shockwave-Setup-1.6.14.exe.blockmap`
- `latest.yml`

## 1.6.13

Aftershock can be installed again from Settings.

### Added

- Settings has Reinstall Aftershock, which opens the wireless debugging wizard.
- That option stays greyed out until Aftershock has been installed once.

### Installer

- `Shockwave-Setup-1.6.13.exe`
- `Shockwave-Setup-1.6.13.exe.blockmap`
- `latest.yml`

## 1.6.12

The Aftershock icon glows until it is opened once.

### Changed

- The phone icon glows green until the first click, then returns to its normal colour.

### Installer

- `Shockwave-Setup-1.6.12.exe`
- `Shockwave-Setup-1.6.12.exe.blockmap`
- `latest.yml`

## 1.6.11

The phone icon stays in the player. Aftershock setup opens from it.

### Changed

- Install and It's already installed are in a popup opened from the phone icon.
- The wireless debugging wizard opens in that same popup.

### Installer

- `Shockwave-Setup-1.6.11.exe`
- `Shockwave-Setup-1.6.11.exe.blockmap`
- `latest.yml`

## 1.6.10

Shockwave can install Aftershock over wireless debugging.

### Added

- Until Aftershock has been installed, the player shows Install and It's already installed.
- Install walks through developer options and wireless debugging, pairs with the phone’s code, connects over Wi-Fi, and installs the bundled app.
- Shockwave records the install only after it confirms Aftershock is on the phone. It's already installed records it without checking.

### Installer

- `Shockwave-Setup-1.6.10.exe`
- `Shockwave-Setup-1.6.10.exe.blockmap`
- `latest.yml`

## 1.6.9

The Aftershock sync control looks like a phone sending a signal.

### Changed

- The sync icon is a phone with signal waves.

### Installer

- `Shockwave-Setup-1.6.9.exe`
- `Shockwave-Setup-1.6.9.exe.blockmap`
- `latest.yml`

## 1.6.8

Aftershock sync is an icon beside the volume control.

### Changed

- The Sync button is an icon in the player, next to the volume bar.

### Installer

- `Shockwave-Setup-1.6.8.exe`
- `Shockwave-Setup-1.6.8.exe.blockmap`
- `latest.yml`

## 1.6.7

Scrollbars are a thin grey rod.

### Changed

- Scrollbars are a slim rounded grey bar instead of the Windows default.

### Installer

- `Shockwave-Setup-1.6.7.exe`
- `Shockwave-Setup-1.6.7.exe.blockmap`
- `latest.yml`

## 1.6.6

Aftershock’s navigation icons stay light grey until the current tab is selected.

### Changed

- Home, Search, and Library are light grey, and white on the selected tab.
- This release carries Aftershock 1.1.2.

### Installer

- `Shockwave-Setup-1.6.6.exe`
- `Shockwave-Setup-1.6.6.exe.blockmap`
- `latest.yml`

## 1.6.5

Accepting an Aftershock update installs the app.

### Fixed

- Aftershock cleared the update as soon as you accepted it, so Shockwave synced the library and skipped the install.
- Updating Shockwave stopped with "Failed to uninstall old application files" when a file in the install folder was still open. The installer now replaces those files in place.
- The Aftershock 1.1.1 in this release includes that fix. The top bar still shows the version.

### Installer

- `Shockwave-Setup-1.6.5.exe`
- `Shockwave-Setup-1.6.5.exe.blockmap`
- `latest.yml`

## 1.6.4

Ship Aftershock 1.1.1, which shows its version in the top bar.

### Added

- Aftershock shows its version as a small tag in the top bar.
- This Shockwave release carries Aftershock 1.1.1. Sync offers it to a phone on an older build.

### Installer

- `Shockwave-Setup-1.6.4.exe`
- `Shockwave-Setup-1.6.4.exe.blockmap`
- `latest.yml`

## 1.6.3

Shockwave can update Aftershock during a sync.

### Added

- Aftershock tells Shockwave which build it is running.
- When Shockwave is carrying a newer Aftershock app, the phone asks before Android installs it. Sync the library again after Aftershock reopens.
- A phone that does not report a build still syncs its library and is not offered an app update.

### Installer

- `Shockwave-Setup-1.6.3.exe`
- `Shockwave-Setup-1.6.3.exe.blockmap`
- `latest.yml`

## 1.6.2

Discord shows Shockwave as Listening.

### Changed

- Rich Presence uses Listening instead of Playing. A song still shows its title, artist, and duration bar.

### Installer

- `Shockwave-Setup-1.6.2.exe`
- `Shockwave-Setup-1.6.2.exe.blockmap`
- `latest.yml`

## 1.6.1

Sync only the songs and artwork Aftershock does not already have.

### Added

- A later sync copies new and changed audio and artwork. A file already on the phone, with the same path and size, is not sent again.
- Playlists, liked songs, and song details still update. Songs removed in Shockwave are removed on the phone.

### Installer

- `Shockwave-Setup-1.6.1.exe`
- `Shockwave-Setup-1.6.1.exe.blockmap`
- `latest.yml`

## 1.6.0

Send a Shockwave library to Aftershock on the same network.

### Added

- Shockwave looks for Aftershock over the local network. Sync is in the top bar.
- When a phone is found, Aftershock asks before anything is copied.
- Shockwave sends the songs, artwork, playlists, and liked songs. The desktop library is the source, and the phone replaces its copy.

### Installer

- `Shockwave-Setup-1.6.0.exe`
- `Shockwave-Setup-1.6.0.exe.blockmap`
- `latest.yml`

## 1.5.0

Discord Rich Presence while Shockwave is open.

### Added

- Shockwave shows on Discord while the app is running. When a song is playing, Discord shows the title, artist, and a duration bar.
- Rich Presence is on by default. Turn it off from Settings (gear in the top bar, or Settings on the first-run screen).
- Discord art uses the `logo` Rich Presence asset. Upload the Shockwave logo in the Discord Developer Portal under Rich Presence art assets, named `logo`.

### Installer

- `Shockwave-Setup-1.5.0.exe`
- `Shockwave-Setup-1.5.0.exe.blockmap`
- `latest.yml`

## 1.4.0

Open an artist from a song.

### Added

- Artist names are clickable. That opens an artist page with every song by that artist.
- The now-playing bar, album page, song tiles, and track lists all link to the artist.
- Play all from the artist page.

### Installer

- `Shockwave-Setup-1.4.0.exe`
- `Shockwave-Setup-1.4.0.exe.blockmap`
- `latest.yml`

## 1.3.0

Open an album from a song.

### Added

- Album names are clickable when they are set. That opens an album page with every song that shares the same album name and artist.
- The now-playing bar also links to the current album.
- Play all from the album page.

### Installer

- `Shockwave-Setup-1.3.0.exe`
- `Shockwave-Setup-1.3.0.exe.blockmap`
- `latest.yml`

## 1.2.0

Edit songs, tile menus, and calmer updates.

### Added

- Edit song details (title, artist, album, year, genre) from the pencil button or the right-click menu.
- Right-click song tiles and track rows for Edit details, Add to playlist, and Delete song.

### Changed

- The grey Update button only checks for updates. It does not start a download.
- Shockwave checks for updates on startup. If one is waiting, the button turns green. Click it to download.
- Download and install still only run after you choose to update.

### Installer

- `Shockwave-Setup-1.2.0.exe`
- `Shockwave-Setup-1.2.0.exe.blockmap`
- `latest.yml`

## 1.1.1

Seeking and song metadata.

### Fixed

- Seeking a track no longer restarts it from the beginning.
- Imported songs look up album name and official artwork from iTunes, Deezer, and MusicBrainz.

### Notes

- Songs imported before 1.1.1 keep their old tags. Import them again to pick up album and artwork.

### Installer

- `Shockwave-Setup-1.1.1.exe`
- `Shockwave-Setup-1.1.1.exe.blockmap`
- `latest.yml`

## 1.1.0

Delete songs from the app.

### Added

- Delete a song from the track list. After confirm, the file is moved to the Recycle Bin.

### Installer

- `Shockwave-Setup-1.1.0.exe`
- `Shockwave-Setup-1.1.0.exe.blockmap`
- `latest.yml`

## 1.0.0

First public release.

- Spotify-like local library, playlists, search, and player
- Repository folder for music, playlists, and settings
- Drag-and-drop audio import
- Import audio from a video URL
- Auto-update from GitHub Releases

### Installer

- `Shockwave-Setup-1.0.0.exe`
- `Shockwave-Setup-1.0.0.exe.blockmap`
- `latest.yml`
