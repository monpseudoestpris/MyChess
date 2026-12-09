import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { BoardThemeDefinition, PieceColor, PieceStyleDefinition } from '@rcg/shared';
import { createMaterial, disposeMaterial } from '../../themes/proceduralTextures3d';
import { ProceduralStauntonProvider, type PieceSetProvider } from '../../themes/stauntonGeometry3d';
import { createPieceSetProvider } from '../../themes/pieceModelFactory';
import { DEFAULT_PIECE_MODEL_ID } from '../../themes/pieceModelRegistry';
import { createMorphBoard3D, type CustomBoard3DInstance } from '../../themes/morphChessProvider';
import { createAcropolisBoard3D } from '../../themes/acropolisBoard3d';
import { createMedievalBoard3D } from '../../themes/medievalBoard3d';
import { createLotrBoard3D } from '../../themes/lotrBoard3d';
import { createStudyDeskBoard3D } from '../../themes/studyDeskBoard3d';
import { arrowSpecColor, parseFenPieces, type ArrowSpec, type BoardMove, type SquareHighlight } from '../board/boardTypes';
import {
  createDragOrigin,
  hasExceededDragThreshold,
  isPrimaryPointerEvent,
  resolveDropOutcome,
  type DragOrigin,
} from '../board/boardDrag';
import { computePieceAnimations } from '../board/pieceAnimation';

const FILES = 'abcdefgh';
export type CameraPreset = 'white' | 'black' | 'iso' | 'top';

export interface SceneCallbacks {
  onMove: (m: BoardMove) => void;
  legalTargets: (from: string) => string[];
  needsPromotion: (from: string, to: string) => boolean;
  getHumanSide: () => PieceColor | null;
  isInteractive: () => boolean;
  requestPromotion: (from: string, to: string) => void;
}

interface Tween { obj: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; t0: number; dur: number; arcHeight: number }

interface Drag3D {
  origin: DragOrigin;
  obj: THREE.Object3D;
  targetPos: THREE.Vector3;
  hoverSquare: string | null;
}

const LIGHT_PRESETS = {
  'studio-warm': { amb: 0xffe9cc, ambI: 0.28, sun: 0xfff1d6, sunI: 2.7, fill: 0x8aa0c0, fillI: 0.32 },
  'tournament-crisp': { amb: 0xffffff, ambI: 0.32, sun: 0xffffff, sunI: 2.3, fill: 0xdce8ff, fillI: 0.32 },
  'slate-dramatic': { amb: 0x6b7a90, ambI: 0.22, sun: 0xffe2a8, sunI: 3.1, fill: 0x405070, fillI: 0.26 },
} as const;

export const squareToWorld = (sq: string): THREE.Vector3 =>
  new THREE.Vector3(FILES.indexOf(sq[0] as string) - 3.5, 0, 3.5 - (Number(sq[1]) - 1));

export function worldToSquare(x: number, z: number): string | null {
  const f = Math.floor(x + 4), r = Math.floor(4 - z);
  if (f < 0 || f > 7 || r < 0 || r > 7) return null;
  return `${FILES[f]}${r + 1}`;
}

export class ChessScene3D {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  private controls: OrbitControls;
  private raf = 0;
  private ro: ResizeObserver;
  private provider: PieceSetProvider = new ProceduralStauntonProvider();
  private providerCache = new Map<string, PieceSetProvider>([[DEFAULT_PIECE_MODEL_ID, this.provider]]);
  private modelLoadGen = 0;
  private customBoard: CustomBoard3DInstance | null = null;
  private surfaceY = 0;
  private boardGroup = new THREE.Group();
  private lightsGroup = new THREE.Group();
  private pieceGroup = new THREE.Group();
  private overlayGroup = new THREE.Group();
  private pieces = new Map<string, THREE.Object3D>();
  private materials: THREE.Material[] = [];
  private pieceMaterials: THREE.Material[] = [];
  private pieceMats: { w: THREE.Material; b: THREE.Material } | null = null;
  private tweens: Tween[] = [];
  private theme: BoardThemeDefinition | null = null;
  private pieceStyle: PieceStyleDefinition | null = null;
  private fen = '';
  private selected: string | null = null;
  private lastMove: { from: string; to: string } | null = null;
  private checkSquare: string | null = null;
  private arrows: ArrowSpec[] = [];
  private squareHighlights: readonly SquareHighlight[] = [];
  private raycaster = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private dragging: Drag3D | null = null;
  private lastDragDrop: { from: string; to: string; pos: THREE.Vector3; t0: number } | null = null;
  private hoverPlayable = false;
  private disposed = false;
  private reflectionTex: THREE.Texture | null = null;
  private contactShadowGeo: THREE.PlaneGeometry;
  private contactShadowMat: THREE.MeshBasicMaterial;

  constructor(private readonly container: HTMLElement, private readonly cb: SceneCallbacks) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    // Carte de réflexion neutre (studio) pour les vernis et métaux
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.reflectionTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    Object.assign(this.scene, { environment: this.reflectionTex, environmentIntensity: 0.35 });
    pmrem.dispose();
    // Ombre de contact douce partagée sous la base de chaque pièce
    const csCanvas = document.createElement('canvas');
    csCanvas.width = csCanvas.height = 128;
    const csCtx = csCanvas.getContext('2d') as CanvasRenderingContext2D;
    const grad = csCtx.createRadialGradient(64, 64, 10, 64, 64, 60);
    grad.addColorStop(0, 'rgba(0,0,0,0.46)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    csCtx.fillStyle = grad;
    csCtx.fillRect(0, 0, 128, 128);
    const csTex = new THREE.CanvasTexture(csCanvas);
    this.contactShadowGeo = new THREE.PlaneGeometry(0.92, 0.92);
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: csTex, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.touchAction = 'none';
    this.scene.add(this.boardGroup, this.lightsGroup, this.pieceGroup, this.overlayGroup);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 22;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.08;
    this.controls.enablePan = false;
    this.resize();
    this.setCameraPreset('white');

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMoveEvt);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onCancel);
    el.addEventListener('lostpointercapture', this.onCancel);
    el.addEventListener('pointerleave', this.onLeave);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    this.loop();
  }

  // ---------- thème ----------
  setTheme(theme: BoardThemeDefinition): void {
    if (this.theme?.id === theme.id) return;
    this.theme = theme;
    if (this.customBoard) {
      this.customBoard.dispose();
      this.customBoard = null;
    }
    this.clearGroup(this.boardGroup, true);
    for (const m of this.materials) disposeMaterial(m);
    this.materials = [];
    const s = theme.scene3d;
    const { environmentBg, boardBevelHeight, lightingPreset } = s;
    this.applyPieceMaterials();

    if (s.customBoard3d) {
      const board3d = s.customBoard3d === 'acropolis-roman'
        ? createAcropolisBoard3D()
        : s.customBoard3d === 'medieval-fortress'
          ? createMedievalBoard3D()
          : s.customBoard3d === 'middle-earth-mordor'
            ? createLotrBoard3D()
            : s.customBoard3d === 'study-desk'
              ? createStudyDeskBoard3D()
              : createMorphBoard3D(s.customBoard3d, this.renderer);
      this.customBoard = board3d;
      this.surfaceY = board3d.surfaceHeight;
      this.plane.constant = -this.surfaceY;
      this.boardGroup.add(board3d.group);
      // Plan ShadowMaterial transparent pour recevoir les ombres portées même sur les shaders custom (ex. Dusk Mirror)
      const shadowCatcherMat = new THREE.ShadowMaterial({ opacity: 0.42 });
      this.materials.push(shadowCatcherMat);
      const shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), shadowCatcherMat);
      shadowCatcher.rotation.x = -Math.PI / 2;
      shadowCatcher.position.y = this.surfaceY + 0.0015;
      shadowCatcher.receiveShadow = true;
      this.boardGroup.add(shadowCatcher);
      const table = createMaterial({ kind: 'plain', base: environmentBg, roughness: 0.9, metalness: 0 });
      this.materials.push(table);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), table);
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = s.customBoard3d === 'medieval-fortress' ? -1.49 : -0.73;
      ground.receiveShadow = true;
      this.boardGroup.add(ground);
      this.scene.fog = null;
    } else {
      this.surfaceY = 0;
      this.plane.constant = 0;
      const lights = [11, 12, 13, 14].map((seed) => createMaterial(s.lightSquareMaterial, seed));
      const darks = [21, 22, 23, 24].map((seed) => createMaterial(s.darkSquareMaterial, seed));
      const frame = createMaterial(s.frameMaterial, 33, 3);
      this.materials.push(...lights, ...darks, frame);

      const sqGeo = new THREE.BoxGeometry(1, 0.2, 1);
      for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
        const variant = (f * 3 + r * 5) & 3;
        const mat = (f + r) % 2 === 0 ? darks[variant]! : lights[variant]!;
        const mesh = new THREE.Mesh(sqGeo, mat);
        mesh.position.set(f - 3.5, -0.1, 3.5 - r);
        mesh.receiveShadow = true;
        this.boardGroup.add(mesh);
      }
      // dalle du cadre, juste sous le plan des cases
      const slabH = boardBevelHeight + 0.2;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(9.6, slabH, 9.6), frame);
      slab.position.y = -0.01 - slabH / 2;
      slab.castShadow = true;
      slab.receiveShadow = true;
      this.boardGroup.add(slab);
      // table sous le plateau + liseré doré autour des cases
      const table = createMaterial({ kind: 'plain', base: new THREE.Color(environmentBg).multiplyScalar(1.5).getStyle(), roughness: 0.85, metalness: 0 });
      const inlay = createMaterial({ kind: 'plain', base: '#c9a24a', roughness: 0.28, metalness: 0.9 });
      this.materials.push(table, inlay);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), table);
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -slabH - 0.012;
      ground.receiveShadow = true;
      this.boardGroup.add(ground);
      this.scene.fog = new THREE.Fog(environmentBg, 16, 38);
      const inlays: Array<[number, number, number, number]> = [[8.16, 0.07, 0, -4.035], [8.16, 0.07, 0, 4.035], [0.07, 8.16, -4.035, 0], [0.07, 8.16, 4.035, 0]];
      for (const [iw, id, x, z] of inlays) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(iw, 0.02, id), inlay);
        bar.position.set(x, 0.0, z);
        bar.receiveShadow = true;
        this.boardGroup.add(bar);
      }
      // liseré surélevé au bord extérieur
      const rimH = 0.12;
      const rims: Array<[number, number, number, number]> = [[9.6, 0.2, 0, -4.7], [9.6, 0.2, 0, 4.7], [0.2, 9.6, -4.7, 0], [0.2, 9.6, 4.7, 0]];
      for (const [rw, rd, x, z] of rims) {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(rw, rimH, rd), frame);
        rim.position.set(x, rimH / 2 - 0.01, z);
        rim.castShadow = true;
        rim.receiveShadow = true;
        this.boardGroup.add(rim);
      }
      this.addCoordinates(new THREE.Color(s.frameMaterial.base).getHSL({ h: 0, s: 0, l: 0 }).l > 0.35 ? '#241a06' : '#e8e2d4');
    }

    this.scene.background = new THREE.Color(environmentBg);
    this.applyLighting(lightingPreset);
    this.clearGroup(this.pieceGroup, false);
    this.pieces.clear();
    if (this.fen) this.setPosition(this.fen, this.lastMove);
  }

  async setPieceModel(modelId: string): Promise<void> {
    if (this.provider.id === modelId) return;
    const gen = ++this.modelLoadGen;
    let next = this.providerCache.get(modelId);
    if (!next) {
      next = createPieceSetProvider(modelId);
      this.providerCache.set(modelId, next);
    }
    try {
      if (next.preload) await next.preload(this.renderer);
    } catch (err) {
      console.error(`Échec du chargement du modèle 3D "${modelId}" :`, err);
      return;
    }
    if (this.disposed || gen !== this.modelLoadGen) return;
    this.provider = next;
    if (this.pieceStyle) this.provider.setStylePalette?.(this.pieceStyle.id);
    this.clearGroup(this.pieceGroup, false);
    this.pieces.clear();
    if (this.fen) this.setPosition(this.fen, this.lastMove);
  }

  setPieceStyle(style: PieceStyleDefinition): void {
    if (this.pieceStyle?.id === style.id) return;
    this.pieceStyle = style;
    this.provider.setStylePalette?.(style.id);
    this.applyPieceMaterials();
    this.clearGroup(this.pieceGroup, false);
    this.pieces.clear();
    if (this.fen) this.setPosition(this.fen, this.lastMove);
  }

  private applyPieceMaterials(): void {
    const src = this.pieceStyle?.scene3d ?? this.theme?.scene3d;
    if (!src) return;
    for (const m of this.pieceMaterials) disposeMaterial(m);
    const w = createMaterial(src.whitePieceMaterial, 44, 2);
    const b = createMaterial(src.blackPieceMaterial, 55, 2);
    this.pieceMaterials = [w, b];
    this.pieceMats = { w, b };
  }

  private addCoordinates(textColor: string): void {
    const mk = (text: string, x: number, z: number) => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d') as CanvasRenderingContext2D;
      g.fillStyle = textColor;
      g.font = 'bold 40px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 32, 34);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
      this.materials.push(mat);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.002, z);
      this.boardGroup.add(m);
    };
    for (let i = 0; i < 8; i++) {
      mk(FILES[i] as string, i - 3.5, 4.35);
      mk(FILES[i] as string, i - 3.5, -4.35);
      mk(String(i + 1), -4.35, 3.5 - i);
      mk(String(i + 1), 4.35, 3.5 - i);
    }
  }

  private applyLighting(preset: keyof typeof LIGHT_PRESETS): void {
    this.clearGroup(this.lightsGroup, false);
    const cfg = LIGHT_PRESETS[preset];
    this.lightsGroup.add(new THREE.AmbientLight(cfg.amb, cfg.ambI));
    const sun = new THREE.DirectionalLight(cfg.sun, cfg.sunI);
    sun.position.set(-7.5, 9.2, 6.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -7.5; sc.right = sc.top = 7.5; sc.near = 1; sc.far = 35;
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 2.5;
    const fill = new THREE.DirectionalLight(cfg.fill, cfg.fillI);
    fill.position.set(8, 6, -6);
    this.lightsGroup.add(sun, fill);
  }

  private squarePos(sq: string, dy = 0): THREE.Vector3 {
    const v = squareToWorld(sq);
    v.y = this.surfaceY + dy;
    return v;
  }

  // ---------- position ----------
  setPosition(fen: string, lastMove: { from: string; to: string } | null): void {
    const prevFen = this.fen;
    this.fen = fen;
    this.lastMove = lastMove;
    if (!this.pieceMats) return;
    if (prevFen === fen && this.pieces.size > 0) {
      this.drawOverlay();
      return;
    }
    const target = new Map(parseFenPieces(fen).map((p) => [p.square, p]));
    const old = this.pieces;
    const next = new Map<string, THREE.Object3D>();
    const anims = computePieceAnimations(prevFen, fen, lastMove);
    const same = (o: THREE.Object3D | undefined, sq: string) => {
      const t = target.get(sq);
      return !!o && !!t && o.userData.type === t.type && o.userData.color === t.color;
    };
    const now = performance.now();
    const drop = this.lastDragDrop;
    this.lastDragDrop = null;
    for (const anim of anims) {
      const obj = old.get(anim.from);
      const isDroppedPiece = drop !== null && drop.from === anim.from && drop.to === anim.to;
      if (obj && same(obj, anim.to) && !next.has(anim.to)) {
        old.delete(anim.from);
        this.tweens = this.tweens.filter((t) => t.obj !== obj);
        const startPos = isDroppedPiece ? drop.pos.clone() : obj.position.clone();
        this.tweens.push({
          obj,
          from: startPos,
          to: this.squarePos(anim.to),
          t0: now,
          dur: isDroppedPiece ? 115 : 260,
          arcHeight: isDroppedPiece ? 0 : 0.35,
        });
        next.set(anim.to, obj);
      } else if (obj && !next.has(anim.to)) {
        // Cas promotion / dé-promotion : on crée le nouveau modèle à la case de départ puis on l'anime
        const p = target.get(anim.to);
        if (p) {
          old.delete(anim.from);
          this.pieceGroup.remove(obj);
          this.tweens = this.tweens.filter((t) => t.obj !== obj);
          const mesh = this.provider.createPiece(p.type, this.pieceMats[p.color], p.color);
          const contact = new THREE.Mesh(this.contactShadowGeo, this.contactShadowMat);
          contact.rotation.x = -Math.PI / 2;
          contact.position.y = 0.002;
          contact.renderOrder = 1;
          mesh.add(contact);
          mesh.userData = { type: p.type, color: p.color, contactShadow: contact };
          mesh.rotation.y = p.color === 'b' ? Math.PI : 0;
          mesh.position.copy(obj.position);
          this.pieceGroup.add(mesh);
          this.tweens.push({ obj: mesh, from: obj.position.clone(), to: this.squarePos(anim.to), t0: now, dur: 260, arcHeight: 0.35 });
          next.set(anim.to, mesh);
        }
      }
    }
    for (const [sq, p] of target) {
      if (next.has(sq)) continue;
      const o = old.get(sq);
      if (same(o, sq)) { next.set(sq, o as THREE.Object3D); old.delete(sq); continue; }
      const mesh = this.provider.createPiece(p.type, this.pieceMats[p.color], p.color);
      const contact = new THREE.Mesh(this.contactShadowGeo, this.contactShadowMat);
      contact.rotation.x = -Math.PI / 2;
      contact.position.y = 0.002;
      contact.renderOrder = 1;
      mesh.add(contact);
      mesh.userData = { type: p.type, color: p.color, contactShadow: contact };
      mesh.rotation.y = p.color === 'b' ? Math.PI : 0;
      mesh.position.copy(this.squarePos(sq));
      this.pieceGroup.add(mesh);
      next.set(sq, mesh);
    }
    for (const o of old.values()) { this.pieceGroup.remove(o); this.tweens = this.tweens.filter((t) => t.obj !== o); }
    this.pieces = next;
    this.selected = null;
    this.drawOverlay();
  }

  setHighlights(check: string | null, arrows: ArrowSpec[], squareHighlights?: readonly SquareHighlight[]): void {
    this.checkSquare = check;
    this.arrows = arrows;
    this.squareHighlights = squareHighlights ?? [];
    this.drawOverlay();
  }

  private drawOverlay(): void {
    this.clearGroup(this.overlayGroup, true);
    const flat = (sq: string, color: number, opacity: number) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(0.98, 0.98),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.copy(this.squarePos(sq, 0.004));
      this.overlayGroup.add(m);
    };
    if (this.lastMove) { flat(this.lastMove.from, 0xffd60a, 0.35); flat(this.lastMove.to, 0xffd60a, 0.45); }
    for (const h of this.squareHighlights) {
      let hex = 0xe5c481;
      try { hex = new THREE.Color(h.color).getHex(); } catch { /* fallback or */ }
      flat(h.square, hex, h.opacity ?? 0.36);
      if (h.badge) {
        const badgeSprite = this.createArrowLabelSprite(h.badge, h.color.startsWith('#') ? h.color : '#e5c481');
        if (badgeSprite) {
          const p = this.squarePos(h.square, 0.12);
          badgeSprite.position.set(p.x + 0.28, p.y, p.z - 0.28);
          badgeSprite.scale.set(0.46, 0.2, 1);
          this.overlayGroup.add(badgeSprite);
        }
      }
    }
    if (this.checkSquare) flat(this.checkSquare, 0xdc2626, 0.6);
    if (this.selected) {
      flat(this.selected, 0xffd60a, 0.5);
      const legal = this.cb.legalTargets(this.selected);
      for (const t of legal) {
        const dot = new THREE.Mesh(
          new THREE.CircleGeometry(this.pieces.has(t) ? 0.42 : 0.15, 24),
          new THREE.MeshBasicMaterial({ color: 0x1b1b1b, transparent: true, opacity: 0.4, depthWrite: false }),
        );
        dot.rotation.x = -Math.PI / 2;
        dot.position.copy(this.squarePos(t, 0.006));
        this.overlayGroup.add(dot);
      }
      const hoverSq = this.dragging?.origin.moved ? this.dragging.hoverSquare : null;
      if (hoverSq && hoverSq !== this.selected && legal.includes(hoverSq)) {
        flat(hoverSq, 0xe3c07b, 0.34);
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.41, 0.48, 32),
          new THREE.MeshBasicMaterial({ color: 0xf4d892, transparent: true, opacity: 0.9, depthWrite: false }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.copy(this.squarePos(hoverSq, 0.008));
        this.overlayGroup.add(ring);
      }
    }
    for (const a of this.arrows) {
      const from = this.squarePos(a.from, 0.065), to = this.squarePos(a.to, 0.065);
      const dir = to.clone().sub(from);
      const len = dir.length();
      if (len < 0.05) continue;
      dir.normalize();
      const cssColor = arrowSpecColor(a);
      const color = Number.parseInt(cssColor.slice(1), 16);
      const headLen = Math.min(0.38, len * 0.44);
      const headR = 0.165 - Math.min(a.rank, 2) * 0.015;
      const shaftR = 0.055 - Math.min(a.rank, 2) * 0.006;
      const totalLen = Math.max(headLen + 0.08, len - 0.14);
      const shaftLen = totalLen - headLen;

      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: a.rank === 0 ? 0.24 : 0.14,
        roughness: 0.34,
        metalness: 0.24,
        transparent: true,
        opacity: a.rank === 0 ? 0.94 : 0.78,
      });

      const base = new THREE.Mesh(new THREE.CylinderGeometry(shaftR * 1.9, shaftR * 2.1, 0.032, 20), mat);
      base.position.copy(from);
      base.castShadow = true;
      this.overlayGroup.add(base);

      const arrowGroup = new THREE.Group();
      arrowGroup.position.copy(from);
      arrowGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(shaftR, shaftR, shaftLen, 16), mat);
      shaft.position.y = shaftLen / 2;
      shaft.castShadow = true;
      arrowGroup.add(shaft);

      const head = new THREE.Mesh(new THREE.ConeGeometry(headR, headLen, 20), mat);
      head.position.y = shaftLen + headLen / 2;
      head.castShadow = true;
      arrowGroup.add(head);

      this.overlayGroup.add(arrowGroup);

      if (a.label) {
        const sprite = this.createArrowLabelSprite(a.label, cssColor);
        if (sprite) {
          sprite.position.lerpVectors(from, to, 0.54);
          sprite.position.y += 0.26;
          this.overlayGroup.add(sprite);
        }
      }
    }
  }

  private createArrowLabelSprite(label: string, cssColor: string): THREE.Sprite | null {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 64;
    const g = c.getContext('2d');
    if (!g) return null;
    g.fillStyle = 'rgba(13, 16, 14, 0.9)';
    g.strokeStyle = cssColor;
    g.lineWidth = 6;
    g.beginPath();
    g.roundRect(8, 8, 144, 48, 16);
    g.fill();
    g.stroke();
    g.fillStyle = cssColor;
    g.font = 'bold 30px ui-monospace, Menlo, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, 80, 34);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(0.75, 0.3, 1);
    sprite.renderOrder = 20;
    return sprite;
  }

  // ---------- caméra ----------
  setCameraPreset(p: CameraPreset): void {
    const pos = { white: [0, 8.4, 9.2], black: [0, 8.4, -9.2], iso: [7.2, 8, 7.2], top: [0, 13.5, 0.01] }[p];
    // Plus la fenêtre est large/courte, plus on recule pour garder le cadre complet.
    const k = Math.min(1.45, Math.max(1, 1.7 / this.camera.aspect));
    this.camera.position.set((pos[0] as number) * k, (pos[1] as number) * k, (pos[2] as number) * k);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  // ---------- interaction ----------
  private setRayFromPointer(e: PointerEvent): void {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
  }

  private pickSquare(e: PointerEvent): { sq: string | null; point: THREE.Vector3 | null } {
    this.setRayFromPointer(e);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.plane, hit)) return { sq: null, point: null };
    return { sq: worldToSquare(hit.x, hit.z), point: hit };
  }

  /** Raycast direct sur les meshes 3D des pièces (indispensable pour saisir la tête d'un Roi/Dame en perspective). */
  private pickPieceSquare(e: PointerEvent, onlyHuman: boolean): string | null {
    this.setRayFromPointer(e);
    const human = this.cb.getHumanSide();
    const candidates: THREE.Object3D[] = [];
    const objToSquare = new Map<THREE.Object3D, string>();
    for (const [sq, obj] of this.pieces) {
      if (onlyHuman && obj.userData.color !== human) continue;
      candidates.push(obj);
      objToSquare.set(obj, sq);
    }
    if (candidates.length === 0) return null;
    const hits = this.raycaster.intersectObjects(candidates, true);
    for (const hit of hits) {
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        const sq = objToSquare.get(cur);
        if (sq) return sq;
        cur = cur.parent;
      }
    }
    return null;
  }

  private canPick(sq: string | null): boolean {
    if (!sq) return false;
    const o = this.pieces.get(sq);
    return this.cb.isInteractive() && !!o && o.userData.color === this.cb.getHumanSide();
  }

  private updateCursor(): void {
    const el = this.renderer.domElement;
    if (this.dragging?.origin.moved) el.style.cursor = 'grabbing';
    else if (this.hoverPlayable) el.style.cursor = 'grab';
    else el.style.cursor = '';
  }

  private snapBackPiece(from: string, obj: THREE.Object3D): void {
    const home = this.squarePos(from);
    this.tweens = this.tweens.filter((t) => t.obj !== obj);
    if (obj.position.distanceTo(home) < 0.02) {
      obj.position.copy(home);
      this.syncContactShadow(obj);
      return;
    }
    this.tweens.push({
      obj,
      from: obj.position.clone(),
      to: home,
      t0: performance.now(),
      dur: 140,
      arcHeight: 0.08,
    });
  }

  private attempt(from: string, to: string, dropPos?: THREE.Vector3): void {
    this.selected = null;
    this.dragging = null;
    this.controls.enabled = true;
    this.updateCursor();
    if (from !== to && this.cb.legalTargets(from).includes(to)) {
      if (this.cb.needsPromotion(from, to)) {
        const obj = this.pieces.get(from);
        if (obj) this.snapBackPiece(from, obj);
        this.cb.requestPromotion(from, to);
      } else {
        if (dropPos) this.lastDragDrop = { from, to, pos: dropPos.clone(), t0: performance.now() };
        this.cb.onMove({ from, to });
      }
    } else {
      const obj = this.pieces.get(from);
      if (obj) this.snapBackPiece(from, obj);
    }
    this.drawOverlay();
  }

  private onDown = (e: PointerEvent): void => {
    if (!this.cb.isInteractive() || !isPrimaryPointerEvent(e)) return;
    const boardHit = this.pickSquare(e);
    const anyPieceSq = this.pickPieceSquare(e, false);

    // Clic sur une cible légale (case vide ou pièce adverse capturable) après sélection préalable
    if (this.selected) {
      const legal = this.cb.legalTargets(this.selected);
      const targetSq = (anyPieceSq && legal.includes(anyPieceSq))
        ? anyPieceSq
        : (boardHit.sq && legal.includes(boardHit.sq))
          ? boardHit.sq
          : null;
      if (targetSq) {
        this.attempt(this.selected, targetSq);
        return;
      }
    }

    // Priorité au raycast direct sur nos propres pièces 3D, puis repli sur la case au sol
    const ownPieceSq = this.pickPieceSquare(e, true) ?? (this.canPick(boardHit.sq) ? boardHit.sq : null);
    if (ownPieceSq && this.canPick(ownPieceSq)) {
      const obj = this.pieces.get(ownPieceSq) as THREE.Object3D;
      this.selected = ownPieceSq;
      this.tweens = this.tweens.filter((t) => t.obj !== obj);
      this.dragging = {
        origin: createDragOrigin(ownPieceSq, e.pointerId, e.clientX, e.clientY),
        obj,
        targetPos: obj.position.clone(),
        hoverSquare: ownPieceSq,
      };
      this.controls.enabled = false;
      this.renderer.domElement.setPointerCapture(e.pointerId);
      this.updateCursor();
    } else {
      this.selected = null;
    }
    this.drawOverlay();
  };

  private onMoveEvt = (e: PointerEvent): void => {
    const d = this.dragging;
    if (!d) {
      if (!this.cb.isInteractive()) {
        if (this.hoverPlayable) { this.hoverPlayable = false; this.updateCursor(); }
        return;
      }
      const ownSq = this.pickPieceSquare(e, true) ?? this.pickSquare(e).sq;
      const playable = this.canPick(ownSq);
      if (playable !== this.hoverPlayable) {
        this.hoverPlayable = playable;
        this.updateCursor();
      }
      return;
    }

    const { sq, point } = this.pickSquare(e);
    if (!point) return;

    if (!d.origin.moved) {
      if (!hasExceededDragThreshold(d.origin, e.clientX, e.clientY)) return;
      d.origin.moved = true;
      this.updateCursor();
    }

    d.targetPos.set(point.x, this.surfaceY + 0.48, point.z);
    if (d.hoverSquare !== sq) {
      d.hoverSquare = sq;
      this.drawOverlay();
    }
  };

  private onUp = (e: PointerEvent): void => {
    const d = this.dragging;
    if (!d) return;
    this.controls.enabled = true;
    this.dragging = null;
    if (this.renderer.domElement.hasPointerCapture(e.pointerId)) {
      this.renderer.domElement.releasePointerCapture(e.pointerId);
    }
    const { sq, point } = this.pickSquare(e);
    const outcome = resolveDropOutcome(d.origin, sq, this.cb.legalTargets(d.origin.from));
    if (outcome.kind === 'move') {
      if (point) {
        d.obj.position.set(point.x, Math.max(d.obj.position.y, this.surfaceY + 0.12), point.z);
        this.syncContactShadow(d.obj);
      }
      this.attempt(outcome.from, outcome.to, d.obj.position);
    } else if (outcome.kind === 'snap-back') {
      this.snapBackPiece(outcome.from, d.obj);
      this.updateCursor();
      this.drawOverlay();
    } else {
      d.obj.position.copy(this.squarePos(d.origin.from));
      this.syncContactShadow(d.obj);
      this.updateCursor();
      this.drawOverlay();
    }
  };

  private onCancel = (): void => {
    const d = this.dragging;
    if (!d) return;
    this.controls.enabled = true;
    this.dragging = null;
    this.snapBackPiece(d.origin.from, d.obj);
    this.updateCursor();
    this.drawOverlay();
  };

  private onLeave = (): void => {
    if (!this.dragging && this.hoverPlayable) {
      this.hoverPlayable = false;
      this.updateCursor();
    }
  };

  /** Maintient l'ombre de contact plaquée sur le plateau lorsque la pièce est soulevée ou en arc. */
  private syncContactShadow(obj: THREE.Object3D): void {
    const contact = obj.userData.contactShadow as THREE.Object3D | undefined;
    if (!contact) return;
    const lift = Math.max(0, obj.position.y - this.surfaceY);
    contact.position.y = 0.002 - lift;
    const spread = 1 + lift * 0.45;
    contact.scale.set(spread, spread, 1);
  }

  // ---------- boucle ----------
  private resize(): void {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    this.customBoard?.update?.(now * 0.001);
    if (this.dragging?.origin.moved) {
      const { obj, targetPos } = this.dragging;
      obj.position.x = targetPos.x;
      obj.position.z = targetPos.z;
      obj.position.y += (targetPos.y - obj.position.y) * 0.35;
      this.syncContactShadow(obj);
    }
    if (this.lastDragDrop && now - this.lastDragDrop.t0 > 180) {
      const pending = this.lastDragDrop;
      this.lastDragDrop = null;
      const obj = this.pieces.get(pending.from);
      if (obj) this.snapBackPiece(pending.from, obj);
    }
    this.tweens = this.tweens.filter((t) => {
      const k = Math.min(1, (now - t.t0) / t.dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      t.obj.position.lerpVectors(t.from, t.to, e);
      if (t.arcHeight > 0) {
        t.obj.position.y += Math.sin(Math.PI * e) * t.arcHeight;
      }
      this.syncContactShadow(t.obj);
      return k < 1;
    });
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  private clearGroup(g: THREE.Group, disposeGeo: boolean): void {
    for (const child of [...g.children]) {
      g.remove(child);
      if (!disposeGeo) continue;
      child.traverse((o) => {
        if (o instanceof THREE.ArrowHelper) { o.dispose(); return; }
        if (o instanceof THREE.Sprite) {
          o.material.map?.dispose();
          o.material.dispose();
          return;
        }
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | undefined;
        if (mat && !this.materials.includes(mat)) mat.dispose();
      });
    }
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onDown);
    el.removeEventListener('pointermove', this.onMoveEvt);
    el.removeEventListener('pointerup', this.onUp);
    el.removeEventListener('pointercancel', this.onCancel);
    el.removeEventListener('lostpointercapture', this.onCancel);
    el.removeEventListener('pointerleave', this.onLeave);
    this.controls.dispose();
    if (this.customBoard) {
      this.customBoard.dispose();
      this.customBoard = null;
    }
    this.clearGroup(this.boardGroup, true);
    this.clearGroup(this.overlayGroup, true);
    this.clearGroup(this.pieceGroup, false);
    for (const m of this.materials) disposeMaterial(m);
    for (const m of this.pieceMaterials) disposeMaterial(m);
    for (const p of this.providerCache.values()) p.dispose();
    this.providerCache.clear();
    this.contactShadowGeo.dispose();
    this.contactShadowMat.map?.dispose();
    this.contactShadowMat.dispose();
    this.reflectionTex?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    el.remove();
  }
}
