import { useMotionOff } from '@/components/movement';
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { getCatalogExercise } from '@/core/catalog/exerciseCatalog';
import type { MuscleGroup } from '@/core/types/catalog';
import { AnatomicalMuscleMap } from './AnatomicalMuscleMap';

interface Exercise3DViewerProps {
  exercicioId: string;
  nome: string;
  grupoPrimario: MuscleGroup;
  gruposSinergistas: MuscleGroup[];
  possuiModelo3d?: boolean;
  glbAssetPath?: string | null;
  cues?: string;
  compact?: boolean;
}

const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  peito: 'Peitoral',
  costas: 'Costas',
  quadriceps: 'Quadríceps',
  posterior_coxa: 'Posterior / Glúteos',
  deltoides: 'Deltoides',
  triceps: 'Tríceps',
  biceps: 'Bíceps',
  panturrilhas: 'Panturrilhas',
  core: 'Core',
};

function hasWebGL(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * STRICTLY OBJECTIVE & TECHNICAL 3D Exercise Biomechanics Viewer.
 * Neutral light slate studio (#F1F5F9), 360° touch orbit, Play/Pause, 0,5×/1x speed,
 * Reset Camera, primary/synergist muscle indicators, IntersectionObserver rAF pausing,
 * and automatic fallback to `AnatomicalMuscleMap` when `possui_modelo_3d === false` or WebGL fails.
 */
export const Exercise3DViewer: React.FC<Exercise3DViewerProps> = ({
  exercicioId,
  nome,
  grupoPrimario,
  gruposSinergistas,
  possuiModelo3d,
  glbAssetPath,
  cues,
  compact = false,
}) => {
  const catalogEntry = getCatalogExercise(exercicioId);
  const resolvedHas3D = possuiModelo3d ?? catalogEntry?.possui_modelo_3d ?? false;
  const resolvedGlbPath = glbAssetPath ?? catalogEntry?.glb_asset_path ?? null;
  const resolvedCues = cues ?? catalogEntry?.cues_padrao;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const defaultCameraPosRef = useRef<THREE.Vector3>(new THREE.Vector3(2.4, 1.8, 3.2));
  const defaultTargetRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0.9, 0));

  const off = useMotionOff();
  const [isPlaying, setIsPlaying] = useState(!off);
  useEffect(() => { if (off) setIsPlaying(false); }, [off]);
  const [speed, setSpeed] = useState<0.5 | 1>(1);
  const [loading, setLoading] = useState(true);
  const [fallbackToMap, setFallbackToMap] = useState<boolean>(
    () => !resolvedHas3D || !resolvedGlbPath || !hasWebGL()
  );

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  useEffect(() => {
    setFallbackToMap(!resolvedHas3D || !resolvedGlbPath || !hasWebGL());
  }, [resolvedHas3D, resolvedGlbPath, exercicioId]);

  useEffect(() => {
    if (mixerRef.current) {
      mixerRef.current.timeScale = speed;
    }
  }, [speed]);

  useEffect(() => {
    if (fallbackToMap || !resolvedGlbPath || !containerRef.current) return;

    const container = containerRef.current;
    const width = Math.max(container.clientWidth || 320, 220);
    const height = compact ? 200 : 250;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    } catch {
      setFallbackToMap(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0xf1f5f9, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1f5f9);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.05, 100);
    camera.position.copy(defaultCameraPosRef.current);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.2;
    controls.maxDistance = 8.0;
    controls.target.copy(defaultTargetRef.current);
    controlsRef.current = controls;

    // Neutral technical studio lighting
    const ambient = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.05);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(4, 7, 5);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe2e8f0, 0.65);
    fillLight.position.set(-4, 4, -3);
    scene.add(fillLight);

    // Subtle technical measurement floor grid
    const grid = new THREE.GridHelper(6, 12, 0x94a3b8, 0xcbd5e1);
    grid.position.y = 0;
    scene.add(grid);

    let disposed = false;
    let isVisible = true;
    let animId = 0;
    let loadedModel: THREE.Object3D | null = null;
    const clock = new THREE.Clock();

    setLoading(true);
    const loader = new GLTFLoader();
    loader.load(
      resolvedGlbPath,
      (gltf) => {
        if (disposed) return;
        loadedModel = gltf.scene;

        // Auto-frame and ground the anatomical figure cleanly
        const box = new THREE.Box3().setFromObject(loadedModel);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const scale = 1.75 / maxDim;
        loadedModel.scale.setScalar(scale);

        // Recompute bounds after scaling and place feet on y=0
        const scaledBox = new THREE.Box3().setFromObject(loadedModel);
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);
        loadedModel.position.x -= scaledCenter.x;
        loadedModel.position.z -= scaledCenter.z;
        loadedModel.position.y -= scaledBox.min.y;

        scene.add(loadedModel);

        const finalHeight = scaledBox.max.y - scaledBox.min.y;
        const targetY = Math.max(0.55, finalHeight * 0.5);
        defaultTargetRef.current.set(0, targetY, 0);
        defaultCameraPosRef.current.set(2.1, targetY + 0.55, 2.85);
        camera.position.copy(defaultCameraPosRef.current);
        controls.target.copy(defaultTargetRef.current);
        controls.update();

        if (gltf.animations && gltf.animations.length > 0) {
          const mixer = new THREE.AnimationMixer(loadedModel);
          mixer.timeScale = speed;
          const action = mixer.clipAction(gltf.animations[0]);
          action.setLoop(THREE.LoopRepeat, Infinity);
          action.play();
          mixerRef.current = mixer;
        }

        setLoading(false);
      },
      undefined,
      () => {
        if (!disposed) {
          setLoading(false);
          setFallbackToMap(true);
        }
      }
    );

    const animate = () => {
      if (disposed || !isVisible) return;
      animId = window.requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.1);
      if (mixerRef.current && isPlayingRef.current) {
        mixerRef.current.update(delta);
      }
      controls.update();
      renderer.render(scene, camera);
    };

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const visibleNow = entries.some((e) => e.isIntersecting);
              if (visibleNow && !isVisible) {
                isVisible = true;
                clock.start();
                animate();
              } else if (!visibleNow && isVisible) {
                isVisible = false;
                window.cancelAnimationFrame(animId);
              }
            },
            { threshold: 0.05 }
          )
        : null;
    observer?.observe(container);

    const handleVisibility = () => {
      if (document.hidden) {
        isVisible = false;
        window.cancelAnimationFrame(animId);
      } else if (!disposed) {
        isVisible = true;
        clock.start();
        animate();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth || width, 200);
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener('resize', handleResize);

    animate();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(animId);
      observer?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', handleResize);
      mixerRef.current?.stopAllAction();
      mixerRef.current = null;
      controls.dispose();
      controlsRef.current = null;
      cameraRef.current = null;
      if (loadedModel) {
        loadedModel.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) {
              obj.material.forEach((m) => m.dispose());
            } else {
              obj.material.dispose();
            }
          }
        });
      }
      renderer.dispose();
    };
  }, [fallbackToMap, resolvedGlbPath, compact]);

  const handleResetCamera = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.copy(defaultCameraPosRef.current);
      controlsRef.current.target.copy(defaultTargetRef.current);
      controlsRef.current.update();
    }
  };

  if (fallbackToMap) {
    return (
      <AnatomicalMuscleMap
        nome={nome}
        grupoPrimario={grupoPrimario}
        gruposSinergistas={gruposSinergistas}
        cues={resolvedCues}
        compact={compact}
      />
    );
  }

  return (
    <div className="clinical-studio p-3" aria-label={`Visualizador 3D técnico de ${nome}`}>
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-300/80">
        <div className="min-w-0">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
            Arraste para girar o modelo
          </p>
          <p className="text-xs font-semibold text-slate-900 truncate">{nome}</p>
        </div>
        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-200 text-slate-700 shrink-0">
          Anatomia
        </span>
      </div>

      {/* Neutral Three.js Viewport */}
      <div className="relative rounded-lg overflow-hidden border border-slate-300 bg-[#F1F5F9]">
        <div
          ref={containerRef}
          className={`w-full touch-none ${compact ? 'h-[200px]' : 'h-[250px]'}`}
        />
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#F1F5F9]/85 text-xs font-mono text-slate-600">
            Carregando modelo anatômico...
          </div>
        )}
      </div>

      {/* Technical Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="clinical-btn"
            aria-pressed={!isPlaying}
            onClick={() => setIsPlaying((prev) => !prev)}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pausar' : 'Reproduzir'}
          </button>

          <button
            type="button"
            className="clinical-btn font-mono-num"
            aria-pressed={speed === 0.5}
            onClick={() => setSpeed(0.5)}
          >
            0,5×
          </button>

          <button
            type="button"
            className="clinical-btn font-mono-num"
            aria-pressed={speed === 1}
            onClick={() => setSpeed(1)}
          >
            1x
          </button>
        </div>

        <button
          type="button"
          className="clinical-btn"
          onClick={handleResetCamera}
          aria-label="Restaurar ângulo da câmera"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Restaurar câmera
        </button>
      </div>

      {/* Primary vs Synergist Muscle Indicators */}
      <div className="flex flex-wrap gap-1.5 mt-2.5">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 border border-red-200 text-[11px] font-semibold text-red-700">
          <span className="w-2 h-2 rounded-full bg-[#DC2626]" />
          Primário: {MUSCLE_LABELS[grupoPrimario]}
        </span>
        {gruposSinergistas.map((g) => (
          <span
            key={g}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-800"
          >
            <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
            Sinergista: {MUSCLE_LABELS[g]}
          </span>
        ))}
      </div>

      {resolvedCues && (
        <p className="mt-2 pt-2 border-t border-slate-200 text-xs text-slate-700 leading-relaxed">
          <span className="font-semibold text-slate-900">Biomecânica: </span>
          {resolvedCues}
        </p>
      )}
    </div>
  );
};
