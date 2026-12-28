import { useMotionOff } from '@/components/movement';
import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { PhysiologicalThemeMode } from '@/core/engine/gamificationEngine';
import type { AvatarInsight } from '@/core/types/logs';
import { getArmorTierForLevel } from './BayGymAvatars';

interface Baymax3DCompanionProps {
  level: number;
  mood: AvatarInsight['mood'];
  themeMode?: PhysiologicalThemeMode;
  compact?: boolean;
  onFistBump?: () => void;
}

function canCreateWebGLContext(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

function getAccentHex(mood: AvatarInsight['mood'], themeMode?: PhysiologicalThemeMode): number {
  const effective = mood !== 'neutro' ? mood : themeMode ?? 'turbo';
  switch (effective) {
    case 'pr':
      return 0xff6b00;
    case 'calibracao':
      return 0x3b82f6;
    case 'deload':
      return 0x0ea5e9;
    case 'atencao':
      return 0xf59e0b;
    case 'turbo':
    default:
      return 0x10b981;
  }
}

/**
 * Interactive procedural Three.js 3D Baymax-style glossy companion with:
 * - 360° touch/drag orbit
 * - Breathing idle + blinking ●───● eyes
 * - Tap for "Ba-la-la-la" fist-bump animation
 * - Dynamic unlocked Operação Big Hero Armor Tiers (1..4)
 * - Automatic animated SVG fallback when WebGL is unavailable (e.g., jsdom)
 */
export const Baymax3DCompanion: React.FC<Baymax3DCompanionProps> = ({
  level,
  mood,
  themeMode = 'turbo',
  compact = false,
  onFistBump,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const reduced = useMotionOff();
  const bumpRef = useRef<number>(0);
  const [webglReady, setWebglReady] = useState<boolean>(() => canCreateWebGLContext());
  const [bumpCaption, setBumpCaption] = useState<string | null>(null);
  const tierInfo = getArmorTierForLevel(level);

  const handleTap = () => {
    bumpRef.current = reduced ? 0 : 1.0;
    setBumpCaption('Ba-la-la-la!');
    onFistBump?.();
    window.setTimeout(() => {
      setBumpCaption(null);
    }, 1500);
  };

  useEffect(() => {
    if (!webglReady || !containerRef.current) return;

    const container = containerRef.current;
    const width = Math.max(container.clientWidth || (compact ? 136 : 220), 120);
    const height = compact ? 136 : 210;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setWebglReady(false);
      return;
    }

    renderer.setPixelRatio(Math.min((window.devicePixelRatio || 1) * 2, 3));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
    camera.position.set(0, 0.55, 4.35);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minPolarAngle = Math.PI * 0.28;
    controls.maxPolarAngle = Math.PI * 0.65;
    controls.target.set(0, 0.48, 0);

    // Friendly glossy studio lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xdbeafe, 1.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.25);
    keyLight.position.set(2.5, 4.5, 3.8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(getAccentHex(mood, themeMode), 0.9);
    rimLight.position.set(-3, 2, -2.5);
    scene.add(rimLight);

    // Materials
    const marshmallowMat = new THREE.MeshPhysicalMaterial({
      color: 0xfffaf2,
      roughness: 0.38,
      metalness: 0.0,
      clearcoat: 0.3,
      clearcoatRoughness: 0.18,
    });

    const armorRedMat = new THREE.MeshPhysicalMaterial({
      color: 0xe63946,
      roughness: 0.2,
      metalness: 0.28,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });

    const jointMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c59,
      roughness: 0.4,
      metalness: 0.35,
    });

    const inkMat = new THREE.MeshBasicMaterial({ color: 0x111318 });

    const chipColor = tierInfo.tier >= 4 ? 0x06b6d4 : getAccentHex(mood, themeMode);
    const glowMat = new THREE.MeshStandardMaterial({
      color: chipColor,
      emissive: chipColor,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });

    const bodyMat = tierInfo.tier >= 3 ? armorRedMat : marshmallowMat;

    const root = new THREE.Group();
    scene.add(root);

    // Torso (plump marshmallow silhouette)
    const torsoGeo = new THREE.SphereGeometry(0.92, 32, 24);
    const torso = new THREE.Mesh(torsoGeo, bodyMat);
    torso.scale.set(1.02, 1.12, 0.9);
    torso.position.y = -0.1;
    root.add(torso);

    // Tier 2+: Armor Red Chest Plate
    if (tierInfo.tier >= 2) {
      const chestPlateGeo = new THREE.SphereGeometry(0.76, 28, 20, -Math.PI * 0.45, Math.PI * 0.9, Math.PI * 0.18, Math.PI * 0.55);
      const chestPlate = new THREE.Mesh(chestPlateGeo, armorRedMat);
      chestPlate.position.set(0, 0.08, 0.16);
      chestPlate.scale.set(1.06, 1.0, 0.96);
      root.add(chestPlate);
    }

    // Chest Care Chip / Core Reactor
    const chipRing = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.012, 12, 24), tierInfo.tier >= 2 ? inkMat : marshmallowMat);
    chipRing.position.set(0.32, 0.28, 0.77);
    chipRing.rotation.y = 0.35;
    root.add(chipRing);

    const chipCore = new THREE.Mesh(new THREE.CircleGeometry(0.09, 20), tierInfo.tier >= 2 ? glowMat : marshmallowMat);
    chipCore.position.set(0.32, 0.28, 0.78);
    chipCore.rotation.y = 0.35;
    root.add(chipCore);

    // Head
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.12, 0.19);
    headGroup.rotation.z = -0.06;
    root.add(headGroup);

    const headGeo = new THREE.SphereGeometry(0.46, 28, 22);
    const head = new THREE.Mesh(headGeo, tierInfo.tier >= 3 ? armorRedMat : marshmallowMat);
    head.scale.set(1.32, 0.88, 0.98);
    headGroup.add(head);

    // Visor strip for Armor 2.0+
    if (tierInfo.tier >= 3) {
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.12), marshmallowMat);
      visor.position.set(0, 0.02, 0.38);
      headGroup.add(visor);
    }

    // Iconic ●───● Eyes
    const eyesGroup = new THREE.Group();
    eyesGroup.position.set(0, -0.025, 0.45);
    headGroup.add(eyesGroup);

    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 16), inkMat);
    leftEye.position.x = -0.17;
    const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 16), inkMat);
    rightEye.position.x = 0.17;
    const eyeBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.34, 8), inkMat);
    eyeBridge.rotation.z = Math.PI / 2;
    eyesGroup.add(leftEye, rightEye, eyeBridge);

    // Arms
    const leftArmGroup = new THREE.Group();
    leftArmGroup.position.set(-0.92, 0.28, 0);
    root.add(leftArmGroup);

    const rightArmGroup = new THREE.Group();
    rightArmGroup.position.set(0.92, 0.28, 0);
    root.add(rightArmGroup);

    const armGeo = new THREE.CapsuleGeometry(0.24, 0.62, 10, 16);
    const leftArm = new THREE.Mesh(armGeo, bodyMat);
    leftArm.position.set(-0.12, -0.34, 0);
    leftArm.rotation.z = -0.18;
    leftArmGroup.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, bodyMat);
    rightArm.position.set(0.12, -0.34, 0);
    rightArm.rotation.z = 0.18;
    rightArmGroup.add(rightArm);

    // An open hand makes the greeting readable even in the idle pose.
    leftArmGroup.rotation.z = -2.35;
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), bodyMat);
    palm.position.set(-0.12, -0.76, 0.03);
    palm.scale.set(1, 0.85, 0.55);
    leftArmGroup.add(palm);
    for (let i = 0; i < 4; i++) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.12, 6, 10), bodyMat);
      finger.position.set(-0.27 + i * 0.095, -0.94 - (i === 1 || i === 2 ? 0.035 : 0), 0.03);
      leftArmGroup.add(finger);
    }

    // Tier 2+: Shoulder Pauldrons
    if (tierInfo.tier >= 2) {
      const pauldronGeo = new THREE.SphereGeometry(0.32, 18, 14);
      const lp = new THREE.Mesh(pauldronGeo, armorRedMat);
      lp.position.set(-0.04, 0.05, 0);
      lp.scale.set(1.05, 0.8, 1.0);
      leftArmGroup.add(lp);

      const rp = new THREE.Mesh(pauldronGeo, armorRedMat);
      rp.position.set(0.04, 0.05, 0);
      rp.scale.set(1.05, 0.8, 1.0);
      rightArmGroup.add(rp);
    }

    // Tier 3+: Wing Pack
    if (tierInfo.tier >= 3) {
      const wingGeo = new THREE.BoxGeometry(0.95, 0.32, 0.08);
      const leftWing = new THREE.Mesh(wingGeo, armorRedMat);
      leftWing.position.set(-0.88, 0.34, -0.78);
      leftWing.rotation.z = 0.32;
      leftWing.rotation.y = 0.25;
      root.add(leftWing);

      const rightWing = new THREE.Mesh(wingGeo, armorRedMat);
      rightWing.position.set(0.88, 0.34, -0.78);
      rightWing.rotation.z = -0.32;
      rightWing.rotation.y = -0.25;
      root.add(rightWing);

      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.3), jointMat);
      pack.position.set(0, 0.22, -0.74);
      root.add(pack);
    }

    // Tier 4: Overdrive San Fransokyo glowing cyan thrusters + halo ring
    let haloRing: THREE.Mesh | null = null;
    if (tierInfo.tier >= 4) {
      const thrusterGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.26, 16);
      const tLeft = new THREE.Mesh(thrusterGeo, glowMat);
      tLeft.position.set(-0.22, -0.18, -0.82);
      const tRight = new THREE.Mesh(thrusterGeo, glowMat);
      tRight.position.set(0.22, -0.18, -0.82);
      root.add(tLeft, tRight);

      haloRing = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.028, 12, 48), glowMat);
      haloRing.rotation.x = Math.PI / 2.2;
      haloRing.position.y = -0.95;
      root.add(haloRing);
    }

    // Stubby cute feet
    const footGeo = new THREE.CapsuleGeometry(0.24, 0.24, 8, 14);
    const leftFoot = new THREE.Mesh(footGeo, tierInfo.tier >= 3 ? jointMat : marshmallowMat);
    leftFoot.position.set(-0.36, -1.06, 0.05);
    const rightFoot = new THREE.Mesh(footGeo, tierInfo.tier >= 3 ? jointMat : marshmallowMat);
    rightFoot.position.set(0.36, -1.06, 0.05);
    root.add(leftFoot, rightFoot);

    // Subtle ground shadow disc
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.05, 32),
      new THREE.MeshBasicMaterial({ color: 0x111318, transparent: true, opacity: 0.1 })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = -1.32;
    scene.add(shadowDisc);

    // Animation loop paused when hidden / offscreen
    let animId = 0;
    let isVisible = true;
    let disposed = false;
    const clock = new THREE.Clock();


    const animate = () => {
      if (disposed || !isVisible) return;
      animId = window.requestAnimationFrame(animate);
      const elapsed = reduced ? 0 : clock.getElapsedTime();

      // Gentle marshmallow breathing & float
      const breathe = Math.sin(elapsed * 2.1);
      root.position.y = breathe * 0.05;
      torso.scale.set(1.02 + breathe * 0.025, 1.12 - breathe * 0.015, 0.9 + breathe * 0.025);
      headGroup.rotation.z = -0.06 + Math.sin(elapsed * 1.1) * 0.03;

      // Natural blinking every ~3.6 seconds
      const blinkCycle = elapsed % 3.6;
      const eyeScaleY = blinkCycle > 3.45 ? 0.12 : 1;
      eyesGroup.scale.y = THREE.MathUtils.lerp(eyesGroup.scale.y, eyeScaleY, 0.35);

      // Fist-bump ("Ba-la-la-la") animation on tap
      if (bumpRef.current > 0.01) {
        bumpRef.current = Math.max(0, bumpRef.current - 0.022);
        const wave = Math.sin(bumpRef.current * Math.PI);
        leftArmGroup.rotation.x = -wave * 0.55;
        leftArmGroup.rotation.z = -2.35 - wave * 0.25;
        headGroup.rotation.x = -wave * 0.14;
      } else {
        leftArmGroup.rotation.x = THREE.MathUtils.lerp(leftArmGroup.rotation.x, 0, 0.15);
        leftArmGroup.rotation.z = THREE.MathUtils.lerp(leftArmGroup.rotation.z, -2.35 + Math.sin(elapsed * 1.8) * 0.08, 0.15);
        rightArmGroup.rotation.z = Math.sin(elapsed * 1.8) * 0.06;
        headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, 0, 0.15);
      }

      if (haloRing) {
        haloRing.rotation.z = elapsed * 0.6;
      }

      controls.update();
      renderer.render(scene, camera);
    };

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const nowVisible = entries.some((e) => e.isIntersecting);
              if (nowVisible && !isVisible) {
                isVisible = true;
                clock.start();
                animate();
              } else if (!nowVisible && isVisible) {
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
      const w = Math.max(container.clientWidth || width, 120);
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
      controls.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
    };
  }, [webglReady, level, mood, themeMode, compact, tierInfo.tier, reduced]);

  return (
    <div className="relative flex flex-col items-center select-none">
      {webglReady ? (
        <div
          ref={containerRef}
          onClick={handleTap}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleTap();
            }
          }}
          aria-label={`Companheiro Baymax 3D — ${tierInfo.name}. Toque para fazer Ba-la-la-la ou arraste para girar 360 graus.`}
          className={`w-full cursor-grab active:cursor-grabbing touch-none flex items-center justify-center ${
            compact ? 'h-[136px]' : 'h-[210px]'
          }`}
        />
      ) : (
        /* Animated Cartoon SVG Companion Fallback (jsdom / no-WebGL) */
        <motion.button
          type="button"
          onClick={handleTap}
          whileTap={{ scale: 0.94 }}
          animate={reduced ? { y: 0 } : { y: [0, -4, 0] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
          aria-label={`Companheiro Baymax — ${tierInfo.name}. Toque para fazer Ba-la-la-la.`}
          className={`flex items-center justify-center bg-transparent border-0 cursor-pointer ${
            compact ? 'h-[136px] w-[136px]' : 'h-[190px] w-[190px]'
          }`}
        >
          <svg viewBox="0 0 180 180" className="w-full h-full drop-shadow-sm">
            {/* Tier 3+ Wings */}
            {tierInfo.tier >= 3 && (
              <g>
                <path d="M40 84 L12 66 L18 98 L45 104 Z" fill="#E63946" stroke="#111318" strokeWidth="3.5" strokeLinejoin="round" />
                <path d="M140 84 L168 66 L162 98 L135 104 Z" fill="#E63946" stroke="#111318" strokeWidth="3.5" strokeLinejoin="round" />
              </g>
            )}
            {/* Tier 4 Overdrive Halo */}
            {tierInfo.tier >= 4 && (
              <ellipse cx="90" cy="158" rx="58" ry="10" fill="none" stroke="#06B6D4" strokeWidth="4" strokeDasharray="8 4" />
            )}
            {/* Body */}
            <ellipse
              cx="90"
              cy="108"
              rx="48"
              ry="50"
              fill={tierInfo.tier >= 3 ? '#E63946' : '#FFFFFF'}
              stroke="#111318"
              strokeWidth="4"
            />
            {/* Tier 2 Red Chest Armor */}
            {tierInfo.tier === 2 && (
              <path
                d="M52 84 Q90 100 128 84 L122 118 Q90 130 58 118 Z"
                fill="#E63946"
                stroke="#111318"
                strokeWidth="3.5"
              />
            )}
            {/* Care Chip */}
            <circle
              cx="112"
              cy="94"
              r="8"
              fill={tierInfo.tier >= 4 ? '#06B6D4' : '#10B981'}
              stroke="#111318"
              strokeWidth="2.5"
            />
            {/* Arms */}
            <ellipse cx="38" cy="108" rx="13" ry="28" fill={tierInfo.tier >= 3 ? '#E63946' : '#FFFFFF'} stroke="#111318" strokeWidth="3.5" transform="rotate(14 38 108)" />
            <ellipse cx="142" cy="108" rx="13" ry="28" fill={tierInfo.tier >= 3 ? '#E63946' : '#FFFFFF'} stroke="#111318" strokeWidth="3.5" transform="rotate(-14 142 108)" />
            {/* Head */}
            <ellipse
              cx="90"
              cy="48"
              rx="29"
              ry="21"
              fill={tierInfo.tier >= 3 ? '#E63946' : '#FFFFFF'}
              stroke="#111318"
              strokeWidth="4"
            />
            {tierInfo.tier >= 3 && (
              <rect x="68" y="40" width="44" height="14" rx="7" fill="#FFFFFF" stroke="#111318" strokeWidth="2.5" />
            )}
            {/* Eyes ●───● */}
            <line x1="77" y1="47" x2="103" y2="47" stroke="#111318" strokeWidth="3" strokeLinecap="round" />
            <circle cx="77" cy="47" r="4.5" fill="#111318" />
            <circle cx="103" cy="47" r="4.5" fill="#111318" />
          </svg>
        </motion.button>
      )}

      {bumpCaption && (
        <motion.div
          initial={{ opacity: 0, y: 6, scale: 0.85 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0 }}
          className="absolute top-1 right-2 bg-[#111318] text-white text-xs font-bold px-2.5 py-1 rounded-full shadow-md pointer-events-none"
        >
          {bumpCaption}
        </motion.div>
      )}

      {!compact && (
        <span className="text-[11px] font-semibold text-[#525866] mt-0.5">
          Arraste para girar ou toque para cumprimentar.
        </span>
      )}
    </div>
  );
};
