import * as THREE from 'three';
import type { SpriteAssets3D } from './SpriteLabels3D';

const SHOCKWAVE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHOCKWAVE_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uStrength;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float ringRadius = mix(0.14, 0.94, uProgress);
    float ringWidth = mix(0.095, 0.032, uProgress);

    float dist = abs(r - ringRadius);
    float leadEdge = exp(-pow(dist / ringWidth, 2.0));
    float innerTrail = smoothstep(ringRadius - ringWidth * 3.8, ringRadius, r) * (1.0 - smoothstep(ringRadius, ringRadius + ringWidth * 0.8, r)) * 0.45;

    float fade = pow(1.0 - uProgress, 1.45) * smoothstep(0.0, 0.08, uProgress);
    float alpha = (leadEdge + innerTrail) * fade * uStrength;
    if (alpha < 0.005) discard;

    vec3 col = mix(uColor, vec3(1.0, 0.99, 0.92), leadEdge * 0.72);
    gl_FragColor = vec4(col * alpha, clamp(alpha, 0.0, 1.0));
  }
`;

const SUPERNOVA_VERTEX = /* glsl */ `
  attribute vec3 aVelocity;
  attribute float aDelay;
  attribute float aSize;
  attribute float aColorMix;
  attribute float aSpin;

  uniform float uBurstTime;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vColorMix;
  varying float vHot;

  void main() {
    float t = max(0.0, uBurstTime - aDelay);

    if (uBurstTime < 0.0 || t <= 0.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vColorMix = aColorMix;
      vHot = 0.0;
      return;
    }

    float drag = 1.0 - exp(-t * 1.45);
    vec3 pos = aVelocity * (drag * 2.85 + t * 0.22);

    float swirl = aSpin * t * 0.65;
    float cs = cos(swirl);
    float sn = sin(swirl);
    pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;
    pos.y += t * t * 0.08;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float life = clamp(t / 4.8, 0.0, 1.0);
    float flashIn = smoothstep(0.0, 0.08, t);
    float fadeOut = pow(1.0 - life, 1.85);
    float sparkle = 0.72 + 0.28 * sin(t * 18.0 + aSpin * 25.0);

    vAlpha = flashIn * fadeOut * sparkle;
    vColorMix = aColorMix;
    vHot = exp(-t * 2.6);

    float distScale = 230.0 / max(-mvPos.z, 4.0);
    gl_PointSize = clamp(aSize * distScale * uPixelRatio * (1.25 - life * 0.55), 1.5, 28.0);
  }
`;

const SUPERNOVA_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  varying float vColorMix;
  varying float vHot;

  void main() {
    if (vAlpha <= 0.005) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 26.0);
    float halo = smoothstep(0.5, 0.0, d) * 0.55;

    vec3 infernoGold = vec3(1.0, 0.882, 0.102);
    vec3 moltenAmber = vec3(1.0, 0.72, 0.0);
    vec3 solarOrange = vec3(1.0, 0.42, 0.0);
    vec3 titanium = vec3(1.0, 0.98, 0.92);

    vec3 baseCol = vColorMix < 0.45
      ? mix(titanium, infernoGold, vColorMix / 0.45)
      : (vColorMix < 0.8
        ? mix(infernoGold, moltenAmber, (vColorMix - 0.45) / 0.35)
        : mix(moltenAmber, solarOrange, (vColorMix - 0.8) / 0.2));

    vec3 col = mix(baseCol, titanium, clamp(vHot * 0.75 + core * 0.5, 0.0, 1.0));
    float a = (core + halo) * vAlpha;
    gl_FragColor = vec4(col * a, clamp(a, 0.0, 1.0));
  }
`;

const CLASH_SPARK_VERTEX = /* glsl */ `
  attribute vec3 aVelocity;
  attribute float aSize;
  attribute float aSeed;

  uniform float uElapsed;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vSeed;

  void main() {
    if (uElapsed < 0.0 || uElapsed > 0.95) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vSeed = aSeed;
      return;
    }

    float t = uElapsed;
    float drag = 1.0 - exp(-t * 4.2);
    vec3 pos = aVelocity * (drag * 1.45 + t * 0.25);
    pos.y -= t * t * 1.4;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float life = clamp(t / 0.88, 0.0, 1.0);
    vAlpha = pow(1.0 - life, 1.55) * (0.75 + 0.25 * sin(t * 36.0 + aSeed * 19.0));
    vSeed = aSeed;

    float distScale = 210.0 / max(-mvPos.z, 3.0);
    gl_PointSize = clamp(aSize * distScale * uPixelRatio * (1.15 - life * 0.65), 1.6, 22.0);
  }
`;

const CLASH_SPARK_FRAGMENT = /* glsl */ `
  uniform vec3 uAccentColor;
  varying float vAlpha;
  varying float vSeed;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 28.0);
    float halo = smoothstep(0.5, 0.0, d) * 0.52;

    vec3 gold = vec3(1.0, 0.88, 0.12);
    vec3 col = vSeed < 0.55 ? gold : mix(gold, uAccentColor, 0.68);
    col = mix(col, vec3(1.0, 0.99, 0.92), core * 0.72);

    float a = (core + halo) * vAlpha;
    gl_FragColor = vec4(col * a, clamp(a, 0.0, 1.0));
  }
`;

interface ShockwaveSlot {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  active: boolean;
  elapsed: number;
  duration: number;
  maxScale: number;
}

interface MeteorSlot {
  active: boolean;
  elapsed: number;
  duration: number;
  username: string;
  p0: THREE.Vector3;
  p1: THREE.Vector3;
  p2: THREE.Vector3;
  p3: THREE.Vector3;
  headSprite: THREE.Sprite;
  trailLine: THREE.Line;
  trailPositions: Float32Array;
  trailGeo: THREE.BufferGeometry;
  trailMat: THREE.LineBasicMaterial;
  onImpact?: (username: string) => void;
}

interface ShardParticle {
  active: boolean;
  age: number;
  maxAge: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  baseScale: THREE.Vector3;
  startColor: THREE.Color;
  endColor: THREE.Color;
}

interface ImpactFlashSlot {
  active: boolean;
  elapsed: number;
  duration: number;
  maxScale: number;
  sprite: THREE.Sprite;
}

interface SparkBurstSlot {
  active: boolean;
  elapsed: number;
  points: THREE.Points;
  mat: THREE.ShaderMaterial;
}

const METEOR_TRAIL_SEGMENTS = 18;
const MAX_SHARD_INSTANCES = 280;

/**
 * Handles all cinematic event-driven VFX:
 * - Expanding 3D golden shockwave ring pool (meteor joins, final10 ticks, ball clashes, coronation)
 * - Shooting-star meteor join arcs into the Inferno X core
 * - 3D Crystalline Ball-Shatter InstancedMesh (48–84 tumbling ember/gold shards per clash!)
 * - Blazing Impact Flash + GPU Electric Clash Sparks
 * - 840–1040 GPU-particle Golden Supernova burst on winner coronation
 */
export class SupernovaFX3D {
  public readonly group = new THREE.Group();

  private readonly shockwaves: ShockwaveSlot[] = [];
  private readonly meteors: MeteorSlot[] = [];

  // 3D Ball Shatter Instanced Shards (1 single draw call for all active shatters!)
  private readonly shardMesh: THREE.InstancedMesh;
  private readonly shards: ShardParticle[] = [];
  private shardCursor = 0;
  private readonly shardDummy = new THREE.Object3D();
  private readonly shardColorTmp = new THREE.Color();

  // Impact Star-Flash Sprite Pool (3 slots)
  private readonly impactFlashes: ImpactFlashSlot[] = [];

  // GPU Clash Spark Bursts (4 concurrent slots x 64 sparks)
  private readonly sparkBursts: SparkBurstSlot[] = [];
  private sparkCursor = 0;

  // Golden Supernova GPU Particle Burst
  private readonly supernovaPoints: THREE.Points;
  private readonly supernovaMat: THREE.ShaderMaterial;
  private supernovaActive = false;
  private supernovaElapsed = -1;

  private readonly tempPos = new THREE.Vector3();
  private readonly tempPrev = new THREE.Vector3();

  constructor(
    assets: SpriteAssets3D,
    isCompactMobile: boolean,
    pixelRatio: number
  ) {
    this.group.name = 'SupernovaFX3D';

    // 1. Expanding 3D Shockwave Ring Pool (10 slots for rapid clashes + countdown beats)
    const shockGeo = new THREE.PlaneGeometry(2.0, 2.0, 1, 1);
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: SHOCKWAVE_VERTEX,
        fragmentShader: SHOCKWAVE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uProgress: { value: 0 },
          uStrength: { value: 1.0 },
          uColor: { value: new THREE.Color(0xffe11a) },
        },
      });
      const mesh = new THREE.Mesh(shockGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 16;
      this.group.add(mesh);

      this.shockwaves.push({
        mesh,
        mat,
        active: false,
        elapsed: 0,
        duration: 1.0,
        maxScale: 10,
      });
    }

    // 2. Shooting-Star Meteor Pool (4 concurrent meteors)
    for (let i = 0; i < 4; i++) {
      const headMat = new THREE.SpriteMaterial({
        map: assets.beaconTexture,
        color: 0xffe866,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const headSprite = new THREE.Sprite(headMat);
      headSprite.visible = false;
      headSprite.scale.set(1.4, 1.4, 1);
      headSprite.renderOrder = 14;
      this.group.add(headSprite);

      const trailPositions = new Float32Array(METEOR_TRAIL_SEGMENTS * 3);
      const trailColors = new Float32Array(METEOR_TRAIL_SEGMENTS * 3);
      for (let s = 0; s < METEOR_TRAIL_SEGMENTS; s++) {
        const f = 1 - s / (METEOR_TRAIL_SEGMENTS - 1);
        trailColors[s * 3] = 1.0;
        trailColors[s * 3 + 1] = 0.42 + f * 0.54;
        trailColors[s * 3 + 2] = f * f * 0.72;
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
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      trailLine.visible = false;
      trailLine.frustumCulled = false;
      trailLine.renderOrder = 14;
      this.group.add(trailLine);

      this.meteors.push({
        active: false,
        elapsed: 0,
        duration: 0.78,
        username: '',
        p0: new THREE.Vector3(),
        p1: new THREE.Vector3(),
        p2: new THREE.Vector3(),
        p3: new THREE.Vector3(),
        headSprite,
        trailLine,
        trailPositions,
        trailGeo,
        trailMat,
      });
    }

    // 3. 3D Crystalline Ember Shatter Shards (InstancedMesh — 1 GPU draw call!)
    const shardGeo = new THREE.OctahedronGeometry(0.11, 0);
    const shardMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shardMesh = new THREE.InstancedMesh(
      shardGeo,
      shardMat,
      MAX_SHARD_INSTANCES
    );
    this.shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shardMesh.frustumCulled = false;
    this.shardMesh.renderOrder = 17;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const initCol = new THREE.Color(0xffe11a);
    for (let i = 0; i < MAX_SHARD_INSTANCES; i++) {
      this.shardMesh.setMatrixAt(i, zeroMat);
      this.shardMesh.setColorAt(i, initCol);
      this.shards.push({
        active: false,
        age: 0,
        maxAge: 1,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        baseScale: new THREE.Vector3(1, 1, 1),
        startColor: new THREE.Color(0xffffff),
        endColor: new THREE.Color(0xff6b00),
      });
    }
    this.shardMesh.instanceMatrix.needsUpdate = true;
    if (this.shardMesh.instanceColor) {
      this.shardMesh.instanceColor.needsUpdate = true;
    }
    this.group.add(this.shardMesh);

    // 4. Impact Star-Flash Sprite Pool (3 slots)
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.SpriteMaterial({
        map: assets.beaconTexture,
        color: 0xfff5ba,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 19;
      this.group.add(sprite);
      this.impactFlashes.push({
        active: false,
        elapsed: 0,
        duration: 0.28,
        maxScale: 4.0,
        sprite,
      });
    }

    // 5. GPU Clash Impact Spark Bursts (4 slots x 68 sparks)
    const sparksPerBurst = isCompactMobile ? 52 : 72;
    for (let b = 0; b < 4; b++) {
      const sPos = new Float32Array(sparksPerBurst * 3);
      const sVel = new Float32Array(sparksPerBurst * 3);
      const sSize = new Float32Array(sparksPerBurst);
      const sSeed = new Float32Array(sparksPerBurst);

      for (let i = 0; i < sparksPerBurst; i++) {
        const theta = Math.random() * Math.PI * 2;
        const u = Math.random();
        const phi = Math.acos(2 * u - 1);
        const speed = 2.4 + Math.pow(Math.random(), 0.7) * 5.6;
        sVel[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
        sVel[i * 3 + 1] = Math.cos(phi) * speed;
        sVel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
        sSize[i] = 0.35 + Math.random() * 0.95;
        sSeed[i] = Math.random();
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
      geo.setAttribute('aVelocity', new THREE.BufferAttribute(sVel, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
      geo.setAttribute('aSeed', new THREE.BufferAttribute(sSeed, 1));

      const mat = new THREE.ShaderMaterial({
        vertexShader: CLASH_SPARK_VERTEX,
        fragmentShader: CLASH_SPARK_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uElapsed: { value: -1 },
          uPixelRatio: { value: pixelRatio },
          uAccentColor: { value: new THREE.Color(0xffe11a) },
        },
      });
      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      points.renderOrder = 18;
      this.group.add(points);

      this.sparkBursts.push({
        active: false,
        elapsed: -1,
        points,
        mat,
      });
    }

    // 6. Golden Supernova GPU Particle Burst (840–1040 particles)
    const count = isCompactMobile ? 840 : 1040;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const delays = new Float32Array(count);
    const sizes = new Float32Array(count);
    const colorMix = new Float32Array(count);
    const spins = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const isEquatorial = i % 3 === 0;
      const theta = Math.random() * Math.PI * 2;
      let vx: number;
      let vy: number;
      let vz: number;

      if (isEquatorial) {
        const speed = 2.6 + Math.random() * 4.4;
        vx = Math.cos(theta) * speed;
        vy = (Math.random() - 0.5) * 1.4;
        vz = Math.sin(theta) * speed;
      } else {
        const u = Math.random();
        const phi = Math.acos(2 * u - 1);
        const speed = 1.6 + Math.pow(Math.random(), 0.72) * 5.2;
        vx = Math.sin(phi) * Math.cos(theta) * speed;
        vy = Math.cos(phi) * speed;
        vz = Math.sin(phi) * Math.sin(theta) * speed;
      }

      velocities[i * 3] = vx;
      velocities[i * 3 + 1] = vy;
      velocities[i * 3 + 2] = vz;
      delays[i] = Math.random() * 0.14;
      sizes[i] = 0.45 + Math.pow(Math.random(), 1.6) * 1.65;
      colorMix[i] = Math.random();
      spins[i] = (Math.random() - 0.5) * 2.2;
    }

    const supernovaGeo = new THREE.BufferGeometry();
    supernovaGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(positions, 3)
    );
    supernovaGeo.setAttribute(
      'aVelocity',
      new THREE.BufferAttribute(velocities, 3)
    );
    supernovaGeo.setAttribute('aDelay', new THREE.BufferAttribute(delays, 1));
    supernovaGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    supernovaGeo.setAttribute(
      'aColorMix',
      new THREE.BufferAttribute(colorMix, 1)
    );
    supernovaGeo.setAttribute('aSpin', new THREE.BufferAttribute(spins, 1));

    this.supernovaMat = new THREE.ShaderMaterial({
      vertexShader: SUPERNOVA_VERTEX,
      fragmentShader: SUPERNOVA_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uBurstTime: { value: -1 },
        uPixelRatio: { value: pixelRatio },
      },
    });
    this.supernovaPoints = new THREE.Points(supernovaGeo, this.supernovaMat);
    this.supernovaPoints.frustumCulled = false;
    this.supernovaPoints.renderOrder = 18;
    this.group.add(this.supernovaPoints);
  }

  public setPixelRatio(ratio: number): void {
    this.supernovaMat.uniforms.uPixelRatio.value = ratio;
    for (const burst of this.sparkBursts) {
      burst.mat.uniforms.uPixelRatio.value = ratio;
    }
  }

  /**
   * Emit an expanding 3D golden shockwave ring from origin or a custom collision point.
   */
  public emitShockwave(options?: {
    position?: THREE.Vector3;
    quaternion?: THREE.Quaternion;
    maxScale?: number;
    duration?: number;
    strength?: number;
    tiltX?: number;
    tiltZ?: number;
    color?: number;
  }): void {
    const slot =
      this.shockwaves.find((s) => !s.active) ?? this.shockwaves[0];
    slot.active = true;
    slot.elapsed = 0;
    slot.duration = options?.duration ?? 1.0;
    slot.maxScale = options?.maxScale ?? 9.5;
    slot.mat.uniforms.uProgress.value = 0;
    slot.mat.uniforms.uStrength.value = options?.strength ?? 1.0;
    slot.mat.uniforms.uColor.value.setHex(options?.color ?? 0xffe11a);

    if (options?.position) {
      slot.mesh.position.copy(options.position);
    } else {
      slot.mesh.position.set(0, 0, 0);
    }

    if (options?.quaternion) {
      slot.mesh.quaternion.copy(options.quaternion);
    } else {
      slot.mesh.rotation.set(
        options?.tiltX ?? 0.32 + (Math.random() - 0.5) * 0.4,
        (Math.random() - 0.5) * 0.4,
        options?.tiltZ ?? (Math.random() - 0.5) * 0.5
      );
    }
    slot.mesh.scale.setScalar(0.5);
    slot.mesh.visible = true;
  }

  /**
   * Shatter an eliminated fighter ball into 48–84 tumbling 3D glowing shards +
   * blazing star-flash + impact shockwave + electric sparks!
   */
  public triggerBallShatter(
    impactPos: THREE.Vector3,
    loserColorHex: number,
    cameraQuat: THREE.Quaternion,
    isFinal: boolean
  ): void {
    const shardCount = isFinal ? 84 : 48;
    const baseSpeed = isFinal ? 7.4 : 5.4;

    for (let i = 0; i < shardCount; i++) {
      const shard = this.shards[this.shardCursor];
      this.shardCursor = (this.shardCursor + 1) % MAX_SHARD_INSTANCES;

      const theta = Math.random() * Math.PI * 2;
      const u = Math.random();
      const phi = Math.acos(2 * u - 1);
      const speed = baseSpeed * (0.45 + Math.pow(Math.random(), 0.75) * 0.95);

      shard.active = true;
      shard.age = 0;
      shard.maxAge = (isFinal ? 1.25 : 0.85) + Math.random() * 0.38;
      shard.pos.copy(impactPos);
      shard.vel.set(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed + 0.8,
        Math.sin(phi) * Math.sin(theta) * speed
      );
      shard.rot.set(
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2
      );
      shard.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      // Elongated crystalline glass/ember splinters
      const s = (isFinal ? 1.35 : 1.0) * (0.55 + Math.random() * 1.05);
      shard.baseScale.set(s * 0.55, s * 1.45, s * 0.45);

      // Mix golden inferno shards & loser's fighter jewel shards
      const isGoldShard = i % 2 === 0;
      shard.startColor.setHex(isGoldShard ? 0xfff8cc : 0xffffff);
      shard.endColor.setHex(isGoldShard ? 0xff9500 : loserColorHex);
    }

    // Blazing collision star-flash right at impact point
    const flash =
      this.impactFlashes.find((f) => !f.active) ?? this.impactFlashes[0];
    flash.active = true;
    flash.elapsed = 0;
    flash.duration = isFinal ? 0.48 : 0.28;
    flash.maxScale = isFinal ? 6.6 : 4.2;
    flash.sprite.position.copy(impactPos);
    flash.sprite.scale.setScalar(0.8);
    (flash.sprite.material as THREE.SpriteMaterial).opacity = 1.0;
    flash.sprite.visible = true;

    // GPU electric clash sparks
    const spark = this.sparkBursts[this.sparkCursor];
    this.sparkCursor = (this.sparkCursor + 1) % this.sparkBursts.length;
    spark.active = true;
    spark.elapsed = 0;
    spark.points.position.copy(impactPos);
    spark.mat.uniforms.uElapsed.value = 0;
    spark.mat.uniforms.uAccentColor.value.setHex(loserColorHex);

    // Camera-facing golden impact shockwave ring directly at collision!
    this.emitShockwave({
      position: impactPos,
      quaternion: cameraQuat,
      maxScale: isFinal ? 9.6 : 5.4,
      duration: isFinal ? 0.95 : 0.62,
      strength: isFinal ? 1.4 : 1.05,
      color: isFinal ? 0xffe11a : loserColorHex,
    });
    if (isFinal) {
      this.emitShockwave({
        position: impactPos,
        quaternion: cameraQuat,
        maxScale: 13.5,
        duration: 1.25,
        strength: 1.15,
        color: 0xffffff,
      });
    }
  }

  /**
   * Launch a blazing golden shooting-star meteor from deep space arcing into the core.
   */
  public launchJoinMeteor(
    username: string,
    onImpact?: (username: string) => void
  ): void {
    const slot = this.meteors.find((m) => !m.active) ?? this.meteors[0];
    if (slot.active) {
      slot.onImpact?.(slot.username);
    }
    slot.active = true;
    slot.elapsed = 0;
    slot.duration = 0.72;
    slot.username = username;
    slot.onImpact = onImpact;

    const angle = Math.random() * Math.PI * 2;
    const startR = 13.5 + Math.random() * 3.5;
    slot.p0.set(
      Math.cos(angle) * startR,
      4.5 + Math.random() * 4.5,
      Math.sin(angle) * startR * 0.6 + 3.0
    );

    const tangentAngle = angle + 0.9;
    slot.p1.set(
      Math.cos(tangentAngle) * 7.2,
      2.6,
      Math.sin(tangentAngle) * 5.6 + 2.0
    );
    slot.p2.set(
      Math.cos(tangentAngle + 0.7) * 2.4,
      0.7,
      Math.sin(tangentAngle + 0.7) * 2.2
    );
    slot.p3.set(0, 0, 0);

    for (let i = 0; i < METEOR_TRAIL_SEGMENTS; i++) {
      slot.trailPositions[i * 3] = slot.p0.x;
      slot.trailPositions[i * 3 + 1] = slot.p0.y;
      slot.trailPositions[i * 3 + 2] = slot.p0.z;
    }
    slot.trailGeo.attributes.position.needsUpdate = true;
    slot.headSprite.position.copy(slot.p0);
    slot.headSprite.visible = true;
    slot.trailLine.visible = true;
  }

  /**
   * Detonate the 840–1040 particle GPU Golden Supernova + triple staggered shockwaves!
   */
  public triggerSupernova(): void {
    this.supernovaActive = true;
    this.supernovaElapsed = 0;
    this.supernovaMat.uniforms.uBurstTime.value = 0;

    this.emitShockwave({
      maxScale: 14.5,
      duration: 1.35,
      strength: 1.35,
      tiltX: 0.25,
      tiltZ: -0.22,
      color: 0xffe11a,
    });
    this.emitShockwave({
      maxScale: 12.2,
      duration: 1.15,
      strength: 1.1,
      tiltX: 1.15,
      tiltZ: 0.35,
      color: 0xfff5c0,
    });
    this.emitShockwave({
      maxScale: 16.5,
      duration: 1.65,
      strength: 0.9,
      tiltX: -0.42,
      tiltZ: 0.48,
      color: 0xffb800,
    });
  }

  public resetSupernova(): void {
    this.supernovaActive = false;
    this.supernovaElapsed = -1;
    this.supernovaMat.uniforms.uBurstTime.value = -1;
  }

  private evalCubicBezier(
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    t: number,
    out: THREE.Vector3
  ): THREE.Vector3 {
    const u = 1 - t;
    const tt = t * t;
    const uu = u * u;
    const uuu = uu * u;
    const ttt = tt * t;

    out.set(
      uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
      uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
      uuu * p0.z + 3 * uu * t * p1.z + 3 * u * tt * p2.z + ttt * p3.z
    );
    return out;
  }

  public update(dt: number, reducedMotion: boolean): void {
    // 1. Update shockwaves
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.elapsed += dt;
      const p = Math.min(1, sw.elapsed / sw.duration);
      const eased = 1 - Math.pow(1 - p, 2.3);
      sw.mat.uniforms.uProgress.value = eased;
      sw.mesh.scale.setScalar(0.6 + eased * sw.maxScale);
      if (p >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
      }
    }

    // 2. Update active shooting-star meteors
    for (const m of this.meteors) {
      if (!m.active) continue;
      m.elapsed += dt * (reducedMotion ? 1.8 : 1.0);
      const rawT = Math.min(1, m.elapsed / m.duration);
      const t = rawT * rawT * (1.8 - 0.8 * rawT);

      this.evalCubicBezier(m.p0, m.p1, m.p2, m.p3, t, this.tempPos);
      m.headSprite.position.copy(this.tempPos);
      const headScale = 1.15 + Math.sin(rawT * Math.PI) * 0.95;
      m.headSprite.scale.set(headScale, headScale, 1);

      const trailSpan = 0.24;
      for (let s = 0; s < METEOR_TRAIL_SEGMENTS; s++) {
        const sampleT = Math.max(
          0,
          t - (s / (METEOR_TRAIL_SEGMENTS - 1)) * trailSpan
        );
        this.evalCubicBezier(m.p0, m.p1, m.p2, m.p3, sampleT, this.tempPrev);
        m.trailPositions[s * 3] = this.tempPrev.x;
        m.trailPositions[s * 3 + 1] = this.tempPrev.y;
        m.trailPositions[s * 3 + 2] = this.tempPrev.z;
      }
      m.trailGeo.attributes.position.needsUpdate = true;

      if (rawT >= 1) {
        m.active = false;
        m.headSprite.visible = false;
        m.trailLine.visible = false;
        this.emitShockwave({
          maxScale: 7.8,
          duration: 0.92,
          strength: 1.05,
          color: 0xffe11a,
        });
        m.onImpact?.(m.username);
      }
    }

    // 3. Update 3D Instanced Shatter Shards
    let anyShardDirty = false;
    const dragFactor = Math.exp(-2.1 * dt);
    for (let i = 0; i < MAX_SHARD_INSTANCES; i++) {
      const s = this.shards[i];
      if (!s.active) continue;
      anyShardDirty = true;

      s.age += dt;
      const life = Math.min(1, s.age / s.maxAge);
      if (life >= 1) {
        s.active = false;
        this.shardDummy.position.set(0, 0, 0);
        this.shardDummy.scale.set(0, 0, 0);
        this.shardDummy.updateMatrix();
        this.shardMesh.setMatrixAt(i, this.shardDummy.matrix);
        continue;
      }

      s.vel.multiplyScalar(dragFactor);
      s.vel.y -= 2.4 * dt; // subtle gravity arc
      s.pos.addScaledVector(s.vel, dt);
      s.rot.x += s.rotVel.x * dt;
      s.rot.y += s.rotVel.y * dt;
      s.rot.z += s.rotVel.z * dt;

      const shrink = Math.pow(1 - life, 1.35);
      this.shardDummy.position.copy(s.pos);
      this.shardDummy.rotation.copy(s.rot);
      this.shardDummy.scale.set(
        s.baseScale.x * shrink,
        s.baseScale.y * shrink,
        s.baseScale.z * shrink
      );
      this.shardDummy.updateMatrix();
      this.shardMesh.setMatrixAt(i, this.shardDummy.matrix);

      // Flash bright white-gold on shatter then cool into fighter/ember color
      this.shardColorTmp.copy(s.startColor).lerp(s.endColor, Math.min(1, life * 2.4));
      this.shardMesh.setColorAt(i, this.shardColorTmp);
    }
    if (anyShardDirty) {
      this.shardMesh.instanceMatrix.needsUpdate = true;
      if (this.shardMesh.instanceColor) {
        this.shardMesh.instanceColor.needsUpdate = true;
      }
    }

    // 4. Update Impact Star-Flashes
    for (const f of this.impactFlashes) {
      if (!f.active) continue;
      f.elapsed += dt;
      const p = Math.min(1, f.elapsed / f.duration);
      const scale = 0.8 + Math.sin(p * Math.PI * 0.65) * f.maxScale;
      f.sprite.scale.setScalar(scale);
      (f.sprite.material as THREE.SpriteMaterial).opacity = Math.pow(
        1 - p,
        1.7
      );
      if (p >= 1) {
        f.active = false;
        f.sprite.visible = false;
      }
    }

    // 5. Update GPU Clash Spark Bursts
    for (const b of this.sparkBursts) {
      if (!b.active) continue;
      b.elapsed += dt;
      b.mat.uniforms.uElapsed.value = b.elapsed;
      if (b.elapsed > 0.96) {
        b.active = false;
        b.elapsed = -1;
        b.mat.uniforms.uElapsed.value = -1;
      }
    }

    // 6. Update GPU Supernova Burst
    if (this.supernovaActive) {
      this.supernovaElapsed += dt * (reducedMotion ? 0.65 : 1.0);
      this.supernovaMat.uniforms.uBurstTime.value = this.supernovaElapsed;
      if (this.supernovaElapsed > 5.2) {
        this.supernovaActive = false;
      }
    }
  }

  public dispose(): void {
    if (this.shockwaves.length > 0) {
      this.shockwaves[0].mesh.geometry.dispose();
    }
    for (const sw of this.shockwaves) {
      sw.mat.dispose();
    }
    for (const m of this.meteors) {
      (m.headSprite.material as THREE.SpriteMaterial).dispose();
      m.trailGeo.dispose();
      m.trailMat.dispose();
    }
    this.shardMesh.geometry.dispose();
    (this.shardMesh.material as THREE.Material).dispose();
    for (const f of this.impactFlashes) {
      (f.sprite.material as THREE.SpriteMaterial).dispose();
    }
    for (const b of this.sparkBursts) {
      b.points.geometry.dispose();
      b.mat.dispose();
    }
    this.supernovaPoints.geometry.dispose();
    this.supernovaMat.dispose();
  }
}
