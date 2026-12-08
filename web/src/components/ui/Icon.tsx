import type { SVGProps } from 'react';

/** Jeu d'icônes unique : trait 1.75, extrémités arrondies, grille 24. */
const PATHS = {
  game: 'M12 3.5a2.6 2.6 0 0 1 1.6 4.65c1.7.9 2.4 2.5 2.4 4.35H8c0-1.85.7-3.45 2.4-4.35A2.6 2.6 0 0 1 12 3.5ZM7 20.5l1-4h8l1 4M6 20.5h12M8 16.5h8',
  studio: 'M4 7h9M17 7h3M4 17h3M11 17h9M4 12h3M11 12h9M15 5v4M9 15v4M9 10v4',
  engine: 'M8 8h8v8H8zM9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3',
  pgn: 'M7 4h7l4 4v12H7zM14 4v4h4M10 13h5M10 16.5h5',
  undo: 'M9 7 4.5 11.5 9 16M5 11.5h9.5a4.5 4.5 0 0 1 0 9H12',
  flip: 'M8 4v14M8 18l-3-3M8 18l3-3M16 20V6M16 6l-3 3M16 6l3 3',
  play: 'M8 5.5v13l10.5-6.5z',
  pause: 'M8.5 5.5v13M15.5 5.5v13',
  stop: 'M7 7h10v10H7z',
  flag: 'M6 20.5V4M6 5h10.5l-2 3.5 2 3.5H6',
  first: 'M6.5 5.5v13M17 6l-7 6 7 6',
  prev: 'M15 6l-7 6 7 6',
  next: 'M9 6l7 6-7 6',
  last: 'M17.5 5.5v13M7 6l7 6-7 6',
  close: 'M6 6l12 12M18 6 6 18',
  chevronUp: 'M6 14.5l6-6 6 6',
  chevronDown: 'M6 9.5l6 6 6-6',
  chevronRight: 'M9.5 6l6 6-6 6',
  cube: 'M12 3.5 19.5 8v8L12 20.5 4.5 16V8zM4.8 8.2 12 12.5l7.2-4.3M12 12.5v8',
  board: 'M4 4h16v16H4zM4 12h16M12 4v16M4 8h4M16 8h4M8 16h4M12 16h4',
  arrows: 'M5 19 18 6M18 6h-6M18 6v6',
  terminal: 'M4 5h16v14H4zM7.5 10l3 2.5-3 2.5M12.5 15h4',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  download: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14',
  reset: 'M5 12a7 7 0 1 1 2.1 5M5 12V7M5 12h5',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 13v4M9 20h6M10 17h4',
  puzzle: 'M9 4h6v2.5a1.5 1.5 0 1 0 0 3V12h-2.5a1.5 1.5 0 1 0-3 0H7V9.5a1.5 1.5 0 1 1 0-3V4h2ZM7 12v8h10v-8',
  book: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22V5.5ZM20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5A2.5 2.5 0 0 1 20 22V5.5Z',
  endgame: 'M12 3v3M10.5 4.5h3M6.5 18.5h11M7.5 15.5h9M8 15.5l-1.5-6 3.5 2.5L12 7.5l2 4.5 3.5-2.5-1.5 6',
  database: 'M5 6.5C5 4.8 8.1 3.5 12 3.5s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3ZM5 6.5v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5M5 11.5v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z',
  volume: 'M11 5L6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12',
  mute: 'M11 5L6 9H3v6h3l5 4V5zM16 9l5 6M21 9l-5 6',
  palette: 'M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.3-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.2c2.1 0 3.8-1.7 3.8-3.8C21 6.7 17 3 12 3zM7.5 11.5h.01M10.5 7.5h.01M14.5 7.5h.01M16.5 11.5h.01',
  sparkles: 'M12 3l1.8 4.8L18.5 9.5l-4.7 1.7L12 16l-1.8-4.8L5.5 9.5l4.7-1.7L12 3zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20a7 7 0 0 1 14 0',
  users: 'M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM16.5 12a2.8 2.8 0 1 0 0-5.6M3.5 19.5a6 6 0 0 1 12 0M15.5 19.5a4.5 4.5 0 0 1 5-4.3',
  crown: 'M3.5 18.5h17l-1.5-10-4.5 4L12 5.5l-2.5 7-4.5-4-1.5 10z',
  swords: 'M14.5 3.5l6 6L9 21H3v-6L14.5 3.5zM5 13l6 6M3.5 5.5l4 4M15.5 17.5l3 3',
  shield: 'M12 3.5l7 3v5.5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6.5l7-3z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  sliders: 'M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12M19 17h1M14 5v4M8 10v4M16 15v4',
  trash: 'M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  eye: 'M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  edit: 'M4 20h4l10.5-10.5a2 2 0 0 0-2.8-2.8L5.2 17.2 4 20zM13.5 7l3.5 3.5',
  medal: 'M12 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM9 14l-1.5 6.5L12 18l4.5 2.5L15 14',
  folder: 'M3.5 6.5a2 2 0 0 1 2-2h4.2l2 2h6.8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-11z',
  learn: 'M2.5 9.5 12 5l9.5 4.5L12 14 2.5 9.5ZM6 11.5v5c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-5M20 10.5v5.5',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  scale: 'M12 4v16M5 7h14M7 7l-3 6h6l-3-6ZM17 7l-3 6h6l-3-6ZM8 20h8',
} as const;

export type IconName = keyof typeof PATHS;

interface Props extends Omit<SVGProps<SVGSVGElement>, 'name'> { name: IconName; size?: number }

export function Icon({ name, size = 18, ...rest }: Props) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
