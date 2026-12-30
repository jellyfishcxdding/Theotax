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
const SLAB_DEPTH = 14;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 1.8;
const PAN_SPEED = 420;

/** Warm pixel-art palette matching frontend/src/index.css */
const PALETTE = {
  ink: 0x1c1917,
  cream: 0xfaf7f0,
  paper: 0xf1ebdd,
  paperShade: 0xdcd3be,
  terracotta: 0xd94e34,
  terracottaDark: 0xb83f28,
  moss: 0x3f7d4e,
  mossDark: 0x2d5c39,
  mustard: 0xe0a526,
  mustardDark: 0xb88418,
  grassLight: 0xd9e4c3,
  grassAlt: 0xcfdcb6,
  earthLeft: 0xa3957c,
  earthRight: 0x857861,
  road: 0x8c857b,
  roadMarking: 0xf1ebdd,
  slateRoof: 0x475569,
  slateRoofDark: 0x334155,
  windowLit: 0xf6c270,
  water: 0x7db4c8,
} as const;

interface IsoBoxColors {
  top: number;
  left: number;
  right: number;
}

interface LabelEntry {
  clusterId: string;
  col: number;
  row: number;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  titleText: Phaser.GameObjects.Text;
  subText: Phaser.GameObjects.Text;
  alertContainer: Phaser.GameObjects.Container;
  alertBg: Phaser.GameObjects.Rectangle;
  alertText: Phaser.GameObjects.Text;
}

export interface HoverPayload {
  cluster: ClusterUnit | null;
  screenX: number;
  screenY: number;
}

/** Deterministic decorative tree positions on the outer 20x20 grid (never blocking roads/clusters). */
const DECOR_TREES: ReadonlySet<string> = new Set([
  '1,1', '2,3', '3,1', '5,2', '7,1', '12,2', '15,1', '17,2', '18,4',
  '1,6', '2,8', '1,13', '3,15', '2,17', '5,17', '8,16', '11,17',
  '14,16', '17,15', '18,12', '17,8', '16,5', '14,4', '18,18', '0,10',
  '4,13', '13,13', '15,12', '7,5', '10,5',
]);

function isPovFocus(type: ClusterUnit['type'], pov: ActivePOV): boolean {
  if (pov === 'government') return type === 'GOV';
  return type === 'CAMPUS' || type === 'RESIDENTIAL' || type === 'COMMERCIAL';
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
  private labelsLayer!: Phaser.GameObjects.Container;
  private labelEntries = new Map<string, LabelEntry>();

  private pulsePhase = 0;
  private isDragging = false;
  private dragMoved = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private camStartX = 0;
  private camStartY = 0;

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

  public create(): void {
    this.cameras.main.setBackgroundColor('#F1EBDD');
    this.computeOrigin();

    this.groundGraphics = this.add.graphics().setDepth(10);
    this.pulseGraphics = this.add.graphics().setDepth(20);
    this.buildingGraphics = this.add.graphics().setDepth(40);
    this.labelsLayer = this.add.container(0, 0).setDepth(200);

    // Center camera on the active town center (around tile 9.5, 9.5)
    const center = this.projectIso(9.5, 9.5);
    this.cameras.main.centerOn(center.x, center.y - 16);
    this.cameras.main.setZoom(1.0);

    this.setupCameraControls();

    this.scale.on('resize', this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.handleResize, this);
    });

    this.isCreated = true;
    this.rebuildClusterLabels();
    this.redrawAllLayers();
  }

  public override update(_time: number, delta: number): void {
    if (!this.isCreated) return;

    this.pulsePhase = (this.pulsePhase + delta * 0.0045) % (Math.PI * 2);
    this.handleKeyboardPan(delta);
    this.drawPulseLayer();
  }

  /**
   * Updates all 20x20 isometric visuals in-place without recreating the Phaser instance.
   */
  public updateCityVisuals(
    state: CityState,
    activePov: ActivePOV,
    clusters?: ClusterUnit[],
    homeClusterId?: string,
  ): void {
    const prevPov = this.activePov;
    const prevTurn = this.currentState.turn;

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

    this.rebuildClusterLabels();
    this.redrawAllLayers();

    if (prevPov !== activePov || prevTurn !== state.turn) {
      this.animateActiveLabels();
    }
  }

  public resetCamera(): void {
    if (!this.isCreated) return;
    const center = this.projectIso(9.5, 9.5);
    this.cameras.main.setZoom(1.0);
    this.cameras.main.centerOn(center.x, center.y - 16);
  }

  private rebuildClusterMap(): void {
    this.clusterMap.clear();
    for (const c of this.clusters) {
      this.clusterMap.set(`${c.col},${c.row}`, c);
    }
  }

  /** Exact isometric projection formula from Section 2C */
  private projectIso(col: number, row: number): { x: number; y: number } {
    const screenX = this.originX + (col - row) * HALF_W;
    const screenY = this.originY + (col + row) * HALF_H;
    return { x: Math.round(screenX), y: Math.round(screenY) };
  }

  /** Inverse isometric projection from world coordinates to (col, row) */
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
      this.keys = this.input.keyboard.addKeys({
        W: Phaser.Input.Keyboard.KeyCodes.W,
        A: Phaser.Input.Keyboard.KeyCodes.A,
        S: Phaser.Input.Keyboard.KeyCodes.S,
        D: Phaser.Input.Keyboard.KeyCodes.D,
        UP: Phaser.Input.Keyboard.KeyCodes.UP,
        LEFT: Phaser.Input.Keyboard.KeyCodes.LEFT,
        DOWN: Phaser.Input.Keyboard.KeyCodes.DOWN,
        RIGHT: Phaser.Input.Keyboard.KeyCodes.RIGHT,
      }) as typeof this.keys;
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
      const changed =
        prev?.col !== tile?.col || prev?.row !== tile?.row;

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
    if (!this.keys) return;
    // Ignore WASD while user is typing in an input/textarea
    const active = document.activeElement;
    if (
      active &&
      (active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.getAttribute('contenteditable') === 'true')
    ) {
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
    const center = this.projectIso(9.5, 9.5);
    const maxOffsetX = (GRID_SIZE * TILE_WIDTH) / 2 + 120;
    const maxOffsetY = (GRID_SIZE * TILE_HEIGHT) / 2 + 120;
    const targetX = cam.scrollX + cam.width / 2;
    const targetY = cam.scrollY + cam.height / 2;
    const clampedX = Phaser.Math.Clamp(targetX, center.x - maxOffsetX, center.x + maxOffsetX);
    const clampedY = Phaser.Math.Clamp(targetY, center.y - maxOffsetY, center.y + maxOffsetY);
    cam.scrollX = clampedX - cam.width / 2;
    cam.scrollY = clampedY - cam.height / 2;
  }

  private rebuildClusterLabels(): void {
    this.labelsLayer.removeAll(true);
    this.labelEntries.clear();

    const labeledTypes = new Set<ClusterUnit['type']>([
      'GOV',
      'CAMPUS',
      'RESIDENTIAL',
      'COMMERCIAL',
      'PUBLIC',
    ]);

    for (const c of this.clusters) {
      if (!labeledTypes.has(c.type)) continue;

      const { x, y } = this.projectIso(c.col, c.row);
      const roofOffset =
        c.type === 'GOV' || c.type === 'CAMPUS'
          ? 56
          : c.type === 'RESIDENTIAL'
            ? 42 + (c.level - 1) * 10
            : 36 + (c.level - 1) * 8;

      const shortTitle =
        c.name.length > 18 ? `${c.name.slice(0, 17)}…` : c.name;

      const bg = this.add
        .rectangle(0, 0, Math.max(96, shortTitle.length * 6.8 + 16), 24, PALETTE.cream)
        .setStrokeStyle(2, PALETTE.ink);

      const titleText = this.add
        .text(0, -4, shortTitle.toUpperCase(), {
          fontFamily: '"Pixelify Sans", monospace',
          fontSize: '10px',
          color: '#1C1917',
          fontStyle: 'bold',
        })
        .setOrigin(0.5, 0.5);

      const subText = this.add
        .text(0, 6, `Lv.${c.level} (${c.col},${c.row})`, {
          fontFamily: '"IBM Plex Mono", monospace',
          fontSize: '8px',
          color: '#57534E',
        })
        .setOrigin(0.5, 0.5);

      const container = this.add.container(x, y - roofOffset, [bg, titleText, subText]);

      const alertBg = this.add
        .rectangle(0, 0, 88, 16, PALETTE.terracotta)
        .setStrokeStyle(2, PALETTE.ink);

      const alertText = this.add
        .text(0, 0, '', {
          fontFamily: '"Pixelify Sans", monospace',
          fontSize: '9px',
          color: '#FAF7F0',
          fontStyle: 'bold',
        })
        .setOrigin(0.5, 0.5);

      const alertContainer = this.add
        .container(x, y - roofOffset - 21, [alertBg, alertText])
        .setVisible(false);

      this.labelsLayer.add([container, alertContainer]);
      this.labelEntries.set(c.id, {
        clusterId: c.id,
        col: c.col,
        row: c.row,
        container,
        bg,
        titleText,
        subText,
        alertContainer,
        alertBg,
        alertText,
      });
    }
  }

  private redrawAllLayers(): void {
    this.drawGroundGrid();
    this.drawBuildingsAndProps();
    this.updateOverlayLabelsAndBadges();
    this.drawPulseLayer();
  }

  private drawGroundGrid(): void {
    const g = this.groundGraphics;
    g.clear();

    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        const { x, y } = this.projectIso(col, row);
        const cluster = this.clusterMap.get(`${col},${row}`);

        let fillColor: number =
          (col + row) % 2 === 0 ? PALETTE.grassLight : PALETTE.grassAlt;

        if (cluster) {
          if (cluster.type === 'ROAD') {
            fillColor = PALETTE.road;
          } else if (cluster.type === 'PUBLIC') {
            fillColor = 0xc5d8a8;
          } else {
            fillColor = this.getClusterPadColor(cluster);
          }
        }

        this.drawDiamond(g, x, y, HALF_W, HALF_H, fillColor, PALETTE.ink, 1);

        // Road dashed markings
        if (cluster?.type === 'ROAD') {
          const hasLeftRight =
            this.clusterMap.get(`${col - 1},${row}`)?.type === 'ROAD' ||
            this.clusterMap.get(`${col + 1},${row}`)?.type === 'ROAD';
          g.lineStyle(2, PALETTE.roadMarking, 0.8);
          if (hasLeftRight) {
            g.strokeLineShape(new Phaser.Geom.Line(x - 9, y - 4, x + 9, y + 4));
          } else {
            g.strokeLineShape(new Phaser.Geom.Line(x + 9, y - 4, x - 9, y + 4));
          }
        }

        // Front 3D earth slab along edges of the 20x20 island
        if (row === GRID_SIZE - 1) {
          this.fillQuad(
            g,
            [
              { x: x - HALF_W, y },
              { x, y: y + HALF_H },
              { x, y: y + HALF_H + SLAB_DEPTH },
              { x: x - HALF_W, y: y + SLAB_DEPTH },
            ],
            PALETTE.earthLeft,
            PALETTE.ink,
          );
        }
        if (col === GRID_SIZE - 1) {
          this.fillQuad(
            g,
            [
              { x, y: y + HALF_H },
              { x: x + HALF_W, y },
              { x: x + HALF_W, y: y + SLAB_DEPTH },
              { x, y: y + HALF_H + SLAB_DEPTH },
            ],
            PALETTE.earthRight,
            PALETTE.ink,
          );
        }
      }
    }
  }

  private getClusterPadColor(cluster: ClusterUnit): number {
    const s = this.currentState;
    if (cluster.type === 'RESIDENTIAL' && s.student_kos_cost > 1400) {
      return s.student_kos_cost > 1520 ? 0xf5c2b8 : 0xf7df9c;
    }
    if (cluster.type === 'CAMPUS' && s.protest_risk >= 60) {
      return 0xf5c2b8;
    }
    if (cluster.type === 'COMMERCIAL' && s.treasury >= 1300 && s.protest_risk < 40) {
      return 0xc2e0c9;
    }
    return PALETTE.cream;
  }

  private drawPulseLayer(): void {
    const g = this.pulseGraphics;
    g.clear();

    const wave = (Math.sin(this.pulsePhase) + 1) / 2;
    const s = this.currentState;

    // Hover & build placement preview outline
    if (this.hoveredTile) {
      const { x, y } = this.projectIso(this.hoveredTile.col, this.hoveredTile.row);
      const existing = this.clusterMap.get(
        `${this.hoveredTile.col},${this.hoveredTile.row}`,
      );

      let previewColor: number = PALETTE.ink;
      let fillAlpha = 0;

      if (this.activePov === 'government' && this.selectedTool !== 'INSPECT') {
        const canAfford = this.currentState.treasury >= TOOL_COSTS[this.selectedTool];
        const valid =
          this.selectedTool === 'BULLDOZE'
            ? Boolean(existing) && !PROTECTED_ZONE_TYPES.has(existing!.type) && canAfford
            : !existing && canAfford;
        previewColor = valid ? PALETTE.moss : PALETTE.terracotta;
        fillAlpha = 0.28;
      } else if (
        this.activePov === 'student' &&
        existing?.type === 'RESIDENTIAL' &&
        existing.id !== this.homeClusterId
      ) {
        previewColor = PALETTE.mustard;
        fillAlpha = 0.25;
      }

      if (fillAlpha > 0) {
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
      }
      this.strokeDiamond(g, x, y, HALF_W - 1, HALF_H - 1, previewColor, 3, 0.95);
    }

    for (const cluster of this.clusters) {
      if (cluster.type === 'ROAD') continue;
      const { x, y } = this.projectIso(cluster.col, cluster.row);

      if (isPovFocus(cluster.type, this.activePov)) {
        const expand = 1 + Math.round(wave * 2);
        const povColor = this.activePov === 'government' ? PALETTE.ink : PALETTE.terracotta;
        this.strokeDiamond(
          g,
          x,
          y,
          HALF_W - 3 + expand,
          HALF_H - 2 + Math.round(expand / 2),
          povColor,
          2,
          0.9,
        );
      }

      if (cluster.type === 'CAMPUS' && s.protest_risk >= 60) {
        const grow = Math.round(wave * 7);
        this.strokeDiamond(
          g,
          x,
          y,
          HALF_W + grow,
          HALF_H + Math.round(grow / 2),
          PALETTE.terracotta,
          3,
          0.95 - wave * 0.45,
        );
      }

      if (cluster.type === 'RESIDENTIAL' && s.student_kos_cost > 1400) {
        const kosColor = s.student_kos_cost > 1520 ? PALETTE.terracotta : PALETTE.mustard;
        const grow = Math.round(wave * 4);
        this.strokeDiamond(
          g,
          x,
          y,
          HALF_W + grow,
          HALF_H + Math.round(grow / 2),
          kosColor,
          2,
          0.85,
        );
      }

      if (cluster.type === 'COMMERCIAL' && s.treasury >= 1300 && s.protest_risk < 40) {
        const grow = Math.round(wave * 6);
        this.strokeDiamond(
          g,
          x,
          y,
          HALF_W + grow,
          HALF_H + Math.round(grow / 2),
          PALETTE.moss,
          2,
          0.95 - wave * 0.4,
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
        } else if (!cluster && DECOR_TREES.has(`${col},${row}`)) {
          this.drawPixelTree(g, x, y);
        }
      }
    }
  }

  private drawClusterBuilding(
    g: Phaser.GameObjects.Graphics,
    cluster: ClusterUnit,
    cx: number,
    cy: number,
  ): void {
    const s = this.currentState;
    const lvlBonus = (cluster.level - 1) * 9;

    switch (cluster.type) {
      case 'GOV': {
        this.drawIsoBox(g, cx, cy + 3, 22, 11, 6, {
          top: PALETTE.paper,
          left: PALETTE.paperShade,
          right: PALETTE.earthLeft,
        });
        this.drawIsoBox(g, cx, cy - 3, 18, 9, 18, {
          top: PALETTE.cream,
          left: PALETTE.cream,
          right: PALETTE.paperShade,
        });
        this.drawIsoBox(g, cx, cy - 21, 20, 10, 5, {
          top: PALETTE.terracotta,
          left: PALETTE.terracotta,
          right: PALETTE.terracottaDark,
        });
        this.drawIsoBox(g, cx, cy - 26, 7, 3, 10, {
          top: PALETTE.cream,
          left: PALETTE.paper,
          right: PALETTE.paperShade,
        });
        g.lineStyle(2, PALETTE.ink, 1);
        g.strokeLineShape(new Phaser.Geom.Line(cx, cy - 38, cx, cy - 48));
        g.fillStyle(PALETTE.terracotta, 1);
        g.fillRect(cx + 1, cy - 48, 8, 3);
        g.fillStyle(PALETTE.cream, 1);
        g.fillRect(cx + 1, cy - 45, 8, 3);
        g.strokeRect(cx + 1, cy - 48, 8, 6);
        break;
      }

      case 'CAMPUS': {
        this.drawIsoBox(g, cx, cy + 3, 21, 10, 22, {
          top: PALETTE.cream,
          left: PALETTE.cream,
          right: PALETTE.paperShade,
        });
        this.drawIsoBox(g, cx, cy - 19, 23, 11, 5, {
          top: PALETTE.slateRoof,
          left: PALETTE.slateRoof,
          right: PALETTE.slateRoofDark,
        });
        this.drawIsoBox(g, cx - 4, cy - 24, 10, 5, 9, {
          top: PALETTE.mustard,
          left: PALETTE.cream,
          right: PALETTE.paperShade,
        });
        this.drawIsoWindows(g, cx, cy + 1, true);
        this.drawIsoWindows(g, cx, cy + 1, false);

        if (s.protest_risk >= 60) {
          for (const off of [
            { dx: -11, dy: 9 },
            { dx: 0, dy: 12 },
            { dx: 11, dy: 9 },
          ]) {
            const px = cx + off.dx;
            const py = cy + off.dy;
            g.lineStyle(2, PALETTE.ink, 1);
            g.strokeLineShape(new Phaser.Geom.Line(px, py, px, py - 8));
            g.fillStyle(PALETTE.terracotta, 1);
            g.fillRect(px - 4, py - 13, 8, 5);
            g.strokeRect(px - 4, py - 13, 8, 5);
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
            : { top: PALETTE.terracotta, left: PALETTE.terracotta, right: PALETTE.terracottaDark };

        this.drawIsoBox(g, cx - 6, cy + 1, 11, 5, 14 + lvlBonus, wallColors);
        this.drawIsoBox(g, cx - 6, cy - (13 + lvlBonus), 12, 6, 4, roofColors);
        this.drawIsoBox(g, cx + 7, cy + 4, 11, 5, 11 + Math.round(lvlBonus * 0.7), wallColors);
        this.drawIsoBox(
          g,
          cx + 7,
          cy - (7 + Math.round(lvlBonus * 0.7)),
          12,
          6,
          4,
          roofColors,
        );
        break;
      }

      case 'COMMERCIAL': {
        const isBooming = s.treasury >= 1300 && s.protest_risk < 40;
        const awningPrimary = isBooming ? PALETTE.moss : PALETTE.mustard;
        const awningDark = isBooming ? PALETTE.mossDark : PALETTE.mustardDark;

        this.drawIsoBox(g, cx - 6, cy + 2, 11, 5, 10 + lvlBonus, {
          top: PALETTE.cream,
          left: PALETTE.cream,
          right: PALETTE.paperShade,
        });
        this.drawIsoBox(g, cx - 6, cy - (8 + lvlBonus), 13, 6, 4, {
          top: awningPrimary,
          left: awningPrimary,
          right: awningDark,
        });

        this.drawIsoBox(g, cx + 8, cy + 5, 9, 4, 8 + Math.round(lvlBonus * 0.6), {
          top: PALETTE.paper,
          left: PALETTE.cream,
          right: PALETTE.paperShade,
        });
        this.drawIsoBox(g, cx + 8, cy - (3 + Math.round(lvlBonus * 0.6)), 11, 5, 3, {
          top: PALETTE.terracotta,
          left: PALETTE.terracotta,
          right: PALETTE.terracottaDark,
        });
        break;
      }

      case 'PUBLIC': {
        this.drawIsoBox(g, cx, cy + 2, 14, 7, 4, {
          top: PALETTE.water,
          left: PALETTE.paper,
          right: PALETTE.paperShade,
        });
        this.drawIsoBox(g, cx, cy - 2, 5, 2, 6, {
          top: PALETTE.cream,
          left: PALETTE.paper,
          right: PALETTE.paperShade,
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
  ): void {
    g.fillStyle(PALETTE.windowLit, 1);
    g.lineStyle(1, PALETTE.ink, 1);
    const dir = leftSide ? -1 : 1;
    for (let floor = 0; floor < 2; floor++) {
      for (let slot = 1; slot <= 2; slot++) {
        const wx = cx + dir * (slot * 5.5);
        const wy = baseY - 6 - floor * 7 + slot * 2;
        g.fillRect(wx - 1.5, wy - 2, 3, 4);
        g.strokeRect(wx - 1.5, wy - 2, 3, 4);
      }
    }
  }

  private drawPixelTree(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
    this.drawIsoBox(g, cx, cy + 1, 3, 1.5, 5, {
      top: PALETTE.earthLeft,
      left: PALETTE.earthLeft,
      right: PALETTE.earthRight,
    });
    this.drawIsoBox(g, cx, cy - 4, 8, 4, 9, {
      top: PALETTE.moss,
      left: PALETTE.moss,
      right: PALETTE.mossDark,
    });
  }

  private updateOverlayLabelsAndBadges(): void {
    const s = this.currentState;

    for (const c of this.clusters) {
      const entry = this.labelEntries.get(c.id);
      if (!entry) continue;

      const isActive = isPovFocus(c.type, this.activePov);
      const isHome = this.activePov === 'student' && c.id === this.homeClusterId;

      if (isActive) {
        const activeFill = this.activePov === 'government' ? PALETTE.ink : PALETTE.cream;
        const activeText = this.activePov === 'government' ? '#FAF7F0' : '#1C1917';
        const activeSub = this.activePov === 'government' ? '#F6C270' : '#D94E34';

        entry.bg.setFillStyle(activeFill, 1);
        entry.bg.setStrokeStyle(2, PALETTE.ink);
        entry.titleText.setColor(activeText);
        entry.subText.setText(
          isHome ? '★ RUMAHMU' : `● Lv.${c.level} (${c.col},${c.row})`,
        );
        entry.subText.setColor(activeSub);
        entry.container.setAlpha(1);
      } else {
        entry.bg.setFillStyle(PALETTE.paper, 0.9);
        entry.bg.setStrokeStyle(2, PALETTE.ink);
        entry.titleText.setColor('#57534E');
        entry.subText.setText(`Lv.${c.level} (${c.col},${c.row})`);
        entry.subText.setColor('#57534E');
        entry.container.setAlpha(0.75);
      }

      let badgeLabel: string | null = null;
      let badgeColor: number = PALETTE.terracotta;
      let badgeTextColor = '#FAF7F0';

      if (c.type === 'CAMPUS' && s.protest_risk >= 60) {
        badgeLabel = `! DEMO ${Math.round(s.protest_risk)}%`;
        badgeColor = PALETTE.terracotta;
      } else if (c.type === 'RESIDENTIAL' && s.student_kos_cost > 1400) {
        badgeLabel = `KOS Rp${(s.student_kos_cost / 1000).toFixed(2)}jt`;
        badgeColor = s.student_kos_cost > 1520 ? PALETTE.terracotta : PALETTE.mustard;
        badgeTextColor = s.student_kos_cost > 1520 ? '#FAF7F0' : '#1C1917';
      } else if (c.type === 'COMMERCIAL' && s.treasury >= 1300 && s.protest_risk < 40) {
        badgeLabel = '+ UMKM RAMAI';
        badgeColor = PALETTE.moss;
      } else if (isHome) {
        badgeLabel = 'RUMAHMU';
        badgeColor = PALETTE.terracotta;
      }

      if (badgeLabel) {
        entry.alertBg.setFillStyle(badgeColor, 1);
        entry.alertText.setText(badgeLabel);
        entry.alertText.setColor(badgeTextColor);
        entry.alertContainer.setVisible(true);
      } else {
        entry.alertContainer.setVisible(false);
      }
    }
  }

  private animateActiveLabels(): void {
    for (const c of this.clusters) {
      if (!isPovFocus(c.type, this.activePov)) continue;
      const entry = this.labelEntries.get(c.id);
      if (!entry) continue;

      this.tweens.killTweensOf(entry.container);
      entry.container.setScale(1);
      this.tweens.add({
        targets: entry.container,
        scaleX: 1.07,
        scaleY: 1.07,
        duration: 130,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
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
  ): void {
    const pts = [
      { x: cx, y: cy - hh },
      { x: cx + hw, y: cy },
      { x: cx, y: cy + hh },
      { x: cx - hw, y: cy },
    ];
    g.fillStyle(fillColor, 1);
    g.fillPoints(pts, true);
    g.lineStyle(lineWidth, strokeColor, 0.55);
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
  ): void {
    g.fillStyle(fillColor, 1);
    g.fillPoints(pts, true);
    g.lineStyle(1.5, strokeColor, 1);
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
