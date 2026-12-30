import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { CityScene, type HoverPayload } from '../game/scenes/CityScene';
import type { ActivePOV, BuildTool, CityState, ClusterUnit } from '../game/types';

interface PhaserGameProps {
  cityState: CityState;
  activePov: ActivePOV;
  clusters?: ClusterUnit[];
  homeClusterId?: string;
  selectedTool?: BuildTool;
  onClusterHover?: (payload: HoverPayload) => void;
  onTileClick?: (col: number, row: number) => void;
  onSceneReady?: (scene: CityScene) => void;
  className?: string;
}

export default function PhaserGame({
  cityState,
  activePov,
  clusters,
  homeClusterId,
  selectedTool = 'INSPECT',
  onClusterHover,
  onTileClick,
  onSceneReady,
  className = '',
}: PhaserGameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const latestPropsRef = useRef({
    cityState,
    activePov,
    clusters,
    homeClusterId,
    selectedTool,
    onClusterHover,
    onTileClick,
    onSceneReady,
  });

  useEffect(() => {
    latestPropsRef.current = {
      cityState,
      activePov,
      clusters,
      homeClusterId,
      selectedTool,
      onClusterHover,
      onTileClick,
      onSceneReady,
    };
  }, [
    cityState,
    activePov,
    clusters,
    homeClusterId,
    selectedTool,
    onClusterHover,
    onTileClick,
    onSceneReady,
  ]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialWidth = Math.max(320, container.clientWidth || window.innerWidth);
    const initialHeight = Math.max(360, container.clientHeight || window.innerHeight);

    const cityScene = new CityScene();

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container,
      width: initialWidth,
      height: initialHeight,
      backgroundColor: '#E5DFC5',
      pixelArt: true,
      antialias: false,
      roundPixels: true,
      banner: false,
      audio: { noAudio: true },
      input: {
        keyboard: {
          capture: [],
        },
      },
      scene: [cityScene],
    });

    gameRef.current = game;

    const syncLatestState = () => {
      const scene = game.scene.getScene('CityScene') as CityScene | undefined;
      if (scene) {
        const latest = latestPropsRef.current;
        scene.setOnHover(latest.onClusterHover);
        scene.setOnTileClick(latest.onTileClick);
        scene.setSelectedTool(latest.selectedTool);
        scene.updateCityVisuals(
          latest.cityState,
          latest.activePov,
          latest.clusters,
          latest.homeClusterId,
        );
        latest.onSceneReady?.(scene);
      }
    };

    game.events.once(Phaser.Core.Events.READY, syncLatestState);

    const handleVisibilityChange = () => {
      if (document.hidden) {
        game.loop.sleep();
      } else {
        game.loop.wake();
        syncLatestState();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || !gameRef.current) return;
      const nextWidth = Math.max(320, Math.floor(entry.contentRect.width));
      const nextHeight = Math.max(360, Math.floor(entry.contentRect.height));
      if (
        nextWidth !== gameRef.current.scale.width ||
        nextHeight !== gameRef.current.scale.height
      ) {
        gameRef.current.scale.resize(nextWidth, nextHeight);
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      gameRef.current = null;
      game.destroy(true);
    };
  }, []);

  useEffect(() => {
    const game = gameRef.current;
    if (!game) return;
    const scene = game.scene.getScene('CityScene') as CityScene | undefined;
    if (scene) {
      scene.setOnHover(onClusterHover);
      scene.setOnTileClick(onTileClick);
      scene.setSelectedTool(selectedTool);
      scene.updateCityVisuals(cityState, activePov, clusters, homeClusterId);
    }
  }, [cityState, activePov, clusters, homeClusterId, selectedTool, onClusterHover, onTileClick]);

  return (
    <div
      ref={containerRef}
      className={`h-full w-full overflow-hidden bg-[#E5DFC5] ${className}`.trim()}
      aria-label="Peta isometrik Kota Kampus 20x20"
    />
  );
}
