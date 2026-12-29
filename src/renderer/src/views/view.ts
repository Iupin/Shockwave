export type View =
  | { kind: 'home' }
  | { kind: 'search' }
  | { kind: 'library' }
  | { kind: 'playlist'; id: string }
  | { kind: 'album'; artist: string; album: string }
  | { kind: 'artist'; artist: string }
