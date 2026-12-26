import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { CityScene } from '../game/scenes/CityScene';
import type { ActivePOV, CityState } from '../game/types';

interface PhaserGameProps {
  cityState: CityState;
  activePov: ActivePOV;
  className?: string;
}

export default function PhaserGame({
  cityState,
  activePov,
  className = '',
}: PhaserGameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const latestPropsRef = useRef<{ cityState: CityState; activePov: ActivePOV }>({
    cityState,
    activePov,
  });

  useEffect(() => {
    latestPropsRef.current = { cityState, activePov };
  }, [cityState, activePov]);

  // Mount Phaser 3 instance once; destroy cleanly on unmount
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialWidth = Math.max(320, container.clientWidth || 680);
    const initialHeight = Math.max(360, container.clientHeight || 480);

    const cityScene = new CityScene();

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container,
      width: initialWidth,
      height: initialHeight,
      backgroundColor: '#F1EBDD',
      pixelArt: true,
      antialias: false,
      roundPixels: true,
      banner: false,
      audio: {
        noAudio: true,
      },
      scene: [cityScene],
    });

    gameRef.current = game;

    const syncLatestState = () => {
      const scene = game.scene.getScene('CityScene') as CityScene | undefined;
      if (scene) {
        const { cityState: latestState, activePov: latestPov } = latestPropsRef.current;
        scene.updateCityVisuals(latestState, latestPov);
      }
    };

    game.events.once(Phaser.Core.Events.READY, syncLatestState);

    // Web-games performance rule: pause game loop when browser tab is hidden
    const handleVisibilityChange = () => {
      if (document.hidden) {
        game.loop.sleep();
      } else {
        game.loop.wake();
        syncLatestState();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Web-games audio rule: resume WebAudio context on first user pointer gesture if enabled
    const unlockAudioOnGesture = () => {
      const soundManager = game.sound as Phaser.Sound.WebAudioSoundManager;
      if (soundManager && 'context' in soundManager && soundManager.context?.state === 'suspended') {
        void soundManager.context.resume();
      }
    };
    container.addEventListener('pointerdown', unlockAudioOnGesture, { once: true });

    // Responsive canvas sizing without recreating Phaser instance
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
      container.removeEventListener('pointerdown', unlockAudioOnGesture);
      gameRef.current = null;
      game.destroy(true);
    };
  }, []);

  // Push state & POV updates directly into the running CityScene
  useEffect(() => {
    const game = gameRef.current;
    if (!game) return;
    const scene = game.scene.getScene('CityScene') as CityScene | undefined;
    if (scene) {
      scene.updateCityVisuals(cityState, activePov);
    }
  }, [cityState, activePov]);

  return (
    <div
      ref={containerRef}
      className={`relative h-[460px] w-full overflow-hidden bg-paper sm:h-[510px] ${className}`.trim()}
      aria-label="Peta isometrik Kota Kampus"
    />
  );
}
