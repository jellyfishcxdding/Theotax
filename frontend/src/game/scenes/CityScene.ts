import Phaser from 'phaser';
import {
  CITY_ZONES,
  INITIAL_CITY_STATE,
  type ActivePOV,
  type CityState,
  type CityZoneSpec,
  type ZoneId,
} from '../types';

const GRID_SIZE = 6;
const TILE_WIDTH = 96;
const TILE_HEIGHT = 48;
const HALF_W = TILE_WIDTH / 2;
const HALF_H = TILE_HEIGHT / 2;
const SLAB_DEPTH = 14;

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
  parkTile: 0xc5d8a8,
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

interface ZoneVisualGroup {
  spec: CityZoneSpec;
  labelContainer: Phaser.GameObjects.Container;
  labelBg: Phaser.GameObjects.Rectangle;
  labelText: Phaser.GameObjects.Text;
  subText: Phaser.GameObjects.Text;
  alertContainer: Phaser.GameObjects.Container;
  alertBg: Phaser.GameObjects.Rectangle;
  alertText: Phaser.GameObjects.Text;
}

export class CityScene extends Phaser.Scene {
  private currentState: CityState = { ...INITIAL_CITY_STATE };
  private activePov: ActivePOV = 'government';
  private isCreated = false;

  private originX = 0;
  private originY = 0;

  private backdropGraphics!: Phaser.GameObjects.Graphics;
  private groundGraphics!: Phaser.GameObjects.Graphics;
  private pulseGraphics!: Phaser.GameObjects.Graphics;
  private buildingGraphics!: Phaser.GameObjects.Graphics;
  private zoneVisuals = new Map<ZoneId, ZoneVisualGroup>();

  private pulsePhase = 0;

  constructor() {
    super({ key: 'CityScene' });
  }

  public init(data?: { state?: CityState; activePov?: ActivePOV }): void {
    if (data?.state) {
      this.currentState = { ...data.state };
    }
    if (data?.activePov) {
      this.activePov = data.activePov;
    }
  }

  public create(): void {
    this.cameras.main.setBackgroundColor('#F1EBDD');
    this.computeOrigin(this.scale.width, this.scale.height);

    this.backdropGraphics = this.add.graphics().setDepth(0);
    this.groundGraphics = this.add.graphics().setDepth(10);
    this.pulseGraphics = this.add.graphics().setDepth(20);
    this.buildingGraphics = this.add.graphics().setDepth(40);

    this.createZoneOverlays();

    this.scale.on('resize', this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.handleResize, this);
    });

    this.isCreated = true;
    this.redrawStaticAndReactiveLayers();
  }

  public override update(_time: number, delta: number): void {
    if (!this.isCreated) return;

    this.pulsePhase = (this.pulsePhase + delta * 0.0045) % (Math.PI * 2);
    this.drawPulseLayer();
  }

  /**
   * Updates all isometric zone visuals, highlights, and protest/cost/growth indicators
   * in-place without recreating the Phaser game or scene.
   */
  public updateCityVisuals(state: CityState, activePov: ActivePOV): void {
    const prevPov = this.activePov;
    const prevTurn = this.currentState.turn;

    this.currentState = { ...state };
    this.activePov = activePov;

    if (!this.isCreated) return;

    this.redrawStaticAndReactiveLayers();

    if (prevPov !== activePov || prevTurn !== state.turn) {
      this.animateActiveZoneLabels();
    }
  }

  /** Exact isometric projection formula from Section 2C */
  private projectIso(col: number, row: number): { x: number; y: number } {
    const screenX = this.originX + (col - row) * HALF_W;
    const screenY = this.originY + (col + row) * HALF_H;
    return { x: Math.round(screenX), y: Math.round(screenY) };
  }

  private computeOrigin(width: number, height: number): void {
    const gridPixelSpanY = (GRID_SIZE - 1) * TILE_HEIGHT; // 5 * 48 = 240
    this.originX = Math.round(width / 2);
    this.originY = Math.round((height - gridPixelSpanY) / 2 + 18);
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    if (!this.isCreated) return;
    this.computeOrigin(gameSize.width, gameSize.height);
    this.positionZoneOverlays();
    this.redrawStaticAndReactiveLayers();
  }

  private createZoneOverlays(): void {
    this.zoneVisuals.clear();

    for (const spec of CITY_ZONES) {
      const labelBg = this.add
        .rectangle(0, 0, 128, 30, PALETTE.cream)
        .setStrokeStyle(2, PALETTE.ink);

      const labelText = this.add
        .text(0, -5, spec.shortLabel, {
          fontFamily: '"Pixelify Sans", monospace',
          fontSize: '12px',
          color: '#1C1917',
          fontStyle: 'bold',
        })
        .setOrigin(0.5, 0.5);

      const subText = this.add
        .text(0, 8, `(${spec.col},${spec.row})`, {
          fontFamily: '"IBM Plex Mono", monospace',
          fontSize: '10px',
          color: '#57534E',
        })
        .setOrigin(0.5, 0.5);

      const labelContainer = this.add
        .container(0, 0, [labelBg, labelText, subText])
        .setDepth(100 + (spec.col + spec.row));

      const alertBg = this.add
        .rectangle(0, 0, 102, 20, PALETTE.terracotta)
        .setStrokeStyle(2, PALETTE.ink);

      const alertText = this.add
        .text(0, 0, '', {
          fontFamily: '"Pixelify Sans", monospace',
          fontSize: '11px',
          color: '#FAF7F0',
          fontStyle: 'bold',
        })
        .setOrigin(0.5, 0.5);

      const alertContainer = this.add
        .container(0, 0, [alertBg, alertText])
        .setDepth(200 + (spec.col + spec.row))
        .setVisible(false);

      this.zoneVisuals.set(spec.id, {
        spec,
        labelContainer,
        labelBg,
        labelText,
        subText,
        alertContainer,
        alertBg,
        alertText,
      });
    }

    this.positionZoneOverlays();
  }

  private positionZoneOverlays(): void {
    const roofOffset: Record<ZoneId, number> = {
      balai_kota: 74,
      kampus: 72,
      kosan: 64,
      umkm: 56,
    };

    for (const [id, group] of this.zoneVisuals.entries()) {
      const { x, y } = this.projectIso(group.spec.col, group.spec.row);
      const labelY = y - roofOffset[id];
      group.labelContainer.setPosition(x, labelY);
      group.alertContainer.setPosition(x, labelY - 26);
    }
  }

  private redrawStaticAndReactiveLayers(): void {
    this.drawBackdrop();
    this.drawGroundGrid();
    this.drawBuildingsAndProps();
    this.updateOverlayLabelsAndBadges();
    this.drawPulseLayer();
  }

  private drawBackdrop(): void {
    const g = this.backdropGraphics;
    const w = this.scale.width;
    const h = this.scale.height;
    g.clear();

    // Warm sunset horizon band at top of canvas
    const bandHeights = [
      { ratio: 0.16, color: 0xe9967a, alpha: 0.35 },
      { ratio: 0.3, color: 0xf6c270, alpha: 0.28 },
    ];
    let prevY = 0;
    for (const band of bandHeights) {
      const nextY = Math.round(h * band.ratio);
      g.fillStyle(band.color, band.alpha);
      g.fillRect(0, prevY, w, nextY - prevY);
      prevY = nextY;
    }

    // Subtle pixel corner registration marks
    g.lineStyle(2, PALETTE.ink, 0.25);
    const pad = 10;
    const arm = 14;
    // Top-left
    g.strokeLineShape(new Phaser.Geom.Line(pad, pad, pad + arm, pad));
    g.strokeLineShape(new Phaser.Geom.Line(pad, pad, pad, pad + arm));
    // Top-right
    g.strokeLineShape(new Phaser.Geom.Line(w - pad - arm, pad, w - pad, pad));
    g.strokeLineShape(new Phaser.Geom.Line(w - pad, pad, w - pad, pad + arm));
    // Bottom-left
    g.strokeLineShape(new Phaser.Geom.Line(pad, h - pad, pad + arm, h - pad));
    g.strokeLineShape(new Phaser.Geom.Line(pad, h - pad - arm, pad, h - pad));
    // Bottom-right
    g.strokeLineShape(new Phaser.Geom.Line(w - pad - arm, h - pad, w - pad, h - pad));
    g.strokeLineShape(new Phaser.Geom.Line(w - pad, h - pad - arm, w - pad, h - pad));
  }

  private isRoadTile(col: number, row: number): boolean {
    const onRingCol = (col === 1 || col === 4) && row >= 1 && row <= 4;
    const onRingRow = (row === 1 || row === 4) && col >= 1 && col <= 4;
    const isZoneCorner = (col === 1 || col === 4) && (row === 1 || row === 4);
    return (onRingCol || onRingRow) && !isZoneCorner;
  }

  private isCentralPlaza(col: number, row: number): boolean {
    return col >= 2 && col <= 3 && row >= 2 && row <= 3;
  }

  private getZoneAt(col: number, row: number): CityZoneSpec | undefined {
    return CITY_ZONES.find((z) => z.col === col && z.row === row);
  }

  private drawGroundGrid(): void {
    const g = this.groundGraphics;
    g.clear();

    // Back-to-front isometric traversal
    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        const { x, y } = this.projectIso(col, row);
        const zone = this.getZoneAt(col, row);
        const isRoad = this.isRoadTile(col, row);
        const isPlaza = this.isCentralPlaza(col, row);

        let fillColor: number = (col + row) % 2 === 0 ? PALETTE.grassLight : PALETTE.grassAlt;

        if (isRoad) {
          fillColor = PALETTE.road;
        } else if (isPlaza) {
          fillColor = PALETTE.parkTile;
        } else if (zone) {
          fillColor = this.getZonePadColor(zone.id);
        }

        this.drawDiamond(g, x, y, HALF_W, HALF_H, fillColor, PALETTE.ink, 2);

        // Road center dashes
        if (isRoad) {
          g.lineStyle(2, PALETTE.roadMarking, 0.85);
          if (row === 1 || row === 4) {
            g.strokeLineShape(new Phaser.Geom.Line(x - 12, y - 6, x + 12, y + 6));
          } else {
            g.strokeLineShape(new Phaser.Geom.Line(x + 12, y - 6, x - 12, y + 6));
          }
        }

        // Outer island 3D earth slab along front-left (col === 0 or row === 5) and front-right (col === 5 or row === 5)
        if (row === GRID_SIZE - 1) {
          // Left-facing front rim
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
          // Right-facing front rim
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

  private getZonePadColor(zoneId: ZoneId): number {
    const s = this.currentState;
    if (zoneId === 'kosan' && s.student_kos_cost > 1400) {
      return s.student_kos_cost > 1520 ? 0xf5c2b8 : 0xf7df9c;
    }
    if (zoneId === 'kampus' && s.protest_risk >= 60) {
      return 0xf5c2b8;
    }
    if (zoneId === 'umkm' && s.treasury >= 1300 && s.protest_risk < 40) {
      return 0xc2e0c9;
    }
    return PALETTE.cream;
  }

  private drawPulseLayer(): void {
    const g = this.pulseGraphics;
    g.clear();

    const wave = (Math.sin(this.pulsePhase) + 1) / 2; // 0..1
    const s = this.currentState;

    for (const zone of CITY_ZONES) {
      const { x, y } = this.projectIso(zone.col, zone.row);
      const isActivePov = zone.pov === this.activePov;

      // Active POV crisp highlight frame
      if (isActivePov) {
        const expand = 2 + Math.round(wave * 2);
        const povColor = zone.pov === 'government' ? PALETTE.ink : PALETTE.terracotta;
        this.strokeDiamond(g, x, y, HALF_W - 4 + expand, HALF_H - 2 + Math.round(expand / 2), povColor, 3, 0.9);
      }

      // Protest pulse on Kampus Utama (protest_risk >= 60)
      if (zone.id === 'kampus' && s.protest_risk >= 60) {
        const grow = Math.round(wave * 8);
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

      // Kos high-rent warning border on Kawasan Kosan (student_kos_cost > 1400)
      if (zone.id === 'kosan' && s.student_kos_cost > 1400) {
        const kosColor = s.student_kos_cost > 1520 ? PALETTE.terracotta : PALETTE.mustard;
        const grow = Math.round(wave * 5);
        this.strokeDiamond(g, x, y, HALF_W + grow, HALF_H + Math.round(grow / 2), kosColor, 3, 0.85);
      }

      // Growth pulse on Warung & UMKM (treasury >= 1300 && protest_risk < 40)
      if (zone.id === 'umkm' && s.treasury >= 1300 && s.protest_risk < 40) {
        const grow = Math.round(wave * 8);
        this.strokeDiamond(
          g,
          x,
          y,
          HALF_W + grow,
          HALF_H + Math.round(grow / 2),
          PALETTE.moss,
          3,
          0.95 - wave * 0.4,
        );
      }
    }
  }

  private drawBuildingsAndProps(): void {
    const g = this.buildingGraphics;
    g.clear();

    // Draw row-by-row, col-by-col in painter's order so front objects overlap back objects properly
    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        const { x, y } = this.projectIso(col, row);
        const zone = this.getZoneAt(col, row);

        if (zone) {
          this.drawZoneBuilding(g, zone.id, x, y);
        } else if (col === 2 && row === 2) {
          this.drawParkFountain(g, x, y);
        } else if (
          (col === 0 && (row === 0 || row === 2 || row === 5)) ||
          (col === 5 && (row === 0 || row === 3 || row === 5)) ||
          (row === 0 && col === 3) ||
          (row === 5 && col === 2) ||
          (col === 3 && row === 3)
        ) {
          this.drawPixelTree(g, x, y);
        }
      }
    }
  }

  private drawZoneBuilding(g: Phaser.GameObjects.Graphics, id: ZoneId, cx: number, cy: number): void {
    const s = this.currentState;

    switch (id) {
      case 'balai_kota': {
        // Civic Hall plinth + main hall + clock/flag tower
        this.drawIsoBox(g, cx, cy + 4, 32, 16, 8, {
          top: PALETTE.paper,
          left: PALETTE.paperShade,
          right: PALETTE.earthLeft,
        });
        this.drawIsoBox(g, cx, cy - 4, 26, 13, 24, {
          top: PALETTE.cream,
          left: PALETTE.cream,
          right: PALETTE.paperShade,
        });
        // Terracotta civic roof cap
        this.drawIsoBox(g, cx, cy - 28, 28, 14, 6, {
          top: PALETTE.terracotta,
          left: PALETTE.terracotta,
          right: PALETTE.terracottaDark,
        });
        // Central tower
        this.drawIsoBox(g, cx, cy - 34, 10, 5, 14, {
          top: PALETTE.cream,
          left: PALETTE.paper,
          right: PALETTE.paperShade,
        });
        // Flagpole + Merah Putih flag
        g.lineStyle(2, PALETTE.ink, 1);
        g.strokeLineShape(new Phaser.Geom.Line(cx, cy - 50, cx, cy - 63));
        g.fillStyle(PALETTE.terracotta, 1);
        g.fillRect(cx + 1, cy - 63, 9, 4);
        g.fillStyle(PALETTE.cream, 1);
        g.fillRect(cx + 1, cy - 59, 9, 4);
        g.strokeRect(cx + 1, cy - 63, 9, 8);
        break;
      }

      case 'kampus': {
        // Multi-story main campus building
        this.drawIsoBox(g, cx, cy + 4, 30, 15, 30, {
          top: PALETTE.cream,
          left: PALETTE.cream,
          right: PALETTE.paperShade,
        });
        this.drawIsoBox(g, cx, cy - 26, 32, 16, 6, {
          top: PALETTE.slateRoof,
          left: PALETTE.slateRoof,
          right: PALETTE.slateRoofDark,
        });
        // Upper lecture tower wing
        this.drawIsoBox(g, cx - 6, cy - 32, 14, 7, 12, {
          top: PALETTE.mustard,
          left: PALETTE.cream,
          right: PALETTE.paperShade,
        });
        // Pixel windows along front faces
        this.drawIsoWindows(g, cx, cy + 2, true);
        this.drawIsoWindows(g, cx, cy + 2, false);

        // Visual protest placards in front of campus when protest_risk >= 60
        if (s.protest_risk >= 60) {
          const offsets = [
            { dx: -16, dy: 12 },
            { dx: 0, dy: 16 },
            { dx: 16, dy: 12 },
          ];
          for (const off of offsets) {
            const px = cx + off.dx;
            const py = cy + off.dy;
            g.lineStyle(2, PALETTE.ink, 1);
            g.strokeLineShape(new Phaser.Geom.Line(px, py, px, py - 10));
            g.fillStyle(PALETTE.terracotta, 1);
            g.fillRect(px - 5, py - 16, 10, 7);
            g.strokeRect(px - 5, py - 16, 10, 7);
          }
        }
        break;
      }

      case 'kosan': {
        // Dynamic color shift when student_kos_cost > 1400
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

        // Twin 2-story kosan blocks
        this.drawIsoBox(g, cx - 9, cy + 1, 16, 8, 20, wallColors);
        this.drawIsoBox(g, cx - 9, cy - 19, 18, 9, 5, roofColors);

        this.drawIsoBox(g, cx + 10, cy + 5, 16, 8, 16, wallColors);
        this.drawIsoBox(g, cx + 10, cy - 11, 18, 9, 5, roofColors);
        break;
      }

      case 'umkm': {
        const isBooming = s.treasury >= 1300 && s.protest_risk < 40;
        const awningPrimary = isBooming ? PALETTE.moss : PALETTE.mustard;
        const awningDark = isBooming ? PALETTE.mossDark : PALETTE.mustardDark;

        // Warteg & UMKM stall base
        this.drawIsoBox(g, cx - 8, cy + 2, 16, 8, 14, {
          top: PALETTE.cream,
          left: PALETTE.cream,
          right: PALETTE.paperShade,
        });
        this.drawIsoBox(g, cx - 8, cy - 12, 19, 9, 5, {
          top: awningPrimary,
          left: awningPrimary,
          right: awningDark,
        });

        // Second street-food kiosk
        this.drawIsoBox(g, cx + 11, cy + 6, 13, 6, 12, {
          top: PALETTE.paper,
          left: PALETTE.cream,
          right: PALETTE.paperShade,
        });
        this.drawIsoBox(g, cx + 11, cy - 6, 15, 7, 4, {
          top: PALETTE.terracotta,
          left: PALETTE.terracotta,
          right: PALETTE.terracottaDark,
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
        const wx = cx + dir * (slot * 8);
        const wy = baseY - 9 - floor * 10 + slot * 3;
        g.fillRect(wx - 2, wy - 3, 4, 5);
        g.strokeRect(wx - 2, wy - 3, 4, 5);
      }
    }
  }

  private drawParkFountain(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
    this.drawIsoBox(g, cx, cy + 3, 18, 9, 5, {
      top: PALETTE.water,
      left: PALETTE.paper,
      right: PALETTE.paperShade,
    });
    this.drawIsoBox(g, cx, cy - 2, 6, 3, 8, {
      top: PALETTE.cream,
      left: PALETTE.paper,
      right: PALETTE.paperShade,
    });
  }

  private drawPixelTree(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
    // Trunk
    this.drawIsoBox(g, cx, cy + 2, 4, 2, 7, {
      top: PALETTE.earthLeft,
      left: PALETTE.earthLeft,
      right: PALETTE.earthRight,
    });
    // Canopy
    this.drawIsoBox(g, cx, cy - 5, 12, 6, 12, {
      top: PALETTE.moss,
      left: PALETTE.moss,
      right: PALETTE.mossDark,
    });
  }

  private updateOverlayLabelsAndBadges(): void {
    const s = this.currentState;

    for (const [id, group] of this.zoneVisuals.entries()) {
      const isActive = group.spec.pov === this.activePov;

      // POV label styling
      if (isActive) {
        const activeFill = group.spec.pov === 'government' ? PALETTE.ink : PALETTE.cream;
        const activeText = group.spec.pov === 'government' ? '#FAF7F0' : '#1C1917';
        const activeSub = group.spec.pov === 'government' ? '#F6C270' : '#D94E34';

        group.labelBg.setFillStyle(activeFill, 1);
        group.labelBg.setStrokeStyle(2, PALETTE.ink);
        group.labelText.setColor(activeText);
        group.subText.setText(`● POV AKTIF (${group.spec.col},${group.spec.row})`);
        group.subText.setColor(activeSub);
        group.labelContainer.setAlpha(1);
      } else {
        group.labelBg.setFillStyle(PALETTE.paper, 0.92);
        group.labelBg.setStrokeStyle(2, PALETTE.ink);
        group.labelText.setColor('#57534E');
        group.subText.setText(`(${group.spec.col},${group.spec.row})`);
        group.subText.setColor('#57534E');
        group.labelContainer.setAlpha(0.78);
      }

      // Dynamic zone status badge
      let badgeLabel: string | null = null;
      let badgeColor: number = PALETTE.terracotta;
      let badgeTextColor = '#FAF7F0';

      if (id === 'kampus' && s.protest_risk >= 60) {
        badgeLabel = `! DEMO ${Math.round(s.protest_risk)}%`;
        badgeColor = PALETTE.terracotta;
      } else if (id === 'kosan' && s.student_kos_cost > 1400) {
        badgeLabel = `KOS Rp${(s.student_kos_cost / 1000).toFixed(2)}jt`;
        badgeColor = s.student_kos_cost > 1520 ? PALETTE.terracotta : PALETTE.mustard;
        badgeTextColor = s.student_kos_cost > 1520 ? '#FAF7F0' : '#1C1917';
      } else if (id === 'umkm' && s.treasury >= 1300 && s.protest_risk < 40) {
        badgeLabel = '+ UMKM TUMBUH';
        badgeColor = PALETTE.moss;
      }

      if (badgeLabel) {
        group.alertBg.setFillStyle(badgeColor, 1);
        group.alertText.setText(badgeLabel);
        group.alertText.setColor(badgeTextColor);
        group.alertContainer.setVisible(true);
      } else {
        group.alertContainer.setVisible(false);
      }
    }
  }

  private animateActiveZoneLabels(): void {
    for (const group of this.zoneVisuals.values()) {
      if (group.spec.pov !== this.activePov) continue;

      this.tweens.killTweensOf(group.labelContainer);
      group.labelContainer.setScale(1);
      this.tweens.add({
        targets: group.labelContainer,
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
    g.lineStyle(lineWidth, strokeColor, 1);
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
    g.lineStyle(2, strokeColor, 1);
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

    // Left wall
    this.fillQuad(g, [tLeft, tBottom, bBottom, bLeft], colors.left, PALETTE.ink);
    // Right wall
    this.fillQuad(g, [tBottom, tRight, bRight, bBottom], colors.right, PALETTE.ink);
    // Top face
    this.fillQuad(g, [tTop, tRight, tBottom, tLeft], colors.top, PALETTE.ink);
  }
}
