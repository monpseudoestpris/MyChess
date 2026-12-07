export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PieceColor = 'w' | 'b';

export interface SurfaceMaterialSpec {
  kind: 'wood' | 'marble' | 'slate' | 'metal' | 'plain';
  base: string;
  accent?: string;
  roughness: number;
  metalness: number;
  /** URL de texture externe optionnelle (extension future) */
  textureUrl?: string;
}

export interface BoardThemeDefinition {
  id: string;
  name: string;
  description: string;
  palette2d: {
    lightSquare: string;
    darkSquare: string;
    frameBg: string;
    coordLight: string;
    coordDark: string;
    lastMoveHighlight: string;
    legalMoveDot: string;
    checkHighlight: string;
  };
  scene3d: {
    lightSquareMaterial: SurfaceMaterialSpec;
    darkSquareMaterial: SurfaceMaterialSpec;
    frameMaterial: SurfaceMaterialSpec;
    whitePieceMaterial: SurfaceMaterialSpec;
    blackPieceMaterial: SurfaceMaterialSpec;
    lightingPreset: 'studio-warm' | 'tournament-crisp' | 'slate-dramatic';
    environmentBg: string;
    boardBevelHeight: number;
    /** Plateau 3D sculptural dédié (ex. Morph Chess, Acropole Romaine, Citadelle Médiévale, Terre du Milieu, Bureau d'Étude) remplaçant la géométrie standard. */
    customBoard3d?: 'dusk-mirror' | 'midnight-silver' | 'acropolis-roman' | 'medieval-fortress' | 'middle-earth-mordor' | 'study-desk';
  };
}

export interface PieceStylePalette2d {
  /** 3 stops de dégradé [clair, milieu, ombre] pour les pièces blanches */
  whiteGradient: [string, string, string];
  /** 3 stops de dégradé [clair, milieu, ombre] pour les pièces noires */
  blackGradient: [string, string, string];
  whiteStroke: string;
  blackStroke: string;
  whiteAccent: string;
  blackAccent: string;
  strokeWidth: number;
  shadow: boolean;
}

export interface PieceStyleDefinition {
  id: string;
  name: string;
  description: string;
  palette2d: PieceStylePalette2d;
  scene3d: {
    whitePieceMaterial: SurfaceMaterialSpec;
    blackPieceMaterial: SurfaceMaterialSpec;
  };
}
