import Phaser from 'phaser';
import {
  DEFAULT_HOME_CLUSTER_ID,
  GRID_SIZE,
  INITIAL_CITY_STATE,
  INITIAL_CLUSTERS,
  PROTECTED_ZONE_TYPES,
  TOOL_COSTS,
  type ActivePOV,
  type BuildTool,
  type CityState,
  type ClusterUnit,
} from '../types';

const TILE_WIDTH = 64;
const TILE_HEIGHT = 32;
const HALF_W = TILE_WIDTH / 2;
const HALF_H = TILE_HEIGHT / 2;
const SLAB_DEPTH = 18;
const MIN_ZOOM = 0.65;
const MAX_ZOOM = 1.9;
const PAN_SPEED = 420;

/** Cozy TheoTown / Harvest Moon palette */
const PALETTE = {
  ink: 0x2c221e,
  cream: 0xfaf7f0,
  woodTan: 0xe8d8b9,
  paper: 0xf1ebdd,
  paperShade: 0xd9cdb4,
  terracotta: 0xd94e34,
  terracottaDark: 0xb23b24,
  moss: 0x4b8753,
  mossDark: 0x35643c,
  mossBright: 0x6ca868,
  mustard: 0xe0a526,
  mustardDark: 0xb47f16,
  // Warm textured meadow grass tones
  grassA: 0xc8d99a,
  grassB: 0xbfd190,
  grassC: 0xcfdca1,
  grassTuft: 0x9bb36b,
  flowerA: 0xf6c270,
  flowerB: 0xfaf7f0,
  flowerC: 0xe87d65,
  // Island cliff earth
  earthLeft: 0xa48966,
  earthRight: 0x826b4e,
  earthDeep: 0x66523a,
  // Road & sidewalk
  sidewalk: 0xd8cebc,
  road: 0x6f6a63,
  roadDark: 0x5c5751,
  roadMarking: 0xfaf3df,
  // Architectural tones
  slateRoof: 0x4a5568,
  slateRoofDark: 0x343d4d,
  brick: 0xc76d50,
  brickDark: 0xa2523a,
  windowLit: 0xffe094,
  windowGlow: 0xffc857,
  water: 0x6eaec4,
  waterHighlight: 0xa4d7e6,
  rock: 0x8e8b82,
  rockDark: 0x6c6961,
} as const;

interface IsoBoxColors {
  top: number;
  left: number;
  right: number;
}

export interface HoverPayload {
  cluster: ClusterUnit | null;
  screenX: number;
  screenY: number;
}

interface AmbientWalker {
  col: number;
  row: number;
  dirCol: number;
  dirRow: number;
  speed: number;
  color: number;
  isVehicle: boolean;
  progress: number;
}

interface FloatingIndicator {
  x: number;
  y: number;
  textObj: Phaser.GameObjects.Text;
  life: number;
  maxLife: number;
}

interface DecorItem {
  kind: 'pine' | 'oak' | 'bush' | 'rock' | 'flowers';
  col: number;
  row: number;
}

/** Varied deterministic foliage & props around the 20x20 island edges. */
const DECOR_ITEMS: readonly DecorItem[] = [
  { kind: 'pine', col: 1, row: 1 },
  { kind: 'oak', col: 2, row: 2 },
  { kind: 'bush', col: 3, row: 1 },
  { kind: 'pine', col: 5, row: 2 },
  { kind: 'flowers', col: 6, row: 3 },
  { kind: 'oak', col: 7, row: 1 },
  { kind: 'pine', col: 12, row: 2 },
  { kind: 'rock', col: 13, row: 3 },
  { kind: 'oak', col: 15, row: 1 },
  { kind: 'pine', col: 17, row: 2 },
  { kind: 'pine', col: 18, row: 4 },
  { kind: 'bush', col: 16, row: 5 },
  { kind: 'oak', col: 14, row: 4 },
  { kind: 'flowers', col: 13, row: 6 },
  { kind: 'pine', col: 1, row: 6 },
  { kind: 'oak', col: 2, row: 8 },
  { kind: 'bush', col: 2, row: 11 },
  { kind: 'pine', col: 1, row: 13 },
  { kind: 'flowers', col: 4, row: 12 },
  { kind: 'oak', col: 3, row: 15 },
  { kind: 'pine', col: 2, row: 17 },
  { kind: 'rock', col: 4, row: 16 },
  { kind: 'oak', col: 5, row: 17 },
  { kind: 'pine', col: 8, row: 16 },
  { kind: 'flowers', col: 9, row: 15 },
  { kind: 'oak', col: 11, row: 17 },
  { kind: 'pine', col: 14, row: 16 },
  { kind: 'bush', col: 15, row: 14 },
  { kind: 'oak', col: 17, row: 15 },
  { kind: 'pine', col: 18, row: 12 },
  { kind: 'oak', col: 17, row: 8 },
  { kind: 'pine', col: 18, row: 18 },
  { kind: 'rock', col: 0, row: 10 },
  { kind: 'bush', col: 4, row: 13 },
  { kind: 'oak', col: 13, row: 13 },
  { kind: 'flowers', col: 15, row: 12 },
  { kind: 'pine', col: 7, row: 5 },
  { kind: 'oak', col: 10, row: 5 },
  { kind: 'flowers', col: 7, row: 12 },
  { kind: 'bush', col: 12, row: 5 },
  { kind: 'pine', col: 0, row: 3 },
  { kind: 'oak', col: 19, row: 7 },
  { kind: 'pine', col: 19, row: 15 },
];

const DECOR_BY_COORD = new Map<string, DecorItem>(
  DECOR_ITEMS.map((item) => [`${item.col},${item.row}`, item]),
);

function isTypingInFormField(): boolean {
  const active = document.activeElement;
  if (!active) return false;
  const tag = active.tagName.toUpperCase();
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    active.getAttribute('contenteditable') === 'true'
  );
}

function tileHash(col: number, row: number): number {
  const n = Math.sin(col * 127.1 + row * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export class CityScene extends Phaser.Scene {
  private currentState: CityState = { ...INITIAL_CITY_STATE };
  private activePov: ActivePOV = 'government';
  private clusters: ClusterUnit[] = INITIAL_CLUSTERS.map((c) => ({ ...c }));
  private clusterMap = new Map<string, ClusterUnit>();
  private homeClusterId: string = DEFAULT_HOME_CLUSTER_ID;
  private selectedTool: BuildTool = 'INSPECT';
  private hoveredTile: { col: number; row: number } | null = null;
  private onHoverCallback?: (payload: HoverPayload) => void;
  private onTileClickCallback?: (col: number, row: number) => void;

  private isCreated = false;
  private originX = 0;
  private originY = 0;

  private groundGraphics!: Phaser.GameObjects.Graphics;
  private pulseGraphics!: Phaser.GameObjects.Graphics;
  private buildingGraphics!: Phaser.GameObjects.Graphics;
  private ambientGraphics!: Phaser.GameObjects.Graphics;
  private markerLayer!: Phaser.GameObjects.Container;

  private pulsePhase = 0;
  private isDragging = false;
  private dragMoved = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private camStartX = 0;
  private camStartY = 0;

  private walkers: AmbientWalker[] = [];
  private indicators: FloatingIndicator[] = [];

  private keys!: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
    UP: Phaser.Input.Keyboard.Key;
    LEFT: Phaser.Input.Keyboard.Key;
    DOWN: Phaser.Input.Keyboard.Key;
    RIGHT: Phaser.Input.Keyboard.Key;
  };

  private handleFocusIn = () => {
    if (this.input.keyboard) {
      this.input.keyboard.enabled = !isTypingInFormField();
    }
  };

  private handleFocusOut = () => {
    if (this.input.keyboard) {
      this.input.keyboard.enabled = !isTypingInFormField();
    }
  };

  constructor() {
    super({ key: 'CityScene' });
  }

  public init(data?: {
    state?: CityState;
    activePov?: ActivePOV;
    clusters?: ClusterUnit[];
    onHover?: (payload: HoverPayload) => void;
  }): void {
    if (data?.state) this.currentState = { ...data.state };
    if (data?.activePov) this.activePov = data.activePov;
    if (data?.clusters) this.clusters = data.clusters.map((c) => ({ ...c }));
    if (data?.onHover) this.onHoverCallback = data.onHover;
    this.rebuildClusterMap();
  }

  public setOnHover(cb?: (payload: HoverPayload) => void): void {
    this.onHoverCallback = cb;
  }

  public setOnTileClick(cb?: (col: number, row: number) => void): void {
    this.onTileClickCallback = cb;
  }

  public setSelectedTool(tool: BuildTool): void {
    this.selectedTool = tool;
  }

  public spawnIndicator(col: number, row: number, text: string, color = '#35643C'): void {
    if (!this.isCreated) return;
    const { x, y } = this.projectIso(col, row);
    const label = this.add
      .text(x, y - 34, text, {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '12px',
        color,
        stroke: '#FAF7F0',
        strokeThickness: 3,
        fontStyle: 'bold',
      })
      .setOrigin(0.5, 0.5)
      .setDepth(400);

    this.indicators.push({
      x,
      y: y - 34,
      textObj: label,
      life: 0,
      maxLife: 1100,
    });
  }

  public create(): void {
    // Cozy warm sunlit sky/meadow canvas surround
    this.cameras.main.setBackgroundColor('#E5DFC5');
    this.computeOrigin();

    this.groundGraphics = this.add.graphics().setDepth(10);
    this.pulseGraphics = this.add.graphics().setDepth(20);
    this.buildingGraphics = this.add.graphics().setDepth(40);
    this.ambientGraphics = this.add.graphics().setDepth(120);
    this.markerLayer = this.add.container(0, 0).setDepth(220);

    const center = this.projectIso(9.5, 9.2);
    this.cameras.main.centerOn(center.x, center.y - 8);
    this.cameras.main.setZoom(1.12);

    this.setupCameraControls();
    this.seedAmbientLife();

    document.addEventListener('focusin', this.handleFocusIn);
    document.addEventListener('focusout', this.handleFocusOut);

    this.scale.on('resize', this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.handleResize, this);
      document.removeEventListener('focusin', this.handleFocusIn);
      document.removeEventListener('focusout', this.handleFocusOut);
    });

    this.isCreated = true;
    this.redrawAllLayers();
  }

  public override update(_time: number, delta: number): void {
    if (!this.isCreated) return;

    this.pulsePhase = (this.pulsePhase + delta * 0.004) % (Math.PI * 2);
    this.handleKeyboardPan(delta);
    this.updateAmbientLife(delta);
    this.updateFloatingIndicators(delta);
    this.drawPulseLayer();
  }

  public updateCityVisuals(
    state: CityState,
    activePov: ActivePOV,
    clusters?: ClusterUnit[],
    homeClusterId?: string,
  ): void {
    this.currentState = { ...state };
    this.activePov = activePov;
    if (clusters) {
      this.clusters = clusters.map((c) => ({ ...c }));
      this.rebuildClusterMap();
    }
    if (homeClusterId) {
      this.homeClusterId = homeClusterId;
    }

    if (!this.isCreated) return;

    this.redrawAllLayers();
  }

  public resetCamera(): void {
    if (!this.isCreated) return;
    const center = this.projectIso(9.5, 9.2);
    this.cameras.main.setZoom(1.12);
    this.cameras.main.centerOn(center.x, center.y - 8);
  }

  private rebuildClusterMap(): void {
    this.clusterMap.clear();
    for (const c of this.clusters) {
      this.clusterMap.set(`${c.col},${c.row}`, c);
    }
  }

  private seedAmbientLife(): void {
    this.walkers = [
      // Vehicles cruising along main arterial road (row 9)
      { col: 4, row: 9, dirCol: 1, dirRow: 0, speed: 1.5, color: PALETTE.terracotta, isVehicle: true, progress: 0 },
      { col: 14, row: 9, dirCol: -1, dirRow: 0, speed: 1.2, color: PALETTE.mustard, isVehicle: true, progress: 0.4 },
      { col: 9, row: 7, dirCol: 0, dirRow: 1, speed: 1.0, color: 0x4b87a8, isVehicle: true, progress: 0.2 },
      // Tiny strolling citizens around campus/kosan/UMKM
      { col: 6, row: 9, dirCol: 1, dirRow: 0, speed: 0.45, color: PALETTE.terracotta, isVehicle: false, progress: 0.1 },
      { col: 11, row: 9, dirCol: -1, dirRow: 0, speed: 0.38, color: PALETTE.moss, isVehicle: false, progress: 0.5 },
      { col: 9, row: 10, dirCol: 0, dirRow: -1, speed: 0.35, color: PALETTE.mustard, isVehicle: false, progress: 0.7 },
      { col: 12, row: 9, dirCol: -1, dirRow: 0, speed: 0.42, color: 0x6b5b95, isVehicle: false, progress: 0.3 },
    ];
  }

  private updateAmbientLife(delta: number): void {
    const dt = delta / 1000;
    const g = this.ambientGraphics;
    g.clear();

    for (const w of this.walkers) {
      w.progress += w.speed * dt;
      if (w.progress >= 1) {
        w.progress -= 1;
        const nextCol = w.col + w.dirCol;
        const nextRow = w.row + w.dirRow;
        if (this.clusterMap.get(`${nextCol},${nextRow}`)?.type === 'ROAD') {
          w.col = nextCol;
          w.row = nextRow;
        } else {
          // Turn around at dead ends
          w.dirCol = -w.dirCol;
          w.dirRow = -w.dirRow;
        }
      }

      const drawCol = w.col + w.dirCol * w.progress;
      const drawRow = w.row + w.dirRow * w.progress;
      const laneOffset = w.isVehicle ? (w.dirCol > 0 || w.dirRow > 0 ? 4 : -4) : (w.dirCol > 0 ? 7 : -7);
      const { x, y } = this.projectIso(drawCol, drawRow);

      if (w.isVehicle) {
        // Cozy miniature vehicle / angkot
        g.fillStyle(PALETTE.ink, 0.3);
        g.fillRect(x - 5, y + laneOffset - 1, 10, 4);
        g.fillStyle(w.color, 1);
        g.fillRect(x - 5, y + laneOffset - 5, 10, 6);
        g.lineStyle(1, PALETTE.ink, 1);
        g.strokeRect(x - 5, y + laneOffset - 5, 10, 6);
        // Roof highlight
        g.fillStyle(PALETTE.cream, 0.9);
        g.fillRect(x - 3, y + laneOffset - 6, 6, 3);
      } else {
        // Tiny strolling pixel citizen with bobbing step
        const bob = Math.abs(Math.sin(w.progress * Math.PI * 2)) * 2;
        g.fillStyle(PALETTE.ink, 0.25);
        g.fillRect(x - 2, y + laneOffset, 4, 2);
        g.fillStyle(w.color, 1);
        g.fillRect(x - 2, y + laneOffset - 5 - bob, 4, 5);
        g.fillStyle(0xf5d0a9, 1);
        g.fillRect(x - 1.5, y + laneOffset - 8 - bob, 3, 3);
        g.lineStyle(1, PALETTE.ink, 0.85);
        g.strokeRect(x - 2, y + laneOffset - 8 - bob, 4, 8);
      }
    }
  }

  private updateFloatingIndicators(delta: number): void {
    for (let i = this.indicators.length - 1; i >= 0; i--) {
      const ind = this.indicators[i];
      ind.life += delta;
      const t = ind.life / ind.maxLife;
      ind.textObj.setPosition(ind.x, ind.y - t * 28);
      ind.textObj.setAlpha(Math.max(0, 1 - t));
      if (ind.life >= ind.maxLife) {
        ind.textObj.destroy();
        this.indicators.splice(i, 1);
      }
    }
  }

  private projectIso(col: number, row: number): { x: number; y: number } {
    const screenX = this.originX + (col - row) * HALF_W;
    const screenY = this.originY + (col + row) * HALF_H;
    return { x: Math.round(screenX), y: Math.round(screenY) };
  }

  private worldToTile(wx: number, wy: number): { col: number; row: number } | null {
    const dx = wx - this.originX;
    const dy = wy - this.originY;
    const col = Math.floor((dx / HALF_W + dy / HALF_H) / 2 + 0.5);
    const row = Math.floor((dy / HALF_H - dx / HALF_W) / 2 + 0.5);
    if (col < 0 || col >= GRID_SIZE || row < 0 || row >= GRID_SIZE) return null;
    return { col, row };
  }

  private computeOrigin(): void {
    this.originX = 0;
    this.originY = 0;
  }

  private handleResize(): void {
    if (!this.isCreated) return;
    this.redrawAllLayers();
  }

  private setupCameraControls(): void {
    if (this.input.keyboard) {
      // Pass enableCapture=false so Phaser never intercepts keys while typing in form fields.
      this.keys = this.input.keyboard.addKeys(
        {
          W: Phaser.Input.Keyboard.KeyCodes.W,
          A: Phaser.Input.Keyboard.KeyCodes.A,
          S: Phaser.Input.Keyboard.KeyCodes.S,
          D: Phaser.Input.Keyboard.KeyCodes.D,
          UP: Phaser.Input.Keyboard.KeyCodes.UP,
          LEFT: Phaser.Input.Keyboard.KeyCodes.LEFT,
          DOWN: Phaser.Input.Keyboard.KeyCodes.DOWN,
          RIGHT: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        },
        false,
      ) as typeof this.keys;
      this.input.keyboard.clearCaptures();
      this.input.keyboard.enabled = !isTypingInFormField();
    }

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.button !== 0) return;
      this.isDragging = true;
      this.dragMoved = false;
      this.dragStartX = pointer.x;
      this.dragStartY = pointer.y;
      this.camStartX = this.cameras.main.scrollX;
      this.camStartY = this.cameras.main.scrollY;
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.isDragging) {
        const moveDist = Math.hypot(
          pointer.x - this.dragStartX,
          pointer.y - this.dragStartY,
        );
        if (moveDist > 6) {
          this.dragMoved = true;
        }
        if (this.dragMoved) {
          const zoom = this.cameras.main.zoom;
          const dx = (pointer.x - this.dragStartX) / zoom;
          const dy = (pointer.y - this.dragStartY) / zoom;
          this.cameras.main.scrollX = this.camStartX - dx;
          this.cameras.main.scrollY = this.camStartY - dy;
          this.clampCameraScroll();
          return;
        }
      }

      const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      const tile = this.worldToTile(worldPt.x, worldPt.y);
      const prev = this.hoveredTile;
      const changed = prev?.col !== tile?.col || prev?.row !== tile?.row;

      this.hoveredTile = tile;

      if (this.onHoverCallback && (changed || tile !== null)) {
        const cluster = tile ? (this.clusterMap.get(`${tile.col},${tile.row}`) ?? null) : null;
        this.onHoverCallback({
          cluster,
          screenX: pointer.x,
          screenY: pointer.y,
        });
      }
    });

    const stopDrag = (pointer: Phaser.Input.Pointer) => {
      if (this.isDragging && !this.dragMoved && pointer.button === 0) {
        const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        const tile = this.worldToTile(worldPt.x, worldPt.y);
        if (tile && this.onTileClickCallback) {
          this.onTileClickCallback(tile.col, tile.row);
        }
      }
      this.isDragging = false;
      this.dragMoved = false;
    };
    this.input.on('pointerup', stopDrag);
    this.input.on('pointerupoutside', () => {
      this.isDragging = false;
      this.dragMoved = false;
    });
    this.input.on('pointerout', () => {
      this.hoveredTile = null;
      this.onHoverCallback?.({ cluster: null, screenX: 0, screenY: 0 });
    });

    this.input.on(
      'wheel',
      (
        _pointer: Phaser.Input.Pointer,
        _gameObjects: Phaser.GameObjects.GameObject[],
        _deltaX: number,
        deltaY: number,
      ) => {
        const cam = this.cameras.main;
        const factor = deltaY > 0 ? 0.9 : 1.1;
        const nextZoom = Phaser.Math.Clamp(cam.zoom * factor, MIN_ZOOM, MAX_ZOOM);
        cam.setZoom(nextZoom);
        this.clampCameraScroll();
      },
    );
  }

  private handleKeyboardPan(delta: number): void {
    if (!this.keys || !this.input.keyboard?.enabled || isTypingInFormField()) {
      return;
    }

    let vx = 0;
    let vy = 0;
    if (this.keys.A.isDown || this.keys.LEFT.isDown) vx -= 1;
    if (this.keys.D.isDown || this.keys.RIGHT.isDown) vx += 1;
    if (this.keys.W.isDown || this.keys.UP.isDown) vy -= 1;
    if (this.keys.S.isDown || this.keys.DOWN.isDown) vy += 1;

    if (vx === 0 && vy === 0) return;

    const dt = delta / 1000;
    const zoom = this.cameras.main.zoom;
    this.cameras.main.scrollX += (vx * PAN_SPEED * dt) / zoom;
    this.cameras.main.scrollY += (vy * PAN_SPEED * dt) / zoom;
    this.clampCameraScroll();
  }

  private clampCameraScroll(): void {
    const cam = this.cameras.main;
    const center = this.projectIso(9.5, 9.2);
    const maxOffsetX = (GRID_SIZE * TILE_WIDTH) / 2 + 160;
    const maxOffsetY = (GRID_SIZE * TILE_HEIGHT) / 2 + 160;
    const targetX = cam.scrollX + cam.width / 2;
    const targetY = cam.scrollY + cam.height / 2;
    const clampedX = Phaser.Math.Clamp(targetX, center.x - maxOffsetX, center.x + maxOffsetX);
    const clampedY = Phaser.Math.Clamp(targetY, center.y - maxOffsetY, center.y + maxOffsetY);
    cam.scrollX = clampedX - cam.width / 2;
    cam.scrollY = clampedY - cam.height / 2;
  }

  private redrawAllLayers(): void {
    this.drawGroundGrid();
    this.drawBuildingsAndProps();
    this.rebuildMinimalMarkers();
    this.drawPulseLayer();
  }

  private drawGroundGrid(): void {
    const g = this.groundGraphics;
    g.clear();

    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        const { x, y } = this.projectIso(col, row);
        const cluster = this.clusterMap.get(`${col},${row}`);
        const h = tileHash(col, row);

        let fillColor: number =
          (col + row) % 2 === 0
            ? h > 0.6
              ? PALETTE.grassC
              : PALETTE.grassA
            : PALETTE.grassB;

        if (cluster) {
          if (cluster.type === 'ROAD') {
            fillColor = PALETTE.sidewalk;
          } else if (cluster.type === 'PUBLIC') {
            fillColor = 0xb9d193;
          } else {
            fillColor = this.getClusterPadColor(cluster);
          }
        }

        // Subtle meadow grid line instead of heavy black borders
        this.drawDiamond(
          g,
          x,
          y,
          HALF_W,
          HALF_H,
          fillColor,
          cluster ? PALETTE.ink : 0x99ab72,
          cluster ? 1.5 : 0.8,
          cluster ? 0.85 : 0.35,
        );

        // Textured grass tufts on empty meadow tiles
        if (!cluster && h > 0.48) {
          const tx = x + Math.round((h - 0.72) * 26);
          const ty = y + Math.round((tileHash(row, col) - 0.5) * 10);
          g.fillStyle(PALETTE.grassTuft, 0.7);
          g.fillRect(tx, ty, 2, 2);
          g.fillRect(tx + 3, ty - 1, 2, 2);
        }

        // Asphalt road inset inside warm stone sidewalk
        if (cluster?.type === 'ROAD') {
          this.drawDiamond(
            g,
            x,
            y,
            HALF_W - 4,
            HALF_H - 2,
            (col + row) % 2 === 0 ? PALETTE.road : PALETTE.roadDark,
            PALETTE.ink,
            1,
            0.35,
          );
          const hasLeftRight =
            this.clusterMap.get(`${col - 1},${row}`)?.type === 'ROAD' ||
            this.clusterMap.get(`${col + 1},${row}`)?.type === 'ROAD';
          g.lineStyle(2, PALETTE.roadMarking, 0.85);
          if (hasLeftRight) {
            g.strokeLineShape(new Phaser.Geom.Line(x - 8, y - 4, x + 8, y + 4));
          } else {
            g.strokeLineShape(new Phaser.Geom.Line(x + 8, y - 4, x - 8, y + 4));
          }
        }

        // Layered earthy cliff edge along front of 20x20 island
        if (row === GRID_SIZE - 1) {
          this.fillQuad(
            g,
            [
              { x: x - HALF_W, y },
              { x, y: y + HALF_H },
              { x, y: y + HALF_H + 6 },
              { x: x - HALF_W, y: y + 6 },
            ],
            PALETTE.grassTuft,
            PALETTE.ink,
            1,
          );
          this.fillQuad(
            g,
            [
              { x: x - HALF_W, y: y + 6 },
              { x, y: y + HALF_H + 6 },
              { x, y: y + HALF_H + SLAB_DEPTH },
              { x: x - HALF_W, y: y + SLAB_DEPTH },
            ],
            PALETTE.earthLeft,
            PALETTE.ink,
            1,
          );
        }
        if (col === GRID_SIZE - 1) {
          this.fillQuad(
            g,
            [
              { x, y: y + HALF_H },
              { x: x + HALF_W, y },
              { x: x + HALF_W, y: y + 6 },
              { x, y: y + HALF_H + 6 },
            ],
            PALETTE.mossDark,
            PALETTE.ink,
            1,
          );
          this.fillQuad(
            g,
            [
              { x, y: y + HALF_H + 6 },
              { x: x + HALF_W, y: y + 6 },
              { x: x + HALF_W, y: y + SLAB_DEPTH },
              { x, y: y + HALF_H + SLAB_DEPTH },
            ],
            PALETTE.earthRight,
            PALETTE.ink,
            1,
          );
        }
      }
    }
  }

  private getClusterPadColor(cluster: ClusterUnit): number {
    const s = this.currentState;
    if (cluster.type === 'RESIDENTIAL' && s.student_kos_cost > 1400) {
      return s.student_kos_cost > 1520 ? 0xf3bdb2 : 0xf6dca0;
    }
    if (cluster.type === 'CAMPUS' && s.protest_risk >= 60) {
      return 0xf3bdb2;
    }
    if (cluster.type === 'COMMERCIAL' && s.treasury >= 1300 && s.protest_risk < 40) {
      return 0xc3e0be;
    }
    return PALETTE.sidewalk;
  }

  private drawPulseLayer(): void {
    const g = this.pulseGraphics;
    g.clear();

    const wave = (Math.sin(this.pulsePhase) + 1) / 2;
    const s = this.currentState;

    // Hover & placement preview outline
    if (this.hoveredTile) {
      const { x, y } = this.projectIso(this.hoveredTile.col, this.hoveredTile.row);
      const existing = this.clusterMap.get(
        `${this.hoveredTile.col},${this.hoveredTile.row}`,
      );

      let previewColor: number = PALETTE.ink;
      let fillAlpha = 0.14;

      if (this.activePov === 'government' && this.selectedTool !== 'INSPECT') {
        const canAfford = this.currentState.treasury >= TOOL_COSTS[this.selectedTool];
        const valid =
          this.selectedTool === 'BULLDOZE'
            ? Boolean(existing) && !PROTECTED_ZONE_TYPES.has(existing!.type) && canAfford
            : !existing && canAfford;
        previewColor = valid ? PALETTE.moss : PALETTE.terracotta;
        fillAlpha = 0.3;
      } else if (
        this.activePov === 'student' &&
        existing?.type === 'RESIDENTIAL' &&
        existing.id !== this.homeClusterId
      ) {
        previewColor = PALETTE.mustard;
        fillAlpha = 0.3;
      }

      g.fillStyle(previewColor, fillAlpha);
      g.fillPoints(
        [
          { x, y: y - HALF_H },
          { x: x + HALF_W, y },
          { x, y: y + HALF_H },
          { x: x - HALF_W, y },
        ],
        true,
      );
      this.strokeDiamond(g, x, y, HALF_W - 1, HALF_H - 1, previewColor, 3, 0.95);
    }

    // Subtle status ring only for active state signals (no noisy clutter)
    for (const cluster of this.clusters) {
      if (cluster.type === 'ROAD') continue;
      const { x, y } = this.projectIso(cluster.col, cluster.row);

      if (this.activePov === 'student' && cluster.id === this.homeClusterId) {
        const grow = Math.round(wave * 3);
        this.strokeDiamond(g, x, y, HALF_W + grow, HALF_H + grow / 2, PALETTE.terracotta, 2.5, 0.9);
      }

      if (cluster.type === 'CAMPUS' && s.protest_risk >= 60) {
        const grow = Math.round(wave * 6);
        this.strokeDiamond(
          g,
          x,
          y,
          HALF_W + grow,
          HALF_H + grow / 2,
          PALETTE.terracotta,
          3,
          0.95 - wave * 0.45,
        );
      }
    }
  }

  private drawBuildingsAndProps(): void {
    const g = this.buildingGraphics;
    g.clear();

    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        const { x, y } = this.projectIso(col, row);
        const cluster = this.clusterMap.get(`${col},${row}`);

        if (cluster && cluster.type !== 'ROAD') {
          this.drawClusterBuilding(g, cluster, x, y);
        } else if (!cluster) {
          const decor = DECOR_BY_COORD.get(`${col},${row}`);
          if (decor) this.drawDecor(g, decor, x, y);
        }
      }
    }
  }

  private drawDecor(g: Phaser.GameObjects.Graphics, item: DecorItem, cx: number, cy: number): void {
    switch (item.kind) {
      case 'pine':
        this.drawIsoBox(g, cx, cy + 2, 3, 1.5, 5, {
          top: PALETTE.earthLeft,
          left: PALETTE.earthLeft,
          right: PALETTE.earthRight,
        });
        this.drawIsoBox(g, cx, cy - 3, 9, 4.5, 6, {
          top: PALETTE.mossDark,
          left: PALETTE.mossDark,
          right: 0x26482b,
        });
        this.drawIsoBox(g, cx, cy - 9, 6.5, 3, 6, {
          top: PALETTE.moss,
          left: PALETTE.moss,
          right: PALETTE.mossDark,
        });
        this.drawIsoBox(g, cx, cy - 15, 3.5, 1.8, 5, {
          top: PALETTE.mossBright,
          left: PALETTE.moss,
          right: PALETTE.mossDark,
        });
        break;
      case 'oak':
        this.drawIsoBox(g, cx, cy + 2, 3, 1.5, 6, {
          top: PALETTE.earthLeft,
          left: PALETTE.earthLeft,
          right: PALETTE.earthRight,
        });
        this.drawIsoBox(g, cx, cy - 4, 9, 4.5, 9, {
          top: PALETTE.mossBright,
          left: PALETTE.moss,
          right: PALETTE.mossDark,
        });
        break;
      case 'bush':
        this.drawIsoBox(g, cx - 3, cy + 1, 6, 3, 5, {
          top: PALETTE.mossBright,
          left: PALETTE.moss,
          right: PALETTE.mossDark,
        });
        this.drawIsoBox(g, cx + 4, cy + 2, 4, 2, 4, {
          top: PALETTE.moss,
          left: PALETTE.moss,
          right: PALETTE.mossDark,
        });
        break;
      case 'rock':
        this.drawIsoBox(g, cx - 2, cy + 2, 6, 3, 5, {
          top: PALETTE.rock,
          left: PALETTE.rock,
          right: PALETTE.rockDark,
        });
        this.drawIsoBox(g, cx + 5, cy + 3, 3.5, 1.8, 3, {
          top: PALETTE.rock,
          left: PALETTE.rock,
          right: PALETTE.rockDark,
        });
        break;
      case 'flowers':
        g.fillStyle(PALETTE.flowerA, 1);
        g.fillRect(cx - 8, cy - 2, 3, 3);
        g.fillRect(cx + 4, cy + 2, 3, 3);
        g.fillStyle(PALETTE.flowerB, 1);
        g.fillRect(cx - 2, cy + 3, 3, 3);
        g.fillStyle(PALETTE.flowerC, 1);
        g.fillRect(cx + 6, cy - 3, 3, 3);
        break;
    }
  }

  private drawClusterBuilding(
    g: Phaser.GameObjects.Graphics,
    cluster: ClusterUnit,
    cx: number,
    cy: number,
  ): void {
    const s = this.currentState;
    const lvlBonus = (cluster.level - 1) * 10;

    switch (cluster.type) {
      case 'GOV': {
        // Grand Balai Kota with stepped plinth, columns, dome/clock tower & waving flag
        this.drawIsoBox(g, cx, cy + 4, 24, 12, 6, {
          top: PALETTE.paper,
          left: PALETTE.paperShade,
          right: PALETTE.earthLeft,
        });
        this.drawIsoBox(g, cx, cy - 2, 20, 10, 20, {
          top: PALETTE.cream,
          left: PALETTE.cream,
          right: PALETTE.paperShade,
        });
        this.drawIsoWindows(g, cx, cy - 2, true, 2, 2);
        this.drawIsoWindows(g, cx, cy - 2, false, 2, 2);
        this.drawIsoBox(g, cx, cy - 22, 22, 11, 5, {
          top: PALETTE.terracotta,
          left: PALETTE.terracotta,
          right: PALETTE.terracottaDark,
        });
        // Clock tower
        this.drawIsoBox(g, cx, cy - 27, 8, 4, 12, {
          top: PALETTE.cream,
          left: PALETTE.paper,
          right: PALETTE.paperShade,
        });
        g.fillStyle(PALETTE.windowLit, 1);
        g.fillRect(cx - 2, cy - 34, 4, 4);
        g.lineStyle(1, PALETTE.ink, 1);
        g.strokeRect(cx - 2, cy - 34, 4, 4);
        // Flagpole + Merah Putih
        g.lineStyle(2, PALETTE.ink, 1);
        g.strokeLineShape(new Phaser.Geom.Line(cx, cy - 41, cx, cy - 52));
        g.fillStyle(PALETTE.terracotta, 1);
        g.fillRect(cx + 1, cy - 52, 9, 3.5);
        g.fillStyle(PALETTE.cream, 1);
        g.fillRect(cx + 1, cy - 48.5, 9, 3.5);
        g.strokeRect(cx + 1, cy - 52, 9, 7);
        break;
      }

      case 'CAMPUS': {
        // Warm brick & cream main campus building with lecture tower
        this.drawIsoBox(g, cx, cy + 4, 22, 11, 24, {
          top: PALETTE.cream,
          left: PALETTE.cream,
          right: PALETTE.paperShade,
        });
        this.drawIsoWindows(g, cx, cy + 2, true, 2, 2);
        this.drawIsoWindows(g, cx, cy + 2, false, 2, 2);
        this.drawIsoBox(g, cx, cy - 20, 24, 12, 5, {
          top: PALETTE.slateRoof,
          left: PALETTE.slateRoof,
          right: PALETTE.slateRoofDark,
        });
        this.drawIsoBox(g, cx - 5, cy - 25, 11, 5.5, 11, {
          top: PALETTE.brick,
          left: PALETTE.cream,
          right: PALETTE.paperShade,
        });
        this.drawIsoBox(g, cx - 5, cy - 36, 12, 6, 4, {
          top: PALETTE.terracotta,
          left: PALETTE.terracotta,
          right: PALETTE.terracottaDark,
        });

        if (s.protest_risk >= 60) {
          for (const off of [
            { dx: -12, dy: 9 },
            { dx: 0, dy: 12 },
            { dx: 12, dy: 9 },
          ]) {
            const px = cx + off.dx;
            const py = cy + off.dy;
            g.lineStyle(2, PALETTE.ink, 1);
            g.strokeLineShape(new Phaser.Geom.Line(px, py, px, py - 9));
            g.fillStyle(PALETTE.terracotta, 1);
            g.fillRect(px - 4.5, py - 14, 9, 6);
            g.strokeRect(px - 4.5, py - 14, 9, 6);
          }
        }
        break;
      }

      case 'RESIDENTIAL': {
        const isSevere = s.student_kos_cost > 1520;
        const isElevated = s.student_kos_cost > 1400;

        const wallColors: IsoBoxColors = isSevere
          ? { top: 0xf7cfc7, left: 0xf2b5a9, right: 0xd98a7c }
          : isElevated
            ? { top: 0xfbe7b2, left: 0xf6d580, right: 0xd4ad4e }
            : { top: PALETTE.cream, left: PALETTE.paper, right: PALETTE.paperShade };

        const roofColors: IsoBoxColors = isSevere
          ? { top: PALETTE.terracotta, left: PALETTE.terracotta, right: PALETTE.terracottaDark }
          : isElevated
            ? { top: PALETTE.mustard, left: PALETTE.mustard, right: PALETTE.mustardDark }
            : { top: PALETTE.brick, left: PALETTE.brick, right: PALETTE.brickDark };

        // Main kosan block with warm lit windows & balcony band
        this.drawIsoBox(g, cx - 6, cy + 1, 12, 6, 15 + lvlBonus, wallColors);
        // Balcony trim
        if (cluster.level >= 2) {
          this.drawIsoBox(g, cx - 6, cy - 10, 13, 6.5, 2, {
            top: PALETTE.woodTan,
            left: PALETTE.woodTan,
            right: PALETTE.earthLeft,
          });
        }
        this.drawIsoWindows(g, cx - 6, cy - 1, true, Math.min(2, cluster.level), 1);
        this.drawIsoBox(g, cx - 6, cy - (14 + lvlBonus), 13.5, 6.5, 4, roofColors);

        // Adjacent kosan wing
        this.drawIsoBox(g, cx + 8, cy + 4, 11, 5.5, 12 + Math.round(lvlBonus * 0.7), wallColors);
        this.drawIsoWindows(g, cx + 8, cy + 2, false, 1, 1);
        this.drawIsoBox(g, cx + 8, cy - (8 + Math.round(lvlBonus * 0.7)), 12.5, 6, 4, roofColors);
        break;
      }

      case 'COMMERCIAL': {
        const isBooming = s.treasury >= 1300 && s.protest_risk < 40;
        const awningPrimary = isBooming ? PALETTE.moss : PALETTE.mustard;
        const awningDark = isBooming ? PALETTE.mossDark : PALETTE.mustardDark;

        // Warteg / UMKM main shopfront
        this.drawIsoBox(g, cx - 6, cy + 2, 12, 6, 12 + lvlBonus, {
          top: PALETTE.cream,
          left: PALETTE.cream,
          right: PALETTE.paperShade,
        });
        // Warm storefront window glow
        g.fillStyle(PALETTE.windowGlow, 1);
        g.fillRect(cx - 12, cy - 5, 5, 5);
        g.lineStyle(1, PALETTE.ink, 1);
        g.strokeRect(cx - 12, cy - 5, 5, 5);
        // Striped awning
        this.drawIsoBox(g, cx - 6, cy - (10 + lvlBonus), 14, 7, 4, {
          top: awningPrimary,
          left: awningPrimary,
          right: awningDark,
        });

        // Side coffee/fotokopi kiosk
        this.drawIsoBox(g, cx + 8, cy + 5, 10, 5, 9 + Math.round(lvlBonus * 0.6), {
          top: PALETTE.paper,
          left: PALETTE.cream,
          right: PALETTE.paperShade,
        });
        this.drawIsoBox(g, cx + 8, cy - (4 + Math.round(lvlBonus * 0.6)), 11.5, 5.5, 3, {
          top: PALETTE.terracotta,
          left: PALETTE.terracotta,
          right: PALETTE.terracottaDark,
        });
        break;
      }

      case 'PUBLIC': {
        // Cozy park pond & fountain
        this.drawIsoBox(g, cx, cy + 2, 15, 7.5, 3, {
          top: PALETTE.water,
          left: PALETTE.sidewalk,
          right: PALETTE.paperShade,
        });
        g.fillStyle(PALETTE.waterHighlight, 0.85);
        g.fillRect(cx - 6, cy - 2, 7, 2);
        this.drawIsoBox(g, cx, cy - 1, 5, 2.5, 6, {
          top: PALETTE.cream,
          left: PALETTE.paper,
          right: PALETTE.paperShade,
        });
        // Mini park tree accent
        this.drawIsoBox(g, cx - 12, cy - 1, 5, 2.5, 6, {
          top: PALETTE.mossBright,
          left: PALETTE.moss,
          right: PALETTE.mossDark,
        });
        break;
      }
    }
  }

  private drawIsoWindows(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    baseY: number,
    leftSide: boolean,
    floors: number,
    slots: number,
  ): void {
    g.fillStyle(PALETTE.windowLit, 1);
    g.lineStyle(1, PALETTE.ink, 0.85);
    const dir = leftSide ? -1 : 1;
    for (let floor = 0; floor < floors; floor++) {
      for (let slot = 1; slot <= slots; slot++) {
        const wx = cx + dir * (slot * 5.5);
        const wy = baseY - 6 - floor * 7 + slot * 2;
        g.fillRect(wx - 1.5, wy - 2.5, 3.5, 4.5);
        g.strokeRect(wx - 1.5, wy - 2.5, 3.5, 4.5);
      }
    }
  }

  /**
   * Keep the map clean and uncluttered! No permanent label boxes over every building.
   * Only show tiny diegetic markers for RUMAHMU (Student POV) and protest alert (!).
   */
  private rebuildMinimalMarkers(): void {
    this.markerLayer.removeAll(true);

    for (const c of this.clusters) {
      const isHome = this.activePov === 'student' && c.id === this.homeClusterId;
      const isProtest = c.type === 'CAMPUS' && this.currentState.protest_risk >= 60;

      if (!isHome && !isProtest) continue;

      const { x, y } = this.projectIso(c.col, c.row);
      const offsetY = isProtest ? -58 : -46 - (c.level - 1) * 10;

      const label = isProtest ? `! DEMO ${Math.round(this.currentState.protest_risk)}%` : '★ RUMAHMU';
      const bg = this.add
        .rectangle(0, 0, isProtest ? 86 : 74, 18, isProtest ? PALETTE.terracotta : PALETTE.mustard)
        .setStrokeStyle(2, PALETTE.ink);
      const txt = this.add
        .text(0, 0, label, {
          fontFamily: '"Pixelify Sans", monospace',
          fontSize: '10px',
          color: isProtest ? '#FAF7F0' : '#2C221E',
          fontStyle: 'bold',
        })
        .setOrigin(0.5, 0.5);

      const container = this.add.container(x, y + offsetY, [bg, txt]);
      this.markerLayer.add(container);
    }
  }

  private drawDiamond(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    hw: number,
    hh: number,
    fillColor: number,
    strokeColor: number,
    lineWidth: number,
    strokeAlpha = 0.55,
  ): void {
    const pts = [
      { x: cx, y: cy - hh },
      { x: cx + hw, y: cy },
      { x: cx, y: cy + hh },
      { x: cx - hw, y: cy },
    ];
    g.fillStyle(fillColor, 1);
    g.fillPoints(pts, true);
    g.lineStyle(lineWidth, strokeColor, strokeAlpha);
    g.strokePoints(pts, true);
  }

  private strokeDiamond(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    hw: number,
    hh: number,
    strokeColor: number,
    lineWidth: number,
    alpha: number,
  ): void {
    const pts = [
      { x: cx, y: cy - hh },
      { x: cx + hw, y: cy },
      { x: cx, y: cy + hh },
      { x: cx - hw, y: cy },
    ];
    g.lineStyle(lineWidth, strokeColor, alpha);
    g.strokePoints(pts, true);
  }

  private fillQuad(
    g: Phaser.GameObjects.Graphics,
    pts: Array<{ x: number; y: number }>,
    fillColor: number,
    strokeColor: number,
    lineWidth = 1.5,
  ): void {
    g.fillStyle(fillColor, 1);
    g.fillPoints(pts, true);
    g.lineStyle(lineWidth, strokeColor, 1);
    g.strokePoints(pts, true);
  }

  private drawIsoBox(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    baseY: number,
    hw: number,
    hh: number,
    height: number,
    colors: IsoBoxColors,
  ): void {
    const bRight = { x: cx + hw, y: baseY };
    const bBottom = { x: cx, y: baseY + hh };
    const bLeft = { x: cx - hw, y: baseY };

    const tTop = { x: cx, y: baseY - hh - height };
    const tRight = { x: cx + hw, y: baseY - height };
    const tBottom = { x: cx, y: baseY + hh - height };
    const tLeft = { x: cx - hw, y: baseY - height };

    this.fillQuad(g, [tLeft, tBottom, bBottom, bLeft], colors.left, PALETTE.ink);
    this.fillQuad(g, [tBottom, tRight, bRight, bBottom], colors.right, PALETTE.ink);
    this.fillQuad(g, [tTop, tRight, tBottom, tLeft], colors.top, PALETTE.ink);
  }
}
