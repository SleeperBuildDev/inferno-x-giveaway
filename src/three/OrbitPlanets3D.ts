import * as THREE from 'three';
import type {
  BattlePhase,
  BattleRound,
  CountdownStage,
  GiveawayEntry,
} from '../types/giveaway';
import type {
  AvatarVariant,
  LabelVariant,
  SpriteAssets3D,
} from './SpriteLabels3D';
import {
  FIGHTER_PALETTES,
  ORBIT_TRACKS,
  ORBIT_TRACK_QUATS,
  PALETTE,
  computeOrbitPoint,
  damp,
  extractMonogram,
  hashString,
  normalizeSeed,
  type StageVisualParams,
} from './types';

const TRACK_VERTEX = /* glsl */ `
  attribute float aProgress;
  varying float vProgress;
  void main() {
    vProgress = aProgress;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TRACK_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uBaseOpacity;
  uniform float uBoost;
  uniform vec3 uColor;
  varying float vProgress;

  void main() {
    float p1 = fract(vProgress - uTime * 0.14);
    float p2 = fract(vProgress - uTime * 0.14 + 0.5);
    float pulse1 = exp(-pow(min(p1, 1.0 - p1) * 14.0, 2.0));
    float pulse2 = exp(-pow(min(p2, 1.0 - p2) * 18.0, 2.0)) * 0.65;

    float shimmer = 0.72 + 0.28 * sin(vProgress * 37.699 + uTime * 1.4);
    float alpha = (uBaseOpacity * shimmer + (pulse1 + pulse2) * 0.58) * uBoost;
    vec3 col = mix(uColor, vec3(1.0, 0.96, 0.78), clamp(pulse1 * 0.85, 0.0, 1.0));

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
  }
`;

const PLANET_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PLANET_FRAGMENT = /* glsl */ `
  uniform vec3 uCoreColor;
  uniform vec3 uRimColor;
  uniform float uGlowBoost;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 1.55);
    float hotCenter = pow(ndotv, 2.0);

    vec3 col = mix(uRimColor, uCoreColor, hotCenter);
    // Electric gold metallic rim on every 3D Fighter Profile Ball
    col += vec3(1.0, 0.88, 0.14) * fresnel * 0.82;
    col += vec3(1.0, 0.98, 0.90) * hotCenter * 0.28;
    col *= uGlowBoost;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const RETICLE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RETICLE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    if (uOpacity <= 0.005) discard;
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float angle = atan(p.y, p.x);

    float outerRing = exp(-pow((r - 0.78) * 22.0, 2.0));
    float segments = smoothstep(0.15, 0.35, sin((angle + uTime * 1.45) * 4.0));

    float innerRing = exp(-pow((r - 0.56) * 28.0, 2.0));
    float ticks = 0.4 + 0.6 * smoothstep(0.2, 0.6, sin((angle - uTime * 2.1) * 12.0));

    float crossX = exp(-pow(abs(p.y) * 28.0, 2.0)) * smoothstep(0.54, 0.66, abs(p.x)) * (1.0 - smoothstep(0.84, 0.94, abs(p.x)));
    float crossY = exp(-pow(abs(p.x) * 28.0, 2.0)) * smoothstep(0.54, 0.66, abs(p.y)) * (1.0 - smoothstep(0.84, 0.94, abs(p.y)));

    float pulse = 0.82 + 0.18 * sin(uTime * 7.0);
    float energy = (outerRing * segments * 1.15 + innerRing * ticks * 0.72 + (crossX + crossY) * 1.1) * pulse * uOpacity;
    if (energy < 0.005) discard;

    vec3 col = mix(vec3(1.0, 0.76, 0.04), vec3(1.0, 0.96, 0.65), clamp(energy, 0.0, 1.0));
    gl_FragColor = vec4(col * energy, clamp(energy, 0.0, 1.0));
  }
`;

export interface BattleEngineCallbacks {
  onRoundChange?: (round: BattleRound | null, phase: BattlePhase) => void;
  onImpact?: (
    impactWorldPos: THREE.Vector3,
    loserColorHex: number,
    isFinal: boolean
  ) => void;
  onEnterFinal?: () => void;
  onBattleComplete?: () => void;
}

const TRAIL_SEGMENTS = 9;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

interface PlanetNode {
  username: string;
  entry: GiveawayEntry;
  trackIndex: number;
  baseAngle: number;
  currentAngle: number;
  radiusJitter: number;
  verticalOffset: number;
  baseRadius: number;
  paletteIndex: number;

  group: THREE.Group;
  orbMesh: THREE.Mesh;
  avatarSprite: THREE.Sprite;
  avatarVariant: AvatarVariant;
  haloSprite: THREE.Sprite;
  labelSprite: THREE.Sprite;
  labelVariant: LabelVariant;
  labelAspect: number;

  trailLine: THREE.Line;
  trailGeo: THREE.BufferGeometry;
  trailMat: THREE.LineBasicMaterial;
  trailPositions: Float32Array;
  trailEnabled: boolean;

  worldPos: THREE.Vector3;
  battlePos: THREE.Vector3;
  battlePosInitialized: boolean;
  birthPending: boolean;
  birthProgress: number;
  hoverScale: number;
  celebrationRadius: number;
  celebrationAngle: number;
  lastDepthOrder: number;
}

interface AmbientMote {
  trackIndex: number;
  angle: number;
  speed: number;
  radiusJitter: number;
  verticalOffset: number;
  sprite: THREE.Sprite;
}

type InternalBattleStage =
  | 'inactive'
  | 'align'
  | 'duel'
  | 'launch'
  | 'aftermath'
  | 'done';

interface RoundTiming {
  duelDur: number;
  launchDur: number;
  aftermathDur: number;
}

/**
 * Manages the true 3D tilted elliptical solar system of glowing Profile Balls
 * AND the synchronized Midnight 1v1 Ball Clash Gauntlet Arena:
 * - Vibrant gold-rimmed 3D Fighter Profile Balls with crisp monogram emblems
 * - 4 inclined glowing gold Keplerian tracks (scales cleanly from 0 -> 300+ users)
 * - Midnight Battle Gauntlet: Align into Battle Gallery Arc -> 2-at-a-time 1v1 Clashes
 *   -> Lose ball shatters into 3D ember shards -> Survivor advances -> Grand Final Supernova!
 */
export class OrbitPlanets3D {
  public readonly group = new THREE.Group();

  private readonly assets: SpriteAssets3D;
  private readonly callbacks: BattleEngineCallbacks;
  private isCompactMobile: boolean;
  private isPortrait = true;

  private readonly trackLines: THREE.LineLoop[] = [];
  private readonly trackMats: THREE.ShaderMaterial[] = [];

  private readonly sharedSphereGeo: THREE.SphereGeometry;
  private readonly planetPaletteMats: THREE.ShaderMaterial[] = [];
  private readonly highlightPlanetMat: THREE.ShaderMaterial;

  private readonly planets = new Map<string, PlanetNode>();
  private orderedPlanets: PlanetNode[] = [];

  // Ambient 0-entries state
  private readonly ambientGroup = new THREE.Group();
  private readonly ambientMotes: AmbientMote[] = [];
  private readonly placeholderSprite: THREE.Sprite;
  private placeholderAspect = 3.2;

  // Special reusable FX attachments
  private readonly localMarkerGroup = new THREE.Group();
  private readonly localRingA: THREE.Mesh;
  private readonly localRingB: THREE.Mesh;
  private readonly localBeacon: THREE.Sprite;

  private readonly winnerMarkerGroup = new THREE.Group();
  private readonly winnerRingA: THREE.Mesh;
  private readonly winnerRingB: THREE.Mesh;
  private readonly winnerBeacon: THREE.Sprite;

  private readonly reticleMesh: THREE.Mesh;
  private readonly reticleMat: THREE.ShaderMaterial;
  private reticleTargetUsername: string | null = null;
  private reticleRemaining = 0;

  // Dynamic state props
  private localUsername: string | null = null;
  private winnerUsername: string | null = null;
  private newestUsername: string | null = null;
  private hoveredUsername: string | null = null;
  private stage: CountdownStage = 'calm';
  private rouletteActive = false;

  // Smooth stage choreography
  private simTime = 0;
  private orbitSpeedCurrent = 1.0;
  private trailLengthCurrent = 0.22;
  private battleBlend = 0;
  private crownedBlend = 0;

  // --- 1v1 Ball Clash Gauntlet State Machine ---
  private battleLineup: GiveawayEntry[] = [];
  private battleRounds: BattleRound[] = [];
  private battleSessionKey = '';
  private battleStage: InternalBattleStage = 'inactive';
  private battlePhaseElapsed = 0;
  private battleRoundIndex = 0;
  private battleTiming: RoundTiming = {
    duelDur: 0.5,
    launchDur: 0.16,
    aftermathDur: 0.34,
  };
  private readonly eliminatedSet = new Set<string>();
  private readonly winStreaks = new Map<string, number>();
  private finalSignalSent = false;
  private battleCompleteSent = false;

  // Scratch vectors (zero per-frame allocations)
  private readonly tmpOrbitPos = new THREE.Vector3();
  private readonly tmpTargetPos = new THREE.Vector3();
  private readonly tmpCrownedPos = new THREE.Vector3();
  private readonly tmpTrailPos = new THREE.Vector3();
  private readonly tmpImpactPos = new THREE.Vector3();
  private readonly tmpLeftPad = new THREE.Vector3();
  private readonly tmpRightPad = new THREE.Vector3();
  private readonly tmpCamDir = new THREE.Vector3();
  private readonly tmpCamRight = new THREE.Vector3();
  private readonly tmpCamUp = new THREE.Vector3();
  private readonly tmpNdc = new THREE.Vector3();
  private readonly tmpViewPos = new THREE.Vector3();
  private readonly tmpSunViewPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();

  constructor(
    assets: SpriteAssets3D,
    isCompactMobile: boolean,
    callbacks: BattleEngineCallbacks = {}
  ) {
    this.assets = assets;
    this.isCompactMobile = isCompactMobile;
    this.callbacks = callbacks;
    this.group.name = 'OrbitPlanets3D';

    // 1. Build 4 Glowing Elliptical Gold Orbital Tracks
    const trackSegments = 104;
    for (let i = 0; i < ORBIT_TRACKS.length; i++) {
      const def = ORBIT_TRACKS[i];
      const positions = new Float32Array(trackSegments * 3);
      const progress = new Float32Array(trackSegments);
      const v = new THREE.Vector3();

      for (let s = 0; s < trackSegments; s++) {
        const frac = s / trackSegments;
        const angle = frac * Math.PI * 2;
        computeOrbitPoint(i, angle, v);
        positions[s * 3] = v.x;
        positions[s * 3 + 1] = v.y;
        positions[s * 3 + 2] = v.z;
        progress[s] = frac;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1));

      const mat = new THREE.ShaderMaterial({
        vertexShader: TRACK_VERTEX,
        fragmentShader: TRACK_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uBaseOpacity: { value: def.opacity },
          uBoost: { value: 1.0 },
          uColor: { value: new THREE.Color(def.color) },
        },
      });

      const lineLoop = new THREE.LineLoop(geo, mat);
      lineLoop.renderOrder = 1;
      this.group.add(lineLoop);
      this.trackLines.push(lineLoop);
      this.trackMats.push(mat);
    }

    // 2. Shared Sphere Geometry & 8 Vibrant Fighter Palette Materials
    this.sharedSphereGeo = new THREE.SphereGeometry(1, 20, 14);
    for (const pal of FIGHTER_PALETTES) {
      this.planetPaletteMats.push(
        new THREE.ShaderMaterial({
          vertexShader: PLANET_VERTEX,
          fragmentShader: PLANET_FRAGMENT,
          uniforms: {
            uCoreColor: { value: new THREE.Color(pal.coreHex) },
            uRimColor: { value: new THREE.Color(pal.rimHex) },
            uGlowBoost: { value: 1.08 },
          },
        })
      );
    }
    this.highlightPlanetMat = new THREE.ShaderMaterial({
      vertexShader: PLANET_VERTEX,
      fragmentShader: PLANET_FRAGMENT,
      uniforms: {
        uCoreColor: { value: new THREE.Color(0xffffff) },
        uRimColor: { value: new THREE.Color(PALETTE.infernoGold) },
        uGlowBoost: { value: 1.38 },
      },
    });

    // 3. Ambient 0-Entries Cosmic Dust Motes + Placeholder Label
    this.group.add(this.ambientGroup);
    for (let i = 0; i < 12; i++) {
      const trackIndex = i % ORBIT_TRACKS.length;
      const mat = new THREE.SpriteMaterial({
        map: assets.haloTexture,
        color: i % 2 === 0 ? PALETTE.infernoGold : PALETTE.moltenAmber,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      const scale = 0.28 + (i % 3) * 0.1;
      sprite.scale.set(scale, scale, 1);
      sprite.renderOrder = 4;
      this.ambientGroup.add(sprite);

      this.ambientMotes.push({
        trackIndex,
        angle: (i / 12) * Math.PI * 2 + trackIndex * 0.45,
        speed: ORBIT_TRACKS[trackIndex].angularSpeed * (0.8 + (i % 3) * 0.14),
        radiusJitter: 0.94 + (i % 4) * 0.04,
        verticalOffset: ((i % 3) - 1) * 0.14,
        sprite,
      });
    }

    const placeholderLabel = assets.getLabelTexture(
      'Waiting for first challenger',
      'placeholder'
    );
    this.placeholderAspect = placeholderLabel.aspect;
    const placeholderMat = new THREE.SpriteMaterial({
      map: placeholderLabel.texture,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.placeholderSprite = new THREE.Sprite(placeholderMat);
    this.placeholderSprite.renderOrder = 15;
    this.ambientGroup.add(this.placeholderSprite);

    // 4. Local User Crown-Gold Double Ring & Glowing Beacon
    const localRingGeoA = new THREE.TorusGeometry(0.46, 0.022, 10, 44);
    const localRingGeoB = new THREE.TorusGeometry(0.6, 0.015, 10, 44);
    const localRingMatA = new THREE.MeshBasicMaterial({
      color: PALETTE.infernoGold,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const localRingMatB = new THREE.MeshBasicMaterial({
      color: 0xfff3b0,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.localRingA = new THREE.Mesh(localRingGeoA, localRingMatA);
    this.localRingB = new THREE.Mesh(localRingGeoB, localRingMatB);
    this.localRingA.rotation.x = Math.PI * 0.36;
    this.localRingB.rotation.set(Math.PI * 0.62, 0.5, 0.25);

    const localBeaconMat = new THREE.SpriteMaterial({
      map: assets.beaconTexture,
      color: PALETTE.infernoGold,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.localBeacon = new THREE.Sprite(localBeaconMat);
    this.localBeacon.scale.set(1.45, 1.45, 1);
    this.localBeacon.renderOrder = 13;

    this.localMarkerGroup.add(
      this.localRingA,
      this.localRingB,
      this.localBeacon
    );
    this.localMarkerGroup.visible = false;
    this.group.add(this.localMarkerGroup);

    // 5. Winner Coronation Radiant Double Ring & Halo
    const winRingGeoA = new THREE.TorusGeometry(0.82, 0.036, 12, 56);
    const winRingGeoB = new THREE.TorusGeometry(1.12, 0.02, 12, 56);
    const winRingMatA = new THREE.MeshBasicMaterial({
      color: PALETTE.infernoGold,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const winRingMatB = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.winnerRingA = new THREE.Mesh(winRingGeoA, winRingMatA);
    this.winnerRingB = new THREE.Mesh(winRingGeoB, winRingMatB);
    this.winnerRingA.rotation.x = Math.PI * 0.32;
    this.winnerRingB.rotation.set(-Math.PI * 0.4, 0.6, 0.2);

    const winBeaconMat = new THREE.SpriteMaterial({
      map: assets.beaconTexture,
      color: 0xffe84d,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.winnerBeacon = new THREE.Sprite(winBeaconMat);
    this.winnerBeacon.scale.set(3.2, 3.2, 1);
    this.winnerBeacon.renderOrder = 14;

    this.winnerMarkerGroup.add(
      this.winnerRingA,
      this.winnerRingB,
      this.winnerBeacon
    );
    this.winnerMarkerGroup.visible = false;
    this.group.add(this.winnerMarkerGroup);

    // 6. Animated Golden Targeting Reticle (3.5s lock-on for focusUsername)
    const reticleGeo = new THREE.PlaneGeometry(1.85, 1.85, 1, 1);
    this.reticleMat = new THREE.ShaderMaterial({
      vertexShader: RETICLE_VERTEX,
      fragmentShader: RETICLE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
      },
    });
    this.reticleMesh = new THREE.Mesh(reticleGeo, this.reticleMat);
    this.reticleMesh.visible = false;
    this.reticleMesh.renderOrder = 17;
    this.group.add(this.reticleMesh);
  }

  public setViewportMode(isPortrait: boolean, isCompactMobile: boolean): void {
    this.isPortrait = isPortrait;
    this.isCompactMobile = isCompactMobile;
  }

  /**
   * Synchronize giveaway entries list into 3D glowing Profile Balls deterministically.
   */
  public syncEntries(
    entries: GiveawayEntry[],
    localUsername: string | null,
    winnerUsername: string | null,
    newestUsername: string | null
  ): void {
    this.localUsername = localUsername?.toLowerCase() ?? null;
    this.winnerUsername = winnerUsername?.toLowerCase() ?? null;
    this.newestUsername = newestUsername?.toLowerCase() ?? null;

    const sorted = [...entries].sort((a, b) => {
      if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
      return a.username.localeCompare(b.username);
    });

    const incomingKeys = new Set<string>();
    const activeLabelKeys = new Set<string>([
      'placeholder::Waiting for first challenger',
    ]);
    const activeAvatarKeys = new Set<string>();

    const perTrackCounts = [0, 0, 0, 0];
    const total = sorted.length;
    const maxTrails = this.isCompactMobile ? 44 : 76;

    for (let idx = 0; idx < total; idx++) {
      const entry = sorted[idx];
      const key = entry.username.toLowerCase();
      incomingKeys.add(key);

      const trackIndex = idx % ORBIT_TRACKS.length;
      const trackSlot = perTrackCounts[trackIndex]++;
      const seed = Number.isFinite(entry.orbitSeed)
        ? entry.orbitSeed
        : hashString(key);

      const jitterA = (normalizeSeed(seed, 1) - 0.5) * 0.24;
      const baseAngle =
        (trackSlot * GOLDEN_ANGLE + trackIndex * 1.15 + jitterA) %
        (Math.PI * 2);
      const radiusJitter = 0.94 + normalizeSeed(seed, 2) * 0.12;
      const verticalOffset = (normalizeSeed(seed, 3) - 0.5) * 0.24;
      const paletteIndex = Math.floor(
        normalizeSeed(seed, 4) * FIGHTER_PALETTES.length
      );
      const baseRadius = 0.21 + normalizeSeed(seed, 5) * 0.055;

      const labelVariant = this.resolveLabelVariant(key, entry.isLocalUser);
      const avatarVariant = this.resolveAvatarVariant(key, entry.isLocalUser);
      const displayText = entry.display.startsWith('@')
        ? entry.display
        : `@${entry.username}`;
      const monogram = extractMonogram(key);

      activeLabelKeys.add(`${labelVariant}::${displayText}`);
      activeLabelKeys.add(`duelist::${displayText}`);
      activeAvatarKeys.add(`${avatarVariant}::${paletteIndex}::${monogram}`);

      let node = this.planets.get(key);
      if (!node) {
        node = this.createPlanetNode(
          key,
          entry,
          trackIndex,
          baseAngle,
          radiusJitter,
          verticalOffset,
          baseRadius,
          paletteIndex,
          labelVariant,
          avatarVariant,
          displayText,
          idx < maxTrails
        );
        this.planets.set(key, node);
      } else {
        node.entry = entry;
        node.trailEnabled =
          idx < maxTrails ||
          key === this.localUsername ||
          key === this.winnerUsername ||
          key === this.newestUsername;

        this.applyNodeVisualVariant(
          node,
          labelVariant,
          avatarVariant,
          displayText
        );
      }

      node.celebrationAngle = (idx / Math.max(1, total)) * Math.PI * 2;
      node.celebrationRadius = 5.3 + (idx % 3) * 0.48;
    }

    for (const [key, node] of this.planets.entries()) {
      if (!incomingKeys.has(key)) {
        this.destroyPlanetNode(node);
        this.planets.delete(key);
      }
    }

    this.orderedPlanets = Array.from(this.planets.values());
    this.ambientGroup.visible = this.orderedPlanets.length === 0;
    this.assets.pruneUnused(activeLabelKeys, activeAvatarKeys);
  }

  /**
   * Configure stage & Midnight 1v1 Ball Clash Gauntlet bracket cleanly.
   */
  public syncBattleState(
    stage: CountdownStage,
    rouletteActive: boolean,
    battleLineup?: GiveawayEntry[],
    battleRounds?: BattleRound[]
  ): void {
    const prevIsBattle = this.stage === 'roulette' || this.rouletteActive;
    const nextIsBattle = stage === 'roulette' || rouletteActive;
    const crownedChanged = (stage === 'crowned') !== (this.stage === 'crowned');

    this.stage = stage;
    this.rouletteActive = rouletteActive;

    const lineup = battleLineup ?? [];
    const rounds = battleRounds ?? [];
    const nextKey =
      lineup.map((e) => e.username.toLowerCase()).join(',') +
      '|' +
      rounds.length;

    if (nextIsBattle) {
      // Start (or restart for Replay / Disqualify Re-battle!) whenever entering battle OR bracket changed
      if (
        !prevIsBattle ||
        this.battleStage === 'inactive' ||
        (nextKey !== this.battleSessionKey && lineup.length > 0)
      ) {
        this.startBattleGauntlet(lineup, rounds, nextKey);
      }
    } else if (prevIsBattle && !nextIsBattle) {
      // Cleanly clear battle eliminations if returning to calm/countdown; keep winner glory on crowned
      if (stage !== 'crowned') {
        this.resetBattleState();
      } else {
        this.battleStage = 'done';
      }
    }

    if (crownedChanged || !nextIsBattle) {
      this.refreshAllVariants();
    }
  }

  private startBattleGauntlet(
    lineup: GiveawayEntry[],
    rounds: BattleRound[],
    sessionKey: string
  ): void {
    this.battleLineup = lineup;
    this.battleRounds = rounds;
    this.battleSessionKey = sessionKey;
    this.eliminatedSet.clear();
    this.winStreaks.clear();
    this.battleRoundIndex = 0;
    this.battlePhaseElapsed = 0;
    this.finalSignalSent = false;
    this.battleCompleteSent = false;

    for (const node of this.orderedPlanets) {
      node.battlePos.copy(node.worldPos);
      node.battlePosInitialized = true;
      node.birthPending = false;
      node.group.visible = true;
    }

    this.battleStage = 'align';
    this.callbacks.onRoundChange?.(null, 'align');
    this.refreshAllVariants();
  }

  private resetBattleState(): void {
    this.battleStage = 'inactive';
    this.battlePhaseElapsed = 0;
    this.battleRoundIndex = 0;
    this.battleSessionKey = '';
    this.eliminatedSet.clear();
    this.winStreaks.clear();
    this.finalSignalSent = false;
    this.battleCompleteSent = false;
    for (const node of this.orderedPlanets) {
      node.battlePosInitialized = false;
      node.group.visible = !node.birthPending;
    }
  }

  private computeRoundTiming(
    round: BattleRound,
    reducedMotion: boolean
  ): RoundTiming {
    if (reducedMotion) {
      return round.isFinal
        ? { duelDur: 0.65, launchDur: 0.16, aftermathDur: 0.55 }
        : { duelDur: 0.14, launchDur: 0.08, aftermathDur: 0.1 };
    }

    const remaining = round.remainingAfter + 1;
    if (round.isFinal || remaining <= 2) {
      // Monumental GRAND FINAL 1v1 CLASH (~2.6s)
      return { duelDur: 1.24, launchDur: 0.24, aftermathDur: 1.12 };
    }
    if (remaining === 3) {
      return { duelDur: 0.8, launchDur: 0.19, aftermathDur: 0.52 };
    }
    if (remaining === 4) {
      return { duelDur: 0.62, launchDur: 0.17, aftermathDur: 0.4 };
    }
    if (remaining === 5) {
      return { duelDur: 0.48, launchDur: 0.15, aftermathDur: 0.34 };
    }
    if (remaining === 6) {
      return { duelDur: 0.38, launchDur: 0.14, aftermathDur: 0.28 };
    }

    // Early gauntlet rounds auto-paced so total battle stays crisp & thrilling (~12–22s) for any N
    const earlyCount = Math.max(1, round.totalRounds - 5);
    const perEarly = THREE.MathUtils.clamp(8.4 / earlyCount, 0.15, 0.52);
    return {
      duelDur: perEarly * 0.47,
      launchDur: perEarly * 0.24,
      aftermathDur: perEarly * 0.29,
    };
  }

  private isActiveDuelist(usernameLower: string): boolean {
    if (
      this.battleStage !== 'duel' &&
      this.battleStage !== 'launch' &&
      this.battleStage !== 'aftermath'
    ) {
      return false;
    }
    const round = this.battleRounds[this.battleRoundIndex];
    if (!round) return false;
    return (
      round.leftFighter.username.toLowerCase() === usernameLower ||
      round.rightFighter.username.toLowerCase() === usernameLower
    );
  }

  private resolveAvatarVariant(
    usernameLower: string,
    isLocalEntry?: boolean
  ): AvatarVariant {
    if (
      this.stage === 'crowned' &&
      this.winnerUsername &&
      usernameLower === this.winnerUsername
    ) {
      return 'winner';
    }
    if (
      (this.localUsername && usernameLower === this.localUsername) ||
      isLocalEntry
    ) {
      return 'local';
    }
    return 'normal';
  }

  private resolveLabelVariant(
    usernameLower: string,
    isLocalEntry?: boolean
  ): LabelVariant {
    if (
      this.stage === 'crowned' &&
      this.winnerUsername &&
      usernameLower === this.winnerUsername
    ) {
      return 'winner';
    }
    if (this.isActiveDuelist(usernameLower)) {
      return 'duelist';
    }
    if (
      (this.localUsername && usernameLower === this.localUsername) ||
      isLocalEntry
    ) {
      return 'local';
    }
    return 'normal';
  }

  private applyNodeVisualVariant(
    node: PlanetNode,
    labelVariant: LabelVariant,
    avatarVariant: AvatarVariant,
    displayText: string
  ): void {
    if (node.labelVariant !== labelVariant) {
      const texEntry = this.assets.getLabelTexture(displayText, labelVariant);
      const lMat = node.labelSprite.material as THREE.SpriteMaterial;
      lMat.map = texEntry.texture;
      lMat.needsUpdate = true;
      node.labelVariant = labelVariant;
      node.labelAspect = texEntry.aspect;
    }

    if (node.avatarVariant !== avatarVariant) {
      const avTex = this.assets.getProfileBallTexture(
        node.username,
        node.paletteIndex,
        avatarVariant
      );
      const aMat = node.avatarSprite.material as THREE.SpriteMaterial;
      aMat.map = avTex;
      aMat.needsUpdate = true;
      node.avatarVariant = avatarVariant;
    }

    node.orbMesh.material =
      avatarVariant === 'winner'
        ? this.highlightPlanetMat
        : this.planetPaletteMats[node.paletteIndex];
  }

  private refreshAllVariants(): void {
    for (const node of this.orderedPlanets) {
      const displayText = node.entry.display.startsWith('@')
        ? node.entry.display
        : `@${node.entry.username}`;
      this.applyNodeVisualVariant(
        node,
        this.resolveLabelVariant(node.username, node.entry.isLocalUser),
        this.resolveAvatarVariant(node.username, node.entry.isLocalUser),
        displayText
      );
    }
  }

  private createPlanetNode(
    key: string,
    entry: GiveawayEntry,
    trackIndex: number,
    baseAngle: number,
    radiusJitter: number,
    verticalOffset: number,
    baseRadius: number,
    paletteIndex: number,
    labelVariant: LabelVariant,
    avatarVariant: AvatarVariant,
    displayText: string,
    trailEnabled: boolean
  ): PlanetNode {
    const planetGroup = new THREE.Group();
    const pal = FIGHTER_PALETTES[paletteIndex % FIGHTER_PALETTES.length];

    // 1. 3D Volumetric Rim-Lit Fighter Sphere
    const orbMat =
      avatarVariant === 'winner'
        ? this.highlightPlanetMat
        : this.planetPaletteMats[paletteIndex];
    const orbMesh = new THREE.Mesh(this.sharedSphereGeo, orbMat);
    orbMesh.scale.setScalar(baseRadius);
    orbMesh.renderOrder = 13;
    planetGroup.add(orbMesh);

    // 2. Crisp High-DPI Profile Ball Monogram Face (always razor sharp facing camera)
    const avatarTex = this.assets.getProfileBallTexture(
      key,
      paletteIndex,
      avatarVariant
    );
    const avatarMat = new THREE.SpriteMaterial({
      map: avatarTex,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      depthTest: false,
    });
    const avatarSprite = new THREE.Sprite(avatarMat);
    const avScale = baseRadius * 2.45;
    avatarSprite.scale.set(avScale, avScale, 1);
    avatarSprite.renderOrder = 14;
    planetGroup.add(avatarSprite);

    // 3. Vibrant Plasma Aura Halo
    const haloMat = new THREE.SpriteMaterial({
      map:
        avatarVariant === 'winner' || avatarVariant === 'local'
          ? this.assets.whiteHaloTexture
          : this.assets.haloTexture,
      color:
        avatarVariant === 'winner' || avatarVariant === 'local'
          ? PALETTE.infernoGold
          : pal.coreHex,
      transparent: true,
      opacity: avatarVariant === 'normal' ? 0.72 : 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const haloSprite = new THREE.Sprite(haloMat);
    const haloSize = baseRadius * (avatarVariant === 'normal' ? 4.4 : 5.6);
    haloSprite.scale.set(haloSize, haloSize, 1);
    haloSprite.renderOrder = 12;
    planetGroup.add(haloSprite);

    // 4. Crisp High-DPI @username Pill
    const texEntry = this.assets.getLabelTexture(displayText, labelVariant);
    const labelMat = new THREE.SpriteMaterial({
      map: texEntry.texture,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      depthTest: false,
    });
    const labelSprite = new THREE.Sprite(labelMat);
    labelSprite.position.set(0, baseRadius + 0.42, 0);
    labelSprite.renderOrder = 15;
    planetGroup.add(labelSprite);

    // 5. Tapered Golden/Fighter Speed Trail
    const trailPositions = new Float32Array(TRAIL_SEGMENTS * 3);
    const trailColors = new Float32Array(TRAIL_SEGMENTS * 3);
    const trailCol = new THREE.Color(pal.coreHex);
    for (let s = 0; s < TRAIL_SEGMENTS; s++) {
      const f = 1 - s / (TRAIL_SEGMENTS - 1);
      trailColors[s * 3] = THREE.MathUtils.lerp(trailCol.r, 1.0, f * 0.75);
      trailColors[s * 3 + 1] = THREE.MathUtils.lerp(
        trailCol.g,
        0.88,
        f * 0.75
      );
      trailColors[s * 3 + 2] = THREE.MathUtils.lerp(
        trailCol.b,
        0.24,
        f * 0.65
      );
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(trailPositions, 3)
    );
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
    const trailMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    trailLine.renderOrder = 12;
    trailLine.visible = trailEnabled;

    const worldPos = new THREE.Vector3();
    computeOrbitPoint(
      trackIndex,
      baseAngle,
      worldPos,
      radiusJitter,
      verticalOffset
    );
    planetGroup.position.copy(worldPos);

    this.group.add(planetGroup);
    this.group.add(trailLine);

    return {
      username: key,
      entry,
      trackIndex,
      baseAngle,
      currentAngle: baseAngle,
      radiusJitter,
      verticalOffset,
      baseRadius,
      paletteIndex,
      group: planetGroup,
      orbMesh,
      avatarSprite,
      avatarVariant,
      haloSprite,
      labelSprite,
      labelVariant,
      labelAspect: texEntry.aspect,
      trailLine,
      trailGeo,
      trailMat,
      trailPositions,
      trailEnabled,
      worldPos,
      battlePos: worldPos.clone(),
      battlePosInitialized: false,
      birthPending: false,
      birthProgress: 1.0,
      hoverScale: 1.0,
      celebrationRadius: 5.5,
      celebrationAngle: 0,
      lastDepthOrder: 0,
    };
  }

  private destroyPlanetNode(node: PlanetNode): void {
    this.group.remove(node.group);
    this.group.remove(node.trailLine);
    (node.avatarSprite.material as THREE.SpriteMaterial).dispose();
    (node.haloSprite.material as THREE.SpriteMaterial).dispose();
    (node.labelSprite.material as THREE.SpriteMaterial).dispose();
    node.trailGeo.dispose();
    node.trailMat.dispose();
  }

  public prepareForBirth(username: string): void {
    const node = this.planets.get(username.toLowerCase());
    if (node) {
      node.birthPending = true;
      node.birthProgress = 0.0;
      node.group.visible = false;
      node.trailLine.visible = false;
    }
  }

  public triggerBirthBloom(username: string): void {
    const node = this.planets.get(username.toLowerCase());
    if (node) {
      node.birthPending = false;
      node.birthProgress = 0.02;
      node.group.visible = true;
    }
  }

  public activateReticle(username: string, durationSec = 3.5): void {
    this.reticleTargetUsername = username.toLowerCase();
    this.reticleRemaining = durationSec;
  }

  public setHoveredUsername(username: string | null): void {
    this.hoveredUsername = username?.toLowerCase() ?? null;
  }

  public getPlanetWorldPosition(
    username: string,
    out: THREE.Vector3
  ): boolean {
    const node = this.planets.get(username.toLowerCase());
    if (!node) return false;
    out.copy(node.worldPos);
    return true;
  }

  public pickPlanetAtNDC(
    ndcX: number,
    ndcY: number,
    camera: THREE.Camera,
    viewportW: number,
    viewportH: number,
    isTouch: boolean
  ): GiveawayEntry | null {
    if (this.orderedPlanets.length === 0) return null;

    const pointerPxX = (ndcX * 0.5 + 0.5) * viewportW;
    const pointerPxY = (-ndcY * 0.5 + 0.5) * viewportH;
    const hitRadiusPx = isTouch ? 38 : 28;

    let bestNode: PlanetNode | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const node of this.orderedPlanets) {
      if (!node.group.visible) continue;
      this.tmpNdc.copy(node.worldPos).project(camera);
      if (this.tmpNdc.z < -1 || this.tmpNdc.z > 1) continue;

      const sx = (this.tmpNdc.x * 0.5 + 0.5) * viewportW;
      const sy = (-this.tmpNdc.y * 0.5 + 0.5) * viewportH;

      const dx = sx - pointerPxX;
      const dyOrb = sy - pointerPxY;
      const dyPill = sy - 16 - pointerPxY;
      const distPx = Math.min(
        Math.hypot(dx, dyOrb),
        Math.hypot(dx, dyPill) * 1.05
      );

      if (distPx <= hitRadiusPx) {
        const score = distPx + (this.tmpNdc.z + 1) * 18;
        if (score < bestScore) {
          bestScore = score;
          bestNode = node;
        }
      }
    }

    return bestNode ? bestNode.entry : null;
  }

  /**
   * Compute a fighter's waiting slot position on the overhead Battle Gallery Arc.
   * Framed cleanly inside 390x844 mobile portrait and 1440x900 desktop safe zones.
   */
  private computeGallerySlotPos(
    queueIndex: number,
    queueTotal: number,
    out: THREE.Vector3
  ): void {
    const perRow = this.isPortrait ? 10 : 14;
    const row = Math.floor(queueIndex / perRow);
    const col = queueIndex % perRow;
    const itemsInRow = Math.min(perRow, Math.max(1, queueTotal - row * perRow));
    const u = itemsInRow <= 1 ? 0 : (col / (itemsInRow - 1)) * 2 - 1; // -1..+1

    if (row < 2) {
      const halfSpanX = this.isPortrait ? 3.85 : 6.7;
      const baseRowY = this.isPortrait
        ? 2.75 + row * 1.15
        : 2.35 + row * 1.05;
      const archCurve = (1 - u * u) * (this.isPortrait ? 0.52 : 0.45);
      const zFront = 1.65 - row * 0.65;

      out
        .copy(this.tmpCamDir)
        .multiplyScalar(-zFront)
        .addScaledVector(this.tmpCamRight, u * halfSpanX)
        .addScaledVector(this.tmpCamUp, baseRowY + archCurve);
    } else {
      // Deep reserve fighters (>20-28 users) orbit tidily in an upper-rear golden semicircle
      const reserveIdx = queueIndex - perRow * 2;
      const reserveAngle = (reserveIdx * 0.42 + this.simTime * 0.25) % Math.PI;
      const rx = this.isPortrait ? 4.3 : 7.4;
      const ry = this.isPortrait ? 4.9 : 3.9;
      out
        .copy(this.tmpCamDir)
        .multiplyScalar(1.8)
        .addScaledVector(this.tmpCamRight, Math.cos(reserveAngle) * rx)
        .addScaledVector(this.tmpCamUp, ry + Math.sin(reserveAngle) * 0.9);
    }
  }

  /**
   * Advance the deterministic Midnight 1v1 Ball Clash Gauntlet state machine.
   */
  private advanceBattleStateMachine(
    dt: number,
    reducedMotion: boolean
  ): void {
    if (
      this.battleStage === 'inactive' ||
      this.battleStage === 'done'
    ) {
      return;
    }

    this.battlePhaseElapsed += dt;

    // 1. ALIGNMENT PHASE (~1.6s, or ~0.75s with reducedMotion)
    if (this.battleStage === 'align') {
      // Wait smoothly in align if App is still computing async SHA-256 bracket
      if (this.battleLineup.length === 0 && this.orderedPlanets.length > 0) {
        return;
      }

      const alignDur = reducedMotion ? 0.75 : 1.58;
      if (this.battlePhaseElapsed >= alignDur) {
        if (this.battleRounds.length === 0) {
          // Edge case: N === 0 or N === 1 (sole user wins immediately after alignment!)
          this.battleStage = 'done';
          this.callbacks.onRoundChange?.(null, 'done');
          if (!this.battleCompleteSent) {
            this.battleCompleteSent = true;
            this.callbacks.onBattleComplete?.();
          }
          return;
        }

        // Start Round 0 (First 1v1 Clash!)
        this.battleRoundIndex = 0;
        this.enterBattleRound(0, reducedMotion);
      }
      return;
    }

    const round = this.battleRounds[this.battleRoundIndex];
    if (!round) {
      this.finishBattleGauntlet(null);
      return;
    }

    // 2. DUEL POSITIONING & CHARGE-UP PHASE
    if (this.battleStage === 'duel') {
      if (this.battlePhaseElapsed >= this.battleTiming.duelDur) {
        this.battleStage = 'launch';
        this.battlePhaseElapsed = 0;
      }
      return;
    }

    // 3. VIOLENT LAUNCH INTO CENTER CLASH
    if (this.battleStage === 'launch') {
      if (this.battlePhaseElapsed >= this.battleTiming.launchDur) {
        // IMPACT MOMENT!
        const loserKey = round.eliminated.username.toLowerCase();
        const survivorKey = round.survivor.username.toLowerCase();
        this.eliminatedSet.add(loserKey);
        this.winStreaks.set(survivorKey, round.survivorStreak);

        const loserNode = this.planets.get(loserKey);
        const loserColor = loserNode
          ? FIGHTER_PALETTES[loserNode.paletteIndex].shardHex
          : PALETTE.infernoGold;

        this.callbacks.onRoundChange?.(round, 'clash');
        this.callbacks.onImpact?.(this.tmpImpactPos, loserColor, round.isFinal);

        this.battleStage = 'aftermath';
        this.battlePhaseElapsed = 0;
      }
      return;
    }

    // 4. AFTERMATH (Shatter scatter + survivor power-up rebound -> next challenger!)
    if (this.battleStage === 'aftermath') {
      if (this.battlePhaseElapsed >= this.battleTiming.aftermathDur) {
        if (this.battleRoundIndex + 1 < this.battleRounds.length) {
          this.battleRoundIndex++;
          this.enterBattleRound(this.battleRoundIndex, reducedMotion);
        } else {
          this.finishBattleGauntlet(round);
        }
      }
    }
  }

  private enterBattleRound(roundIdx: number, reducedMotion: boolean): void {
    const round = this.battleRounds[roundIdx];
    if (!round) {
      this.finishBattleGauntlet(null);
      return;
    }
    this.battleStage = 'duel';
    this.battlePhaseElapsed = 0;
    this.battleTiming = this.computeRoundTiming(round, reducedMotion);

    if (round.isFinal && !this.finalSignalSent) {
      this.finalSignalSent = true;
      this.callbacks.onEnterFinal?.();
    }

    this.refreshAllVariants();
    this.callbacks.onRoundChange?.(round, 'duel');
  }

  private finishBattleGauntlet(lastRound: BattleRound | null): void {
    this.battleStage = 'done';
    this.callbacks.onRoundChange?.(lastRound, 'done');
    if (!this.battleCompleteSent) {
      this.battleCompleteSent = true;
      this.callbacks.onBattleComplete?.();
    }
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    cameraDistance: number,
    stageParams: StageVisualParams,
    reducedMotion: boolean
  ): void {
    const motionScale = reducedMotion ? 0.18 : 1.0;
    this.simTime += dt * motionScale;

    this.orbitSpeedCurrent = damp(
      this.orbitSpeedCurrent,
      stageParams.orbitSpeedMultiplier,
      3.5,
      dt
    );
    this.trailLengthCurrent = damp(
      this.trailLengthCurrent,
      reducedMotion ? 0.08 : stageParams.trailLength,
      3.8,
      dt
    );

    const isBattle = this.stage === 'roulette' || this.rouletteActive;
    const isCrowned = this.stage === 'crowned';

    this.battleBlend = damp(this.battleBlend, isBattle ? 1.0 : 0.0, 5.2, dt);
    this.crownedBlend = damp(
      this.crownedBlend,
      isCrowned ? 1.0 : 0.0,
      2.8,
      dt
    );

    // Camera basis vectors for screen-aligned 1v1 Battle Arena & Coronation Perch
    camera.getWorldDirection(this.tmpCamDir);
    this.tmpCamRight.crossVectors(this.tmpCamDir, camera.up).normalize();
    this.tmpCamUp.crossVectors(this.tmpCamRight, this.tmpCamDir).normalize();

    // Compute foreground 1v1 Duel Arena coordinates (Mobile-First 390x844 + Desktop 1440x900)
    // Perspective-safe halfX on portrait accounts for foreground duelZ foreshortening & isFinal zoom!
    const duelZ = this.isPortrait ? 3.55 : 3.65;
    const duelY = this.isPortrait ? -1.18 : -1.08;
    const duelHalfX = this.isPortrait ? 1.62 : 3.25;

    this.tmpImpactPos
      .copy(this.tmpCamDir)
      .multiplyScalar(-duelZ)
      .addScaledVector(this.tmpCamUp, duelY);
    this.tmpLeftPad
      .copy(this.tmpImpactPos)
      .addScaledVector(this.tmpCamRight, -duelHalfX);
    this.tmpRightPad
      .copy(this.tmpImpactPos)
      .addScaledVector(this.tmpCamRight, duelHalfX);

    // Dim elliptical tracks slightly during active 1v1 Clash Arena so fighters pop cleanly
    const trackBoost =
      (1.0 + stageParams.coreHeat * 0.7) * (1.0 - this.battleBlend * 0.72);
    for (let i = 0; i < this.trackMats.length; i++) {
      this.trackMats[i].uniforms.uTime.value =
        this.simTime * (0.65 + stageParams.ringShimmerSpeed * 0.55);
      this.trackMats[i].uniforms.uBoost.value = Math.max(0.1, trackBoost);
    }

    const distScale = THREE.MathUtils.clamp(cameraDistance / 17.5, 0.85, 1.85);
    const basePillH = (this.isCompactMobile ? 0.56 : 0.5) * distScale;

    // 0-Entries Ambient State
    if (this.ambientGroup.visible) {
      for (const m of this.ambientMotes) {
        m.angle += dt * m.speed * this.orbitSpeedCurrent * motionScale;
        computeOrbitPoint(
          m.trackIndex,
          m.angle,
          m.sprite.position,
          m.radiusJitter,
          m.verticalOffset
        );
      }
      const sway = Math.sin(this.simTime * 0.55) * 0.45;
      const bob = Math.cos(this.simTime * 1.1) * 0.1;
      this.placeholderSprite.position
        .copy(this.tmpCamDir)
        .multiplyScalar(-2.4)
        .addScaledVector(this.tmpCamRight, sway)
        .addScaledVector(this.tmpCamUp, -2.35 + bob);
      const pH = basePillH * 0.94;
      this.placeholderSprite.scale.set(pH * this.placeholderAspect, pH, 1);
      this.placeholderSprite.renderOrder = 15;
      this.localMarkerGroup.visible = false;
      this.winnerMarkerGroup.visible = false;
      this.reticleMesh.visible = false;
      return;
    }

    // Advance Battle Gauntlet State Machine when in Battle phase
    if (isBattle) {
      this.advanceBattleStateMachine(dt, reducedMotion);
    }

    // Build active battle role lookup for this frame (exact Left vs Right sticky sides!)
    const activeRound =
      isBattle && this.battleStage !== 'align' && this.battleStage !== 'inactive'
        ? this.battleRounds[this.battleRoundIndex] ?? null
        : null;
    const leftKey = activeRound?.leftFighter.username.toLowerCase() ?? null;
    const rightKey = activeRound?.rightFighter.username.toLowerCase() ?? null;

    // Build ordered waiting queue map for remaining non-dueling fighters
    const queueSlotMap = new Map<string, number>();
    let queueTotal = 0;
    if (isBattle && this.battleLineup.length > 0) {
      for (const e of this.battleLineup) {
        const u = e.username.toLowerCase();
        if (this.eliminatedSet.has(u)) continue;
        if (
          this.battleStage !== 'align' &&
          (u === leftKey || u === rightKey)
        ) {
          continue;
        }
        queueSlotMap.set(u, queueTotal++);
      }
    }

    // Camera-space origin of sun for depth-fade behind INFERNO X emblem
    this.tmpSunViewPos.set(0, 0, 0).applyMatrix4(camera.matrixWorldInverse);

    const maxLabels = this.isCompactMobile ? 15 : 24;
    const totalCount = this.orderedPlanets.length;
    const needLod = !isBattle && totalCount > maxLabels;

    let localNodeFound: PlanetNode | null = null;
    let winnerNodeFound: PlanetNode | null = null;
    let reticleNodeFound: PlanetNode | null = null;

    // Step A: Position, scale, and trail update for every Profile Ball
    for (let i = 0; i < totalCount; i++) {
      const node = this.orderedPlanets[i];
      const track = ORBIT_TRACKS[node.trackIndex];

      // 1. Standard Keplerian elliptical orbit advance
      const omega = track.angularSpeed * this.orbitSpeedCurrent * motionScale;
      node.currentAngle += dt * omega;
      computeOrbitPoint(
        node.trackIndex,
        node.currentAngle,
        this.tmpOrbitPos,
        node.radiusJitter,
        node.verticalOffset
      );

      if (node.birthPending) {
        node.worldPos.copy(this.tmpOrbitPos);
        node.group.position.copy(node.worldPos);
        node.group.visible = false;
        node.trailLine.visible = false;
        continue;
      }

      // Check elimination status during battle
      const isEliminatedInBattle = isBattle && this.eliminatedSet.has(node.username);
      if (isEliminatedInBattle) {
        node.group.visible = false;
        node.trailLine.visible = false;
        continue;
      }
      node.group.visible = true;

      let targetScaleMul = 1.0;
      let isDuelLeft = false;
      let isDuelRight = false;
      let duelistHaloBoost = 1.0;

      // 2. MIDNIGHT 1v1 BALL CLASH GAUNTLET POSITIONING (Sticky-Side Left vs Right!)
      if (isBattle && this.battleStage !== 'inactive') {
        isDuelLeft = leftKey !== null && node.username === leftKey;
        isDuelRight = rightKey !== null && node.username === rightKey;

        if (this.battleStage === 'align') {
          const slot = queueSlotMap.get(node.username) ?? i;
          this.computeGallerySlotPos(slot, Math.max(1, queueTotal), this.tmpTargetPos);
          node.battlePos.lerp(this.tmpTargetPos, 1 - Math.exp(-5.5 * dt));
          this.tmpOrbitPos.copy(node.battlePos);
          targetScaleMul = this.isPortrait ? 1.15 : 1.05;
        } else if (isDuelLeft || isDuelRight) {
          const isFinal = Boolean(activeRound?.isFinal);
          const streak = this.winStreaks.get(node.username) ?? 0;
          const powerScale = Math.min(0.32, streak * 0.045);
          targetScaleMul =
            (this.isPortrait ? 2.65 : 2.35) +
            (isFinal ? 0.55 : 0) +
            powerScale;
          duelistHaloBoost = isFinal ? 1.9 : 1.45;

          const pad = isDuelLeft ? this.tmpLeftPad : this.tmpRightPad;
          const sideSign = isDuelLeft ? -1 : 1;

          if (this.battleStage === 'duel') {
            const p = Math.min(
              1,
              this.battlePhaseElapsed / Math.max(0.05, this.battleTiming.duelDur)
            );
            // Surviving fighter stays planted on its winning side while incoming challenger swoops down into the opposite pad!
            this.tmpTargetPos.copy(pad);
            if (p > 0.52) {
              const chargeT = (p - 0.52) / 0.48;
              // Wind-up pull slightly outward before launch
              this.tmpTargetPos.addScaledVector(
                this.tmpCamRight,
                sideSign * chargeT * (isFinal ? 0.52 : 0.34)
              );
              if (!reducedMotion) {
                const vib = chargeT * (isFinal ? 0.14 : 0.085);
                this.tmpTargetPos
                  .addScaledVector(
                    this.tmpCamRight,
                    Math.sin(this.simTime * 78 + sideSign) * vib
                  )
                  .addScaledVector(
                    this.tmpCamUp,
                    Math.cos(this.simTime * 92) * vib
                  );
              }
              duelistHaloBoost *= 1.0 + chargeT * 0.65;
            }
            const followRate = p < 0.52 ? 12.5 : 22.0;
            node.battlePos.lerp(
              this.tmpTargetPos,
              1 - Math.exp(-followRate * dt)
            );
            this.tmpOrbitPos.copy(node.battlePos);
          } else if (this.battleStage === 'launch') {
            // VIOLENT BALLISTIC COLLISION ACCELERATION INTO CENTER!
            const p = Math.min(
              1,
              this.battlePhaseElapsed /
                Math.max(0.04, this.battleTiming.launchDur)
            );
            const rush = p * p * p; // explosive cubic slam!
            this.tmpTargetPos
              .copy(pad)
              .addScaledVector(this.tmpCamRight, sideSign * 0.32)
              .lerp(this.tmpImpactPos, rush);
            // Offset slightly at contact so spheres visibly collide cleanly
            this.tmpTargetPos.addScaledVector(
              this.tmpCamRight,
              sideSign * (1 - rush) * 0.2
            );
            node.battlePos.copy(this.tmpTargetPos);
            this.tmpOrbitPos.copy(node.battlePos);
            duelistHaloBoost *= 1.85;
          } else if (this.battleStage === 'aftermath') {
            // Survivor rebounds cleanly back to its OWN winning side (Left OR Right!) with power-up surge!
            const p = Math.min(
              1,
              this.battlePhaseElapsed /
                Math.max(0.05, this.battleTiming.aftermathDur)
            );
            const targetAfter = activeRound?.isFinal
              ? this.tmpImpactPos
              : activeRound?.survivingSide === 'right'
                ? this.tmpRightPad
                : this.tmpLeftPad;
            node.battlePos.lerp(targetAfter, 1 - Math.exp(-7.5 * dt));
            this.tmpOrbitPos.copy(node.battlePos);
            // Radiant power-up pulse right after winning the clash!
            targetScaleMul *= 1.0 + Math.sin(p * Math.PI) * 0.24;
            duelistHaloBoost *= 1.65;
          } else if (this.battleStage === 'done') {
            node.battlePos.lerp(this.tmpImpactPos, 1 - Math.exp(-6.0 * dt));
            this.tmpOrbitPos.copy(node.battlePos);
            targetScaleMul *= 1.25;
          }
        } else {
          // Waiting challenger aligned cleanly in the overhead Battle Gallery Arc
          const slot = queueSlotMap.get(node.username) ?? 0;
          this.computeGallerySlotPos(
            slot,
            Math.max(1, queueTotal),
            this.tmpTargetPos
          );
          // Subtle anticipation bob in the lineup
          this.tmpTargetPos.addScaledVector(
            this.tmpCamUp,
            Math.sin(this.simTime * 2.8 + slot * 0.65) * 0.06
          );
          node.battlePos.lerp(this.tmpTargetPos, 1 - Math.exp(-7.0 * dt));
          this.tmpOrbitPos.copy(node.battlePos);
          targetScaleMul = this.isPortrait ? 1.05 : 0.96;
        }
      }

      // 3. CROWNED CORONATION FORMATION
      if (this.crownedBlend > 0.002 && !isBattle) {
        const isWinner =
          this.winnerUsername !== null &&
          node.username === this.winnerUsername;

        if (isWinner) {
          // Last Ball Standing glides smoothly from center clash straight to Coronation Perch (zero snap!)
          const perchDist = this.isPortrait ? 3.85 : 4.15;
          const perchDrop = this.isPortrait ? -1.4 : -1.42;
          this.tmpCrownedPos
            .copy(this.tmpCamDir)
            .multiplyScalar(-perchDist)
            .addScaledVector(
              this.tmpCamUp,
              perchDrop + Math.sin(this.simTime * 1.9) * 0.1
            );
          if (node.battlePosInitialized) {
            node.battlePos.lerp(this.tmpCrownedPos, 1 - Math.exp(-5.0 * dt));
            this.tmpOrbitPos.copy(node.battlePos);
          } else {
            this.tmpOrbitPos.lerp(this.tmpCrownedPos, this.crownedBlend);
          }
        } else {
          // Eliminated contenders gracefully materialize into a calm celebratory golden ring
          const celAngle = node.celebrationAngle + this.simTime * 0.14;
          const cr = node.celebrationRadius;
          this.tmpCrownedPos
            .set(
              Math.cos(celAngle) * cr,
              Math.sin(celAngle * 2.0) * 0.45,
              Math.sin(celAngle) * cr
            )
            .applyQuaternion(ORBIT_TRACK_QUATS[node.trackIndex]);
          this.tmpOrbitPos.lerp(this.tmpCrownedPos, this.crownedBlend);
        }
      }

      node.worldPos.copy(this.tmpOrbitPos);
      node.group.position.copy(node.worldPos);

      // Spring-in bloom after shooting-star meteor birth
      if (node.birthProgress < 1.0) {
        node.birthProgress = Math.min(1.0, node.birthProgress + dt * 1.85);
      }
      const birthScale =
        node.birthProgress < 1.0
          ? 1 -
            Math.pow(1 - node.birthProgress, 3) +
            Math.sin(node.birthProgress * Math.PI) * 0.35
          : 1.0;

      const isWinner =
        this.winnerUsername !== null && node.username === this.winnerUsername;
      const isLocal =
        (this.localUsername !== null && node.username === this.localUsername) ||
        Boolean(node.entry.isLocalUser);
      const isHovered = node.username === this.hoveredUsername;

      const desiredScale =
        isWinner && isCrowned
          ? 2.85
          : isBattle
            ? targetScaleMul
            : isHovered
              ? 1.42
              : isLocal
                ? 1.24
                : 1.0;

      node.hoverScale = damp(node.hoverScale, desiredScale, 10.5, dt);

      const finalOrbScale = node.baseRadius * node.hoverScale * birthScale;
      node.orbMesh.scale.setScalar(finalOrbScale);

      // Crisp front-facing Profile Ball Monogram Emblem synced seamlessly with orb size
      const avScale = finalOrbScale * 2.42;
      node.avatarSprite.scale.set(avScale, avScale, 1);

      // Halo glow scaling
      const haloMul =
        isWinner && isCrowned
          ? 6.2
          : isDuelLeft || isDuelRight
            ? 4.6 * duelistHaloBoost
            : isHovered
              ? 5.2
              : isLocal
                ? 4.8
                : 3.8 + stageParams.coreHeat * 0.9;
      const haloSize = finalOrbScale * haloMul;
      node.haloSprite.scale.set(haloSize, haloSize, 1);

      // Speed Trails (orbit trails normally, high-energy rush streaks during battle launch!)
      const showLaunchStreak =
        isBattle &&
        (isDuelLeft || isDuelRight) &&
        this.battleStage === 'launch';

      if (showLaunchStreak) {
        node.trailLine.visible = true;
        const pad = isDuelLeft ? this.tmpLeftPad : this.tmpRightPad;
        for (let s = 0; s < TRAIL_SEGMENTS; s++) {
          const frac = s / (TRAIL_SEGMENTS - 1);
          this.tmpTrailPos.copy(node.worldPos).lerp(pad, frac * 0.85);
          node.trailPositions[s * 3] = this.tmpTrailPos.x;
          node.trailPositions[s * 3 + 1] = this.tmpTrailPos.y;
          node.trailPositions[s * 3 + 2] = this.tmpTrailPos.z;
        }
        node.trailGeo.attributes.position.needsUpdate = true;
        node.trailMat.opacity = 0.95;
      } else if (
        node.trailEnabled &&
        !isBattle &&
        this.crownedBlend < 0.85
      ) {
        node.trailLine.visible = true;
        const trailArc =
          (0.16 + this.trailLengthCurrent * 0.72) *
          (0.65 + track.angularSpeed * 1.3);

        for (let s = 0; s < TRAIL_SEGMENTS; s++) {
          const frac = s / (TRAIL_SEGMENTS - 1);
          computeOrbitPoint(
            node.trackIndex,
            node.currentAngle - frac * trailArc,
            this.tmpTrailPos,
            node.radiusJitter,
            node.verticalOffset
          );
          node.trailPositions[s * 3] = this.tmpTrailPos.x;
          node.trailPositions[s * 3 + 1] = this.tmpTrailPos.y;
          node.trailPositions[s * 3 + 2] = this.tmpTrailPos.z;
        }
        node.trailGeo.attributes.position.needsUpdate = true;
        node.trailMat.opacity =
          (0.18 + this.trailLengthCurrent * 0.62) *
          (1 - this.crownedBlend * 0.8);
      } else {
        node.trailLine.visible = false;
      }

      // View-space Z depth for true behind-sun layering around the INFERNO X emblem (renderOrder 10)
      this.tmpViewPos
        .copy(node.worldPos)
        .applyMatrix4(camera.matrixWorldInverse);
      node.lastDepthOrder = this.tmpViewPos.z;
      const inFrontOfSun =
        isBattle ||
        (isCrowned && isWinner) ||
        this.tmpViewPos.z >= this.tmpSunViewPos.z - 0.15;

      const isActiveFighter = isDuelLeft || isDuelRight;
      node.haloSprite.renderOrder = isActiveFighter
        ? 15
        : inFrontOfSun
          ? 12
          : 4;
      node.orbMesh.renderOrder = isActiveFighter
        ? 15
        : inFrontOfSun
          ? 12
          : 5;
      node.avatarSprite.renderOrder = isActiveFighter
        ? 16
        : inFrontOfSun
          ? 13
          : 6;
      node.trailLine.renderOrder = isActiveFighter
        ? 15
        : inFrontOfSun
          ? 12
          : 4;

      // Subtle behind-sun dim for rear Profile Ball avatars so INFERNO X crown shines cleanly
      const avMat = node.avatarSprite.material as THREE.SpriteMaterial;
      const avTargetOpacity =
        isCrowned && !isWinner
          ? 0.48
          : inFrontOfSun
            ? 1.0
            : 0.62;
      avMat.opacity = damp(avMat.opacity, avTargetOpacity, 8.0, dt);

      if (isLocal) localNodeFound = node;
      if (isWinner) winnerNodeFound = node;
      if (
        this.reticleTargetUsername &&
        node.username === this.reticleTargetUsername
      ) {
        reticleNodeFound = node;
      }
    }

    // Step B: Smart Label Density Selection (crisp during orbits, ultra-focused on duelists during battle!)
    let allowedSet: Set<string> | null = null;
    if (isBattle) {
      allowedSet = new Set<string>();
      if (leftKey) allowedSet.add(leftKey);
      if (rightKey) allowedSet.add(rightKey);
      // During alignment (before first duel starts), show top few + local user pills briefly
      if (this.battleStage === 'align') {
        if (this.localUsername) allowedSet.add(this.localUsername);
        const alignLabelCap = this.isPortrait ? 6 : 10;
        for (let k = 0; k < Math.min(alignLabelCap, this.battleLineup.length); k++) {
          allowedSet.add(this.battleLineup[k].username.toLowerCase());
        }
      } else if (
        this.localUsername &&
        !this.eliminatedSet.has(this.localUsername)
      ) {
        allowedSet.add(this.localUsername);
      }
    } else if (needLod) {
      allowedSet = new Set<string>();
      if (this.localUsername) allowedSet.add(this.localUsername);
      if (this.winnerUsername) allowedSet.add(this.winnerUsername);
      if (this.newestUsername) allowedSet.add(this.newestUsername);
      if (this.hoveredUsername) allowedSet.add(this.hoveredUsername);
      if (this.reticleTargetUsername) {
        allowedSet.add(this.reticleTargetUsername);
      }

      const byFront = [...this.orderedPlanets].sort(
        (a, b) => b.lastDepthOrder - a.lastDepthOrder
      );
      for (const p of byFront) {
        if (allowedSet.size >= maxLabels) break;
        allowedSet.add(p.username);
      }
    }

    // Step C: Apply Z-depth scale & crisp battle/foreground positioning to @username pills
    for (let i = 0; i < totalCount; i++) {
      const node = this.orderedPlanets[i];
      if (!node.group.visible) {
        node.labelSprite.visible = false;
        continue;
      }

      const isDuelist =
        isBattle &&
        (node.username === leftKey || node.username === rightKey);
      const isCrownHero =
        node.username === this.winnerUsername && isCrowned;
      const isSpecial =
        isDuelist ||
        isCrownHero ||
        node.username === this.localUsername ||
        node.username === this.hoveredUsername ||
        node.username === this.reticleTargetUsername;

      const visible =
        !node.birthPending && (!allowedSet || allowedSet.has(node.username));
      node.labelSprite.visible = visible;
      if (!visible) continue;

      this.tmpViewPos
        .copy(node.worldPos)
        .applyMatrix4(camera.matrixWorldInverse);
      const relZ = this.tmpViewPos.z - this.tmpSunViewPos.z;
      const xyFromSun = Math.hypot(
        this.tmpViewPos.x - this.tmpSunViewPos.x,
        this.tmpViewPos.y - this.tmpSunViewPos.y
      );

      const isFinal10 = this.stage === 'final10';

      let targetOpacity = 1.0;
      if (isFinal10) {
        // Softly fade orbiting @username pills during final 10s so monumental 10..1 digits stay crystal clear!
        targetOpacity = isSpecial ? 0.24 : 0.14;
      } else if (!isBattle && relZ < -0.25) {
        const behindFactor = THREE.MathUtils.clamp(-relZ / 5.5, 0, 1);
        const silhouetteMask = THREE.MathUtils.clamp(
          1 - (xyFromSun - 1.55) / 1.9,
          0,
          1
        );
        targetOpacity = THREE.MathUtils.lerp(
          0.78 - behindFactor * 0.34,
          0.16,
          silhouetteMask
        );
      }

      if (isCrowned && !isCrownHero) {
        targetOpacity *= 0.42;
      }
      if (isSpecial && !isFinal10) {
        targetOpacity = Math.max(targetOpacity, 0.96);
      }

      const lMat = node.labelSprite.material as THREE.SpriteMaterial;
      lMat.opacity = damp(lMat.opacity, targetOpacity, 10.0, dt);

      const depthBoost = isBattle
        ? 1.0
        : THREE.MathUtils.clamp(1.0 + relZ * 0.032, 0.78, 1.18);
      const pillBoost = isCrownHero
        ? 1.5
        : isDuelist
          ? this.isPortrait
            ? 0.92
            : 1.2
          : node.username === this.hoveredUsername
            ? 1.24
            : node.username === this.localUsername
              ? 1.14
              : 1.0;

      let pillH = basePillH * depthBoost * pillBoost;
      let pillW = pillH * node.labelAspect;
      // Guarantee zero viewport edge clipping & zero center-pill collision on narrow 390px portrait!
      if (isDuelist && this.isPortrait && pillW > 2.8) {
        const clampRatio = 2.8 / pillW;
        pillW = 2.8;
        pillH *= clampRatio;
      }
      node.labelSprite.scale.set(pillW, pillH, 1);

      // Place duelist @username pills cleanly BELOW their big Profile Ball so they never clash visually!
      const orbR = node.orbMesh.scale.y;
      if (isDuelist) {
        node.labelSprite.position.y = -(orbR * 1.18 + pillH * 0.62 + 0.14);
      } else {
        node.labelSprite.position.y = orbR * 1.12 + pillH * 0.58 + 0.14;
      }

      node.labelSprite.renderOrder =
        isDuelist || isCrownHero
          ? 18
          : isSpecial && relZ >= -0.2
            ? 16
            : relZ >= -0.15
              ? 15
              : 7;
    }

    // Step D: Local User Crown-Gold Double Ring & Glowing Beacon
    if (localNodeFound && localNodeFound.group.visible) {
      this.localMarkerGroup.visible = true;
      this.localMarkerGroup.position.copy(localNodeFound.worldPos);
      const localScaleFactor =
        localNodeFound.orbMesh.scale.x / Math.max(0.15, localNodeFound.baseRadius);
      this.localMarkerGroup.scale.setScalar(
        THREE.MathUtils.clamp(localScaleFactor * 0.85, 0.85, 2.2)
      );
      this.localRingA.rotation.z += dt * 1.45 * motionScale;
      this.localRingB.rotation.y -= dt * 1.15 * motionScale;
      const pulse = 1.0 + Math.sin(this.simTime * 4.2) * 0.12;
      this.localBeacon.scale.setScalar(1.45 * pulse);
    } else {
      this.localMarkerGroup.visible = false;
    }

    // Step E: Winner Coronation Radiant Double Ring & Halo
    if (winnerNodeFound && this.crownedBlend > 0.05 && !isBattle) {
      this.winnerMarkerGroup.visible = true;
      this.winnerMarkerGroup.position.copy(winnerNodeFound.worldPos);
      this.winnerMarkerGroup.scale.setScalar(0.55 + this.crownedBlend * 0.68);
      this.winnerRingA.rotation.z += dt * 1.3 * motionScale;
      this.winnerRingB.rotation.y -= dt * 0.95 * motionScale;
      const winPulse = 1.0 + Math.sin(this.simTime * 3.4) * 0.14;
      this.winnerBeacon.scale.setScalar(3.2 * winPulse);
    } else {
      this.winnerMarkerGroup.visible = false;
    }

    // Step F: Animated Golden Targeting Reticle (focusUsername)
    if (this.reticleRemaining > 0 && reticleNodeFound && reticleNodeFound.group.visible) {
      this.reticleRemaining = Math.max(0, this.reticleRemaining - dt);
      const fadeIn = Math.min(1, (3.5 - this.reticleRemaining) / 0.28);
      const fadeOut = Math.min(1, this.reticleRemaining / 0.55);
      const opacity = Math.min(fadeIn, fadeOut);

      this.reticleMesh.visible = opacity > 0.01;
      this.reticleMesh.position.copy(reticleNodeFound.worldPos);
      this.tmpQuat.copy(camera.quaternion);
      this.reticleMesh.quaternion.copy(this.tmpQuat);
      const retScale = (1.28 + (1 - fadeIn) * 0.9) * distScale;
      this.reticleMesh.scale.setScalar(retScale);
      this.reticleMat.uniforms.uTime.value = this.simTime;
      this.reticleMat.uniforms.uOpacity.value = opacity;
    } else {
      this.reticleMesh.visible = false;
      this.reticleMat.uniforms.uOpacity.value = 0;
      if (this.reticleRemaining <= 0) {
        this.reticleTargetUsername = null;
      }
    }
  }

  public dispose(): void {
    for (let i = 0; i < this.trackLines.length; i++) {
      this.trackLines[i].geometry.dispose();
      this.trackMats[i].dispose();
    }
    this.sharedSphereGeo.dispose();
    for (const mat of this.planetPaletteMats) {
      mat.dispose();
    }
    this.highlightPlanetMat.dispose();

    for (const node of this.planets.values()) {
      this.destroyPlanetNode(node);
    }
    this.planets.clear();
    this.orderedPlanets = [];

    for (const m of this.ambientMotes) {
      (m.sprite.material as THREE.SpriteMaterial).dispose();
    }
    (this.placeholderSprite.material as THREE.SpriteMaterial).dispose();

    this.localRingA.geometry.dispose();
    (this.localRingA.material as THREE.Material).dispose();
    this.localRingB.geometry.dispose();
    (this.localRingB.material as THREE.Material).dispose();
    (this.localBeacon.material as THREE.Material).dispose();

    this.winnerRingA.geometry.dispose();
    (this.winnerRingA.material as THREE.Material).dispose();
    this.winnerRingB.geometry.dispose();
    (this.winnerRingB.material as THREE.Material).dispose();
    (this.winnerBeacon.material as THREE.Material).dispose();

    this.reticleMesh.geometry.dispose();
    this.reticleMat.dispose();
  }
}
