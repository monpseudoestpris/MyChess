import type { SVGProps } from 'react';

/** Jeu d'icônes unique : trait 1.6, extrémités arrondies, grille 24. */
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
  cube: 'M12 3.5 19.5 8v8L12 20.5 4.5 16V8zM4.8 8.2 12 12.5l7.2-4.3M12 12.5v8',
  board: 'M4 4h16v16H4zM4 12h16M12 4v16M4 8h4M16 8h4M8 16h4M12 16h4',
  arrows: 'M5 19 18 6M18 6h-6M18 6v6',
  terminal: 'M4 5h16v14H4zM7.5 10l3 2.5-3 2.5M12.5 15h4',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  reset: 'M5 12a7 7 0 1 1 2.1 5M5 12V7M5 12h5',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 13v4M9 20h6M10 17h4',
  puzzle: 'M9 4h6v2.5a1.5 1.5 0 1 0 0 3V12h-2.5a1.5 1.5 0 1 0-3 0H7V9.5a1.5 1.5 0 1 1 0-3V4h2ZM7 12v8h10v-8',
  book: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22V5.5ZM20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5A2.5 2.5 0 0 1 20 22V5.5Z',
  endgame: 'M12 3v3M10.5 4.5h3M6.5 18.5h11M7.5 15.5h9M8 15.5l-1.5-6 3.5 2.5L12 7.5l2 4.5 3.5-2.5-1.5 6',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z',
} as const;

export type IconName = keyof typeof PATHS;

interface Props extends Omit<SVGProps<SVGSVGElement>, 'name'> { name: IconName; size?: number }

export function Icon({ name, size = 18, ...rest }: Props) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
