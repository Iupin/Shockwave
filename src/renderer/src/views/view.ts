export type View =
  | { kind: 'home' }
  | { kind: 'search' }
  | { kind: 'songs' }
  | { kind: 'albums' }
  | { kind: 'artists' }
  | { kind: 'playlist'; id: string }
  | { kind: 'album'; artist: string; album: string }
  | { kind: 'artist'; artist: string }

export type Section = 'home' | 'songs' | 'albums' | 'artists' | 'playlist'

export function sectionOf(view: View): Section | null {
  switch (view.kind) {
    case 'search':
      return null
    case 'album':
      return 'albums'
    case 'artist':
      return 'artists'
    default:
      return view.kind
  }
}
