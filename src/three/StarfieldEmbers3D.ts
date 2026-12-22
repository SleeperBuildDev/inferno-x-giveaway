import * as THREE from 'three';
import type { StageVisualParams } from './types';

const NEBULA_VERTEX = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NEBULA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uHeat;
  varying vec3 vWorldDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec3(0.31, -0.17, 0.23);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 d = normalize(vWorldDir);
    // Pure obsidian depth (#050507 -> #090B12)
    float horizon = 1.0 - abs(d.y);
    vec3 deepObsidian = vec3(0.0196, 0.0196, 0.0275);
    vec3 midVoid = vec3(0.0353, 0.0431, 0.0706);
    vec3 col = mix(deepObsidian, midVoid, pow(horizon, 2.2) * 0.85);

    // Subtle cosmic golden dust ribbon along diagonal ~38 deg slash plane
    float band = exp(-pow((d.y - d.x * 0.42) * 3.1, 2.0));
    float n = fbm(d * 3.4 + vec3(uTime * 0.012, -uTime * 0.008, 0.0));
    float dust = band * smoothstep(0.38, 0.85, n);

    vec3 goldDust = mix(vec3(0.28, 0.17, 0.03), vec3(0.55, 0.25, 0.04), uHeat);
    col += goldDust * dust * (0.24 + uHeat * 0.22);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const STAR_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aColorMix;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uWarp;

  varying float vTwinkle;
  varying float vColorMix;

  void main() {
    vec3 pos = position;
    // Gentle rotational drift + subtle forward warp rush during hyperdrive/final10
    float spin = uTime * (0.012 + uWarp * 0.045);
    float cs = cos(spin);
    float sn = sin(spin);
    pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float twinkle = 0.62 + 0.38 * sin(uTime * (1.2 + aPhase * 1.6) + aPhase * 6.2831);
    vTwinkle = twinkle * (1.0 + uWarp * 0.35);
    vColorMix = aColorMix;

    float distScale = 240.0 / max(-mvPos.z, 6.0);
    gl_PointSize = clamp(aSize * distScale * uPixelRatio * (1.0 + uWarp * 0.28), 1.2, 16.0);
  }
`;

const STAR_FRAGMENT = /* glsl */ `
  varying float vTwinkle;
  varying float vColorMix;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 28.0);
    float halo = smoothstep(0.5, 0.0, d) * 0.45;
    float alpha = (core + halo) * vTwinkle;

    vec3 coolWhite = vec3(0.95, 0.97, 1.0);
    vec3 champagne = vec3(1.0, 0.93, 0.72);
    vec3 infernoGold = vec3(1.0, 0.86, 0.18);

    vec3 col = vColorMix < 0.6
      ? mix(coolWhite, champagne, vColorMix / 0.6)
      : mix(champagne, infernoGold, (vColorMix - 0.6) / 0.4);

    gl_FragColor = vec4(col, alpha * 0.88);
  }
`;

const EMBER_VERTEX = /* glsl */ `
  attribute float aSeed;
  attribute float aRadius;
  attribute float aAngle;
  attribute float aSize;
  attribute float aHeightSpan;

  uniform float uTime;
  uniform float uEmberSpeed;
  uniform float uBrightness;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vHeat;

  void main() {
    float cycle = fract(aSeed + uTime * (0.045 + aSeed * 0.03) * uEmberSpeed);
    float y = (cycle - 0.42) * aHeightSpan;

    // Spiral upward gently around the INFERNO X core
    float theta = aAngle + cycle * 2.1 + uTime * 0.14;
    float radialBreath = aRadius * (0.72 + cycle * 0.65) + sin(cycle * 9.0 + aSeed * 12.0) * 0.25;

    vec3 pos = vec3(
      cos(theta) * radialBreath,
      y,
      sin(theta) * radialBreath
    );

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float fadeIn = smoothstep(0.0, 0.16, cycle);
    float fadeOut = 1.0 - smoothstep(0.68, 1.0, cycle);
    float flicker = 0.72 + 0.28 * sin(uTime * 7.5 + aSeed * 43.0);

    vAlpha = fadeIn * fadeOut * flicker * uBrightness;
    vHeat = fract(aSeed * 3.17);

    float distScale = 195.0 / max(-mvPos.z, 5.0);
    gl_PointSize = clamp(aSize * distScale * uPixelRatio * (0.75 + 0.45 * (1.0 - cycle)), 1.5, 22.0);
  }
`;

const EMBER_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  varying float vHeat;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 24.0);
    float aura = smoothstep(0.5, 0.0, d) * 0.55;

    vec3 hotGold = vec3(1.0, 0.90, 0.18);
    vec3 moltenAmber = vec3(1.0, 0.68, 0.04);
    vec3 solarOrange = vec3(1.0, 0.42, 0.02);

    vec3 baseCol = vHeat < 0.5
      ? mix(hotGold, moltenAmber, vHeat * 2.0)
      : mix(moltenAmber, solarOrange, (vHeat - 0.5) * 2.0);

    vec3 col = mix(baseCol, vec3(1.0, 0.98, 0.88), core * 0.65);
    gl_FragColor = vec4(col, (core + aura) * vAlpha * 0.85);
  }
`;

/**
 * Renders the obsidian cosmic nebula backdrop, parallax twinkling starfield,
 * and continuous rising golden solar embers.
 */
export class StarfieldEmbers3D {
  public readonly group = new THREE.Group();

  private readonly nebulaMesh: THREE.Mesh;
  private readonly nebulaMat: THREE.ShaderMaterial;

  private readonly starsPoints: THREE.Points;
  private readonly starsMat: THREE.ShaderMaterial;

  private readonly embersPoints: THREE.Points;
  private readonly embersMat: THREE.ShaderMaterial;

  private simTime = 0;

  constructor(isCompactMobile: boolean, pixelRatio: number) {
    this.group.name = 'StarfieldEmbers3D';

    // 1. Deep Obsidian Cosmic Backdrop Dome
    const nebulaGeo = new THREE.SphereGeometry(92, 24, 18);
    this.nebulaMat = new THREE.ShaderMaterial({
      vertexShader: NEBULA_VERTEX,
      fragmentShader: NEBULA_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uHeat: { value: 0.12 },
      },
    });
    this.nebulaMesh = new THREE.Mesh(nebulaGeo, this.nebulaMat);
    this.nebulaMesh.renderOrder = -10;
    this.group.add(this.nebulaMesh);

    // 2. Parallax 3D Twinkling Starfield
    const starCount = isCompactMobile ? 640 : 1050;
    const starPositions = new Float32Array(starCount * 3);
    const starSizes = new Float32Array(starCount);
    const starPhases = new Float32Array(starCount);
    const starColorMix = new Float32Array(starCount);

    for (let i = 0; i < starCount; i++) {
      // Uniform spherical shell distribution (r = 26..78)
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = 26 + Math.pow(Math.random(), 0.75) * 54;

      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      starSizes[i] = 0.25 + Math.pow(Math.random(), 2.2) * 1.15;
      starPhases[i] = Math.random();
      starColorMix[i] = Math.random();
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
    starGeo.setAttribute(
      'aColorMix',
      new THREE.BufferAttribute(starColorMix, 1)
    );

    this.starsMat = new THREE.ShaderMaterial({
      vertexShader: STAR_VERTEX,
      fragmentShader: STAR_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uWarp: { value: 0 },
      },
    });
    this.starsPoints = new THREE.Points(starGeo, this.starsMat);
    this.starsPoints.frustumCulled = false;
    this.starsPoints.renderOrder = 0;
    this.group.add(this.starsPoints);

    // 3. Rising Molten Golden Embers around the Inferno X Core
    const emberCount = isCompactMobile ? 160 : 250;
    const emberPos = new Float32Array(emberCount * 3); // dummy bound attribute
    const emberSeeds = new Float32Array(emberCount);
    const emberRadii = new Float32Array(emberCount);
    const emberAngles = new Float32Array(emberCount);
    const emberSizes = new Float32Array(emberCount);
    const emberHeights = new Float32Array(emberCount);

    for (let i = 0; i < emberCount; i++) {
      emberPos[i * 3] = 0;
      emberPos[i * 3 + 1] = 0;
      emberPos[i * 3 + 2] = 0;

      emberSeeds[i] = Math.random();
      emberRadii[i] = 1.2 + Math.pow(Math.random(), 1.3) * 6.8;
      emberAngles[i] = Math.random() * Math.PI * 2;
      emberSizes[i] = 0.35 + Math.pow(Math.random(), 1.7) * 1.25;
      emberHeights[i] = 9.0 + Math.random() * 11.0;
    }

    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    emberGeo.setAttribute('aSeed', new THREE.BufferAttribute(emberSeeds, 1));
    emberGeo.setAttribute('aRadius', new THREE.BufferAttribute(emberRadii, 1));
    emberGeo.setAttribute('aAngle', new THREE.BufferAttribute(emberAngles, 1));
    emberGeo.setAttribute('aSize', new THREE.BufferAttribute(emberSizes, 1));
    emberGeo.setAttribute(
      'aHeightSpan',
      new THREE.BufferAttribute(emberHeights, 1)
    );

    this.embersMat = new THREE.ShaderMaterial({
      vertexShader: EMBER_VERTEX,
      fragmentShader: EMBER_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uEmberSpeed: { value: 1.0 },
        uBrightness: { value: 0.78 },
        uPixelRatio: { value: pixelRatio },
      },
    });
    this.embersPoints = new THREE.Points(emberGeo, this.embersMat);
    this.embersPoints.frustumCulled = false;
    this.embersPoints.renderOrder = 3;
    this.group.add(this.embersPoints);
  }

  public setPixelRatio(ratio: number): void {
    this.starsMat.uniforms.uPixelRatio.value = ratio;
    this.embersMat.uniforms.uPixelRatio.value = ratio;
  }

  public update(
    dt: number,
    stageParams: StageVisualParams,
    reducedMotion: boolean
  ): void {
    const motionScale = reducedMotion ? 0.16 : 1.0;
    this.simTime += dt * motionScale;

    this.nebulaMat.uniforms.uTime.value = this.simTime;
    this.nebulaMat.uniforms.uHeat.value = THREE.MathUtils.lerp(
      this.nebulaMat.uniforms.uHeat.value as number,
      stageParams.coreHeat,
      1 - Math.exp(-3.0 * dt)
    );

    this.starsMat.uniforms.uTime.value = this.simTime;
    this.starsMat.uniforms.uWarp.value = THREE.MathUtils.lerp(
      this.starsMat.uniforms.uWarp.value as number,
      reducedMotion ? 0 : stageParams.starWarp,
      1 - Math.exp(-3.5 * dt)
    );

    this.embersMat.uniforms.uTime.value = this.simTime;
    this.embersMat.uniforms.uEmberSpeed.value = THREE.MathUtils.lerp(
      this.embersMat.uniforms.uEmberSpeed.value as number,
      reducedMotion ? 0.45 : stageParams.emberSpeed,
      1 - Math.exp(-3.0 * dt)
    );
    this.embersMat.uniforms.uBrightness.value = THREE.MathUtils.lerp(
      this.embersMat.uniforms.uBrightness.value as number,
      stageParams.emberBrightness,
      1 - Math.exp(-3.5 * dt)
    );
  }

  public dispose(): void {
    this.nebulaMesh.geometry.dispose();
    this.nebulaMat.dispose();
    this.starsPoints.geometry.dispose();
    this.starsMat.dispose();
    this.embersPoints.geometry.dispose();
    this.embersMat.dispose();
  }
}
