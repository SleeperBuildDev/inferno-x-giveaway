import * as THREE from 'three';
import gsap from 'gsap';
import type {
  BattlePhase,
  BattleRound,
  CountdownStage,
  GiveawayEntry,
  SolarSystemCanvasProps,
} from '../types/giveaway';
import { InfernoCore3D } from './InfernoCore3D';
import { OrbitPlanets3D } from './OrbitPlanets3D';
import { SpriteAssets3D } from './SpriteLabels3D';
import { StarfieldEmbers3D } from './StarfieldEmbers3D';
import { SupernovaFX3D } from './SupernovaFX3D';
import { STAGE_PARAMS, damp } from './types';

export interface SolarSystemSceneCallbacks {
  onSelectEntry?: (entry: GiveawayEntry) => void;
  onFocusHandled?: () => void;
  onContextLost?: (lost: boolean) => void;
  onBattleRoundChange?: (round: BattleRound | null, phase: BattlePhase) => void;
  onBattleImpact?: (isFinal: boolean) => void;
  onBattleComplete?: () => void;
}

interface ActivePointer {
  id: number;
  x: number;
  y: number;
}

/**
 * Master Three.js + GSAP 3D WebGL Controller for the INFERNO X Solar System
 * and Midnight 1v1 Ball Clash Gauntlet Arena.
 * Engineered mobile-first for 390x844 Telegram WebView at 60fps
 * and scales seamlessly to 1440x900 desktop viewports.
 */
export class SolarSystemScene {
  private readonly container: HTMLElement;
  private readonly callbacks: SolarSystemSceneCallbacks;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  private readonly assets: SpriteAssets3D;
  private readonly starfield: StarfieldEmbers3D;
  private readonly core: InfernoCore3D;
  private readonly planets: OrbitPlanets3D;
  private readonly fx: SupernovaFX3D;

  private readonly resizeObserver: ResizeObserver;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private isPaused = false;
  private isContextLost = false;
  private isDisposed = false;

  // Responsive viewport state
  private width = 390;
  private height = 844;
  private isPortrait = true;
  private baseDistance = 26.5;

  // Spherical interactive orbit camera state (damped inertia + GSAP choreography)
  private readonly camState = {
    theta: 0.14,
    phi: 1.38,
    zoomMultiplier: 1.0,
    stageZoom: 1.0,
    lookAtX: 0,
    lookAtY: 0,
    lookAtZ: 0,
  };
  private thetaVel = 0;
  private phiVel = 0;
  private userIdleSeconds = 10;

  // Micro camera-shake state (final10 beats, 1v1 clash impacts, supernova)
  private shakeMagnitude = 0;
  private shakeSeed = 0;

  // Multi-touch / mouse pointer state
  private readonly pointers = new Map<number, ActivePointer>();
  private dragStartX = 0;
  private dragStartY = 0;
  private dragStartTime = 0;
  private totalDragDist = 0;
  private pinchStartDist = 0;
  private pinchStartZoom = 1.0;
  private lastPointerType = 'mouse';

  // Active GSAP tweens & live planet tracking
  private focusTween: gsap.core.Tween | null = null;
  private focusResetTimer: number | null = null;
  private activeTrackingUsername: string | null = null;
  private stageTween: gsap.core.Tween | null = null;

  // Synchronized giveaway props state
  private stage: CountdownStage = 'calm';
  private lastFinal10Second: number | null = null;
  private lastNewestUsername: string | null = null;
  private hasInitialSync = false;
  private lastFocusUsername: string | null = null;
  private lastWinnerUsername: string | null = null;
  private reducedMotion = false;

  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpTarget = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    callbacks: SolarSystemSceneCallbacks,
    initialProps: SolarSystemCanvasProps
  ) {
    this.container = container;
    this.callbacks = callbacks;

    const rect = container.getBoundingClientRect();
    this.width = Math.max(1, Math.round(rect.width || window.innerWidth));
    this.height = Math.max(1, Math.round(rect.height || window.innerHeight));
    this.isPortrait = this.height > this.width * 1.08;
    const isCompactMobile = Math.min(this.width, this.height) < 520;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.setClearColor(0x050507, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    canvas.style.cursor = 'grab';
    canvas.setAttribute('aria-label', 'Interactive 3D INFERNO X Solar System');
    container.appendChild(canvas);

    this.scene = new THREE.Scene();

    const fov = this.isPortrait ? 46 : 44;
    this.camera = new THREE.PerspectiveCamera(
      fov,
      this.width / this.height,
      0.2,
      200
    );

    // Initialize modular 3D subsystems
    this.assets = new SpriteAssets3D();
    this.starfield = new StarfieldEmbers3D(isCompactMobile, dpr);
    this.core = new InfernoCore3D(
      this.renderer.capabilities.getMaxAnisotropy()
    );
    this.fx = new SupernovaFX3D(this.assets, isCompactMobile, dpr);
    this.planets = new OrbitPlanets3D(this.assets, isCompactMobile, {
      onRoundChange: (round, phase) => {
        this.callbacks.onBattleRoundChange?.(round, phase);
      },
      onImpact: (impactPos, loserColorHex, isFinal) => {
        this.fx.triggerBallShatter(
          impactPos,
          loserColorHex,
          this.camera.quaternion,
          isFinal
        );
        this.core.triggerFlash(isFinal ? 1.55 : 0.9);
        if (!this.reducedMotion) {
          this.shakeMagnitude = Math.max(
            this.shakeMagnitude,
            isFinal ? 0.46 : 0.22
          );
        }
        this.callbacks.onBattleImpact?.(isFinal);
      },
      onEnterFinal: () => {
        // Dramatic tighter camera push-in for the GRAND FINAL 1v1 CLASH!
        this.stageTween?.kill();
        this.stageTween = gsap.to(this.camState, {
          stageZoom: 0.82,
          phi: 1.46,
          duration: 1.05,
          ease: 'power2.out',
        });
      },
      onBattleComplete: () => {
        this.core.triggerFlash(1.6);
        this.fx.triggerSupernova();
        if (!this.reducedMotion) {
          this.shakeMagnitude = Math.max(this.shakeMagnitude, 0.4);
        }
        this.callbacks.onBattleComplete?.();
      },
    });

    this.scene.add(this.starfield.group);
    this.scene.add(this.core.group);
    this.scene.add(this.planets.group);
    this.scene.add(this.fx.group);

    this.updateCameraProjection();

    // Sync initial props (suppress meteor burst for already-existing entries on mount)
    this.lastNewestUsername = initialProps.newestUsername;
    this.syncProps(initialProps);
    this.hasInitialSync = true;

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.isPaused = document.hidden;
    this.lastTimestamp = performance.now();
    this.startLoop();
  }

  /**
   * Synchronize React props cleanly into the live 3D engine without recreating WebGL.
   */
  public syncProps(props: SolarSystemCanvasProps): void {
    if (this.isDisposed) return;

    const prevStage = this.stage;
    const prevWinner = this.lastWinnerUsername;

    this.stage = props.stage;
    this.reducedMotion = Boolean(props.reducedMotion);

    // 1. Sync entries first so all fighters exist, then sync battle state machine!
    this.planets.syncEntries(
      props.entries,
      props.localUsername,
      props.winnerUsername,
      props.newestUsername
    );
    this.planets.syncBattleState(
      props.stage,
      props.rouletteActive,
      props.battleLineup,
      props.battleRounds
    );

    // 2. Stage transition camera choreography & VFX triggers
    if (prevStage !== props.stage) {
      this.handleStageChange(prevStage, props.stage);
    }

    // 3. Final 10 seconds integer drop detection (10..1 shockwave + micro-shake)
    if (props.stage === 'final10') {
      const intSec = Math.ceil(Math.max(0, props.secondsRemaining));
      if (intSec >= 1 && intSec <= 10) {
        if (
          this.lastFinal10Second === null ||
          intSec < this.lastFinal10Second
        ) {
          this.triggerFinal10Beat(intSec);
        }
        this.lastFinal10Second = intSec;
      }
    } else {
      this.lastFinal10Second = null;
    }

    // 4. Shooting-star meteor join animation whenever newestUsername changes after mount
    const normalizedNewest = props.newestUsername?.toLowerCase() ?? null;
    if (
      this.hasInitialSync &&
      normalizedNewest &&
      normalizedNewest !== this.lastNewestUsername
    ) {
      this.planets.prepareForBirth(normalizedNewest);
      this.fx.launchJoinMeteor(normalizedNewest, (uname) => {
        this.core.triggerFlash(0.95);
        this.planets.triggerBirthBloom(uname);
        if (!this.reducedMotion) {
          this.shakeMagnitude = Math.max(this.shakeMagnitude, 0.09);
        }
      });
    }
    this.lastNewestUsername = normalizedNewest;

    // 5. Winner change during crowned (Admin Disqualify -> Next Fair Draw fallback)
    const normalizedWinner = props.winnerUsername?.toLowerCase() ?? null;
    if (
      props.stage === 'crowned' &&
      normalizedWinner &&
      normalizedWinner !== prevWinner &&
      prevStage === 'crowned'
    ) {
      this.triggerCoronationCeremony();
    }
    this.lastWinnerUsername = normalizedWinner;

    // 6. Focus username camera glide + 3.5s golden targeting reticle
    const normalizedFocus = props.focusUsername?.toLowerCase() ?? null;
    if (normalizedFocus && normalizedFocus !== this.lastFocusUsername) {
      this.focusOnUsername(normalizedFocus);
    } else if (!normalizedFocus) {
      this.lastFocusUsername = null;
    }
  }

  private handleStageChange(
    prevStage: CountdownStage,
    nextStage: CountdownStage
  ): void {
    const targetParams = STAGE_PARAMS[nextStage];

    this.stageTween?.kill();
    this.stageTween = gsap.to(this.camState, {
      stageZoom: targetParams.zoomFactor,
      duration: nextStage === 'final10' ? 0.9 : 1.4,
      ease: 'power2.out',
    });

    if (nextStage === 'roulette') {
      // Entering Midnight 1v1 Ball Clash Gauntlet Arena!
      this.fx.resetSupernova();
      this.core.triggerFlash(1.1);
      this.fx.emitShockwave({
        maxScale: 11.5,
        duration: 0.95,
        strength: 1.1,
        color: 0xffe11a,
      });
      this.activeTrackingUsername = null;
      this.focusTween?.kill();
      gsap.to(this.camState, {
        phi: 1.44,
        zoomMultiplier: 1.0,
        lookAtX: 0,
        lookAtY: 0,
        lookAtZ: 0,
        duration: 1.1,
        ease: 'power2.inOut',
      });
    } else if (nextStage === 'crowned') {
      this.triggerCoronationCeremony(prevStage === 'roulette');
    } else if (prevStage === 'crowned' || prevStage === 'roulette') {
      this.fx.resetSupernova();
      gsap.to(this.camState, {
        phi: 1.38,
        lookAtX: 0,
        lookAtY: 0,
        lookAtZ: 0,
        duration: 1.1,
        ease: 'power2.out',
      });
    }
  }

  private triggerFinal10Beat(second: number): void {
    const urgency = (11 - second) / 10;
    this.core.triggerFlash(0.75 + urgency * 0.7);
    this.fx.emitShockwave({
      maxScale: 9.0 + urgency * 5.2,
      duration: 0.85,
      strength: 0.85 + urgency * 0.55,
      color: second <= 3 ? 0xfff3a8 : 0xffe11a,
    });
    if (!this.reducedMotion) {
      this.shakeMagnitude = Math.max(
        this.shakeMagnitude,
        0.11 + urgency * 0.24
      );
    }
  }

  private triggerCoronationCeremony(fromBattleComplete = false): void {
    // If battle just triggered supernova moments ago via onBattleComplete, avoid double-resetting mid-explosion
    if (!fromBattleComplete) {
      this.core.triggerFlash(1.55);
      this.fx.triggerSupernova();
      if (!this.reducedMotion) {
        this.shakeMagnitude = Math.max(this.shakeMagnitude, 0.36);
      }
    }

    gsap.to(this.camState, {
      phi: 1.44,
      zoomMultiplier: 1.0,
      lookAtX: 0,
      lookAtY: -0.35,
      lookAtZ: 0,
      duration: 1.35,
      ease: 'power3.out',
    });
  }

  private focusOnUsername(username: string): void {
    this.lastFocusUsername = username;

    if (!this.planets.getPlanetWorldPosition(username, this.tmpVec)) {
      this.callbacks.onFocusHandled?.();
      return;
    }

    this.planets.activateReticle(username, 3.5);
    this.activeTrackingUsername = username;

    const targetTheta = Math.atan2(this.tmpVec.x, this.tmpVec.z);
    const twoPi = Math.PI * 2;
    let deltaTheta = (targetTheta - this.camState.theta) % twoPi;
    if (deltaTheta > Math.PI) deltaTheta -= twoPi;
    if (deltaTheta < -Math.PI) deltaTheta += twoPi;

    const targetPhi = THREE.MathUtils.clamp(
      1.36 - this.tmpVec.y * 0.08,
      0.85,
      1.85
    );

    this.thetaVel = 0;
    this.phiVel = 0;
    this.userIdleSeconds = 0;

    this.focusTween?.kill();
    if (this.focusResetTimer !== null) {
      window.clearTimeout(this.focusResetTimer);
      this.focusResetTimer = null;
    }

    this.focusTween = gsap.to(this.camState, {
      theta: this.camState.theta + deltaTheta,
      phi: targetPhi,
      zoomMultiplier: 0.8,
      lookAtX: this.tmpVec.x * 0.52,
      lookAtY: this.tmpVec.y * 0.52,
      lookAtZ: this.tmpVec.z * 0.52,
      duration: this.reducedMotion ? 0.45 : 1.05,
      ease: 'power3.out',
      onComplete: () => {
        this.focusTween = null;
      },
    });

    this.focusResetTimer = window.setTimeout(() => {
      if (this.isDisposed) return;
      this.focusResetTimer = null;
      this.activeTrackingUsername = null;
      this.focusTween = gsap.to(this.camState, {
        zoomMultiplier: 1.0,
        lookAtX: 0,
        lookAtY: 0,
        lookAtZ: 0,
        duration: 1.1,
        ease: 'power2.inOut',
        onComplete: () => {
          this.focusTween = null;
        },
      });
      this.lastFocusUsername = null;
      this.callbacks.onFocusHandled?.();
    }, 3500);
  }

  private updateCameraProjection(): void {
    const aspect = this.width / Math.max(1, this.height);
    this.isPortrait = aspect < 0.92;
    const isCompactMobile = Math.min(this.width, this.height) < 520;

    const fov = this.isPortrait ? 46 : 44;
    this.camera.fov = fov;
    this.camera.aspect = aspect;

    const halfTanV = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
    const minVisibleH = this.isPortrait ? 13.8 : 13.4;
    const minVisibleW = this.isPortrait ? 10.6 : 16.0;

    const distForH = minVisibleH / (2 * halfTanV);
    const distForW = minVisibleW / (2 * halfTanV * Math.max(aspect, 0.36));
    this.baseDistance = Math.max(distForH, distForW);

    const yOffsetPx = this.isPortrait
      ? Math.round(this.height * 0.036)
      : Math.round(this.height * 0.018);

    this.camera.setViewOffset(
      this.width,
      this.height,
      0,
      yOffsetPx,
      this.width,
      this.height
    );
    this.camera.updateProjectionMatrix();
    this.core.setResponsiveScale(this.isPortrait);
    this.planets.setViewportMode(this.isPortrait, isCompactMobile);
  }

  private handleResize(): void {
    if (this.isDisposed) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight));
    if (w === this.width && h === this.height) return;

    this.width = w;
    this.height = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.starfield.setPixelRatio(dpr);
    this.fx.setPixelRatio(dpr);
    this.updateCameraProjection();
  }

  // --- Pointer, Touch Pinch-Zoom, Inertia Orbit, and Tap Raycasting ---

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.isDisposed) return;
    const canvas = this.renderer.domElement;
    canvas.setPointerCapture?.(e.pointerId);

    this.lastPointerType = e.pointerType || 'mouse';
    this.pointers.set(e.pointerId, {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
    });

    if (this.pointers.size === 1) {
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.dragStartTime = performance.now();
      this.totalDragDist = 0;
      canvas.style.cursor = 'grabbing';
    } else if (this.pointers.size === 2) {
      const pts = Array.from(this.pointers.values());
      this.pinchStartDist = Math.hypot(
        pts[0].x - pts[1].x,
        pts[0].y - pts[1].y
      );
      this.pinchStartZoom = this.camState.zoomMultiplier;
    }

    if (this.focusTween) {
      this.focusTween.kill();
      this.focusTween = null;
    }
    this.activeTrackingUsername = null;
    this.userIdleSeconds = 0;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.isDisposed) return;
    const canvas = this.renderer.domElement;

    const prev = this.pointers.get(e.pointerId);
    if (prev) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      prev.x = e.clientX;
      prev.y = e.clientY;
      this.userIdleSeconds = 0;

      if (this.pointers.size === 1) {
        this.totalDragDist += Math.hypot(dx, dy);
        const sens = this.isPortrait ? 0.0072 : 0.0056;
        this.camState.theta -= dx * sens;
        this.camState.phi = THREE.MathUtils.clamp(
          this.camState.phi - dy * sens,
          0.58,
          2.24
        );
        this.thetaVel = -dx * sens * 14;
        this.phiVel = -dy * sens * 14;
      } else if (this.pointers.size === 2) {
        const pts = Array.from(this.pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.pinchStartDist > 8) {
          const ratio = this.pinchStartDist / Math.max(8, dist);
          this.camState.zoomMultiplier = THREE.MathUtils.clamp(
            this.pinchStartZoom * ratio,
            0.64,
            1.48
          );
        }
      }
      return;
    }

    if (e.pointerType === 'mouse') {
      const rect = canvas.getBoundingClientRect();
      const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const hit = this.planets.pickPlanetAtNDC(
        ndcX,
        ndcY,
        this.camera,
        rect.width,
        rect.height,
        false
      );
      this.planets.setHoveredUsername(hit?.username ?? null);
      canvas.style.cursor = hit ? 'pointer' : 'grab';
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.isDisposed) return;
    const canvas = this.renderer.domElement;
    canvas.releasePointerCapture?.(e.pointerId);

    const wasSingle =
      this.pointers.size === 1 && this.pointers.has(e.pointerId);
    this.pointers.delete(e.pointerId);

    if (this.pointers.size === 0) {
      canvas.style.cursor = 'grab';
    }

    if (wasSingle) {
      const elapsed = performance.now() - this.dragStartTime;
      const moveDist = Math.hypot(
        e.clientX - this.dragStartX,
        e.clientY - this.dragStartY
      );
      if (this.totalDragDist < 12 && moveDist < 12 && elapsed < 360) {
        const rect = canvas.getBoundingClientRect();
        const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        const hit = this.planets.pickPlanetAtNDC(
          ndcX,
          ndcY,
          this.camera,
          rect.width,
          rect.height,
          this.lastPointerType !== 'mouse'
        );
        if (hit) {
          this.callbacks.onSelectEntry?.(hit);
        }
      }
    }
  };

  private readonly onPointerLeave = (): void => {
    this.planets.setHoveredUsername(null);
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (this.isDisposed) return;
    e.preventDefault();
    const delta = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120);
    this.camState.zoomMultiplier = THREE.MathUtils.clamp(
      this.camState.zoomMultiplier + delta * 0.0012,
      0.64,
      1.48
    );
    this.userIdleSeconds = 0;
  };

  private readonly onVisibilityChange = (): void => {
    this.isPaused = document.hidden;
    if (!this.isPaused && !this.isDisposed) {
      this.lastTimestamp = performance.now();
    }
  };

  private readonly onContextLost = (e: Event): void => {
    e.preventDefault();
    this.isContextLost = true;
    this.callbacks.onContextLost?.(true);
  };

  private readonly onContextRestored = (): void => {
    this.isContextLost = false;
    this.callbacks.onContextLost?.(false);
    this.lastTimestamp = performance.now();
  };

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    canvas.addEventListener(
      'webglcontextrestored',
      this.onContextRestored,
      false
    );
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private unbindEvents(): void {
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerUp);
    canvas.removeEventListener('pointerleave', this.onPointerLeave);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.isDisposed) return;
      this.rafId = window.requestAnimationFrame(tick);

      if (this.isPaused || this.isContextLost) return;

      const dt = Math.min(
        0.05,
        Math.max(0.001, (now - this.lastTimestamp) / 1000)
      );
      this.lastTimestamp = now;

      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    const stageParams = STAGE_PARAMS[this.stage];

    if (this.pointers.size === 0) {
      this.camState.theta += this.thetaVel * dt;
      this.camState.phi = THREE.MathUtils.clamp(
        this.camState.phi + this.phiVel * dt,
        0.58,
        2.24
      );
      this.thetaVel = damp(this.thetaVel, 0, 6.2, dt);
      this.phiVel = damp(this.phiVel, 0, 6.2, dt);

      this.userIdleSeconds += dt;
      if (
        this.activeTrackingUsername &&
        !this.focusTween &&
        this.planets.getPlanetWorldPosition(
          this.activeTrackingUsername,
          this.tmpVec
        )
      ) {
        this.camState.lookAtX = damp(
          this.camState.lookAtX,
          this.tmpVec.x * 0.5,
          4.5,
          dt
        );
        this.camState.lookAtY = damp(
          this.camState.lookAtY,
          this.tmpVec.y * 0.5,
          4.5,
          dt
        );
        this.camState.lookAtZ = damp(
          this.camState.lookAtZ,
          this.tmpVec.z * 0.5,
          4.5,
          dt
        );
        const desiredTheta = Math.atan2(this.tmpVec.x, this.tmpVec.z);
        const twoPi = Math.PI * 2;
        let diff = (desiredTheta - this.camState.theta) % twoPi;
        if (diff > Math.PI) diff -= twoPi;
        if (diff < -Math.PI) diff += twoPi;
        this.camState.theta += diff * (1 - Math.exp(-3.2 * dt));
      } else if (
        !this.reducedMotion &&
        this.userIdleSeconds > 2.2 &&
        this.stage !== 'roulette' &&
        this.stage !== 'crowned' &&
        !this.focusTween
      ) {
        this.camState.theta += dt * 0.055;
      }
    }

    const distance =
      this.baseDistance *
      this.camState.zoomMultiplier *
      this.camState.stageZoom;

    const sinPhi = Math.sin(this.camState.phi);
    const cosPhi = Math.cos(this.camState.phi);
    const sinTheta = Math.sin(this.camState.theta);
    const cosTheta = Math.cos(this.camState.theta);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeMagnitude > 0.002 && !this.reducedMotion) {
      this.shakeSeed += dt * 66;
      shakeX = Math.sin(this.shakeSeed * 1.7) * this.shakeMagnitude;
      shakeY = Math.cos(this.shakeSeed * 2.3) * this.shakeMagnitude * 0.85;
      this.shakeMagnitude = damp(this.shakeMagnitude, 0, 10.5, dt);
    } else {
      this.shakeMagnitude = 0;
    }

    this.camera.position.set(
      this.camState.lookAtX + distance * sinPhi * sinTheta + shakeX,
      this.camState.lookAtY + distance * cosPhi + shakeY,
      this.camState.lookAtZ + distance * sinPhi * cosTheta
    );
    this.tmpTarget.set(
      this.camState.lookAtX,
      this.camState.lookAtY,
      this.camState.lookAtZ
    );
    this.camera.lookAt(this.tmpTarget);

    // Update all 3D visual subsystems
    this.starfield.update(dt, stageParams, this.reducedMotion);
    this.core.update(dt, this.camera, stageParams, this.reducedMotion);
    this.planets.update(
      dt,
      this.camera,
      distance,
      stageParams,
      this.reducedMotion
    );
    this.fx.update(dt, this.reducedMotion);
  }

  public dispose(): void {
    this.isDisposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.focusResetTimer !== null) {
      window.clearTimeout(this.focusResetTimer);
      this.focusResetTimer = null;
    }
    this.focusTween?.kill();
    this.stageTween?.kill();

    this.resizeObserver.disconnect();
    this.unbindEvents();

    this.starfield.dispose();
    this.core.dispose();
    this.planets.dispose();
    this.fx.dispose();
    this.assets.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
