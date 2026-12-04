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
  };
}
