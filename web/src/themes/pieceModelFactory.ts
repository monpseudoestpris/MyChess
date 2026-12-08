import { ProceduralStauntonProvider, type PieceSetProvider } from './stauntonGeometry3d';
import { ProceduralGreekProvider } from './greekGeometry3d';
import { ProceduralRomanProvider } from './romanGeometry3d';
import { ProceduralMedievalProvider } from './medievalGeometry3d';
import { ProceduralLotrProvider } from './lotrGeometry3d';
import { ProceduralGothicUndeadProvider } from './gothicUndeadGeometry3d';
import { ProceduralBloodBowlProvider } from './bloodBowlGeometry3d';
import { ProceduralFiligreeProvider } from './filigreeGeometry3d';
import { CisAjayGltfPieceProvider, IbraJsonPieceProvider } from './externalPieceProviders';
import { MorphPieceSetProvider } from './morphChessProvider';

/** Instancie le fournisseur 3D correspondant à l'identifiant du registre `pieceModelRegistry`. */
export function createPieceSetProvider(modelId: string): PieceSetProvider {
  switch (modelId) {
    case 'procedural-greek':
      return new ProceduralGreekProvider();
    case 'procedural-roman':
      return new ProceduralRomanProvider();
    case 'procedural-medieval':
      return new ProceduralMedievalProvider();
    case 'procedural-lotr':
      return new ProceduralLotrProvider();
    case 'procedural-gothic-undead':
      return new ProceduralGothicUndeadProvider();
    case 'procedural-bloodbowl':
      return new ProceduralBloodBowlProvider();
    case 'procedural-filigree':
      return new ProceduralFiligreeProvider();
    case 'ibra-classic':
      return new IbraJsonPieceProvider('classic', 'Classic (3D maillé)');
    case 'ibra-iconic':
      return new IbraJsonPieceProvider('iconic', 'Iconic (moderne)');
    case 'ibra-minions':
      return new IbraJsonPieceProvider('minions', 'Minions');
    case 'cis-ajay-gltf':
      return new CisAjayGltfPieceProvider();
    case 'morph-ruby':
      return new MorphPieceSetProvider('ruby');
    case 'morph-night-oath':
      return new MorphPieceSetProvider('night-oath');
    case 'procedural-staunton':
    default:
      return new ProceduralStauntonProvider();
  }
}
