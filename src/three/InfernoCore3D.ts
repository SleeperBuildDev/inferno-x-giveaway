import * as THREE from 'three';
import { damp, type StageVisualParams } from './types';

const CORONA_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CORONA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uPulse;
  uniform float uHeat;
  uniform float uFlash;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.04 + vec2(0.17, -0.23);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);

    // Swirling volumetric plasma turbulence
    vec2 polarA = vec2(cos(angle + uTime * 0.22), sin(angle + uTime * 0.22)) * (r * 3.1 + 0.5);
    vec2 polarB = vec2(cos(angle - uTime * 0.16), sin(angle - uTime * 0.16)) * (r * 4.6);
    float plasma = fbm(polarA + vec2(uTime * 0.18, -uTime * 0.14));
    float detail = fbm(polarB - vec2(uTime * 0.25, uTime * 0.19));

    // Radial solar flare spikes rotating slowly around the emblem
    float raysA = pow(0.5 + 0.5 * sin(angle * 7.0 + uTime * 0.55 + plasma * 2.2), 3.0);
    float raysB = pow(0.5 + 0.5 * sin(angle * 13.0 - uTime * 0.42 + detail * 2.6), 4.0);
    float diagonalSlash = pow(max(0.0, 1.0 - abs(p.y - p.x * 0.78) * 3.2), 3.0) * smoothstep(0.95, 0.12, r);
    float flares = (raysA * 0.65 + raysB * 0.45) * smoothstep(0.98, 0.16, r) * smoothstep(0.05, 0.34, r);

    // Core halo + crescent aura ring matching INFERNO X circular mark
    float breath = 1.0 + uPulse + uFlash * 0.55;
    float coreGlow = exp(-r * r * 5.2) * (0.85 + plasma * 0.38);
    float crescentRing = exp(-pow((r - 0.35) * 8.5, 2.0)) * (0.48 + 0.52 * detail);
    float outerCorona = pow(max(0.0, 1.0 - r), 2.35) * (0.52 + 0.68 * plasma);

    float energy = (coreGlow * 0.95 + crescentRing * 0.58 + outerCorona * 0.62 + flares * 0.44 + diagonalSlash * 0.28) * breath * uIntensity;

    // Inferno X Color Ramp: Solar Orange -> Molten Amber -> Electric Gold -> Titanium Core
    vec3 solarOrange = vec3(1.0, 0.42, 0.0);
    vec3 moltenAmber = vec3(1.0, 0.72, 0.0);
    vec3 infernoGold = vec3(1.0, 0.882, 0.102);
    vec3 titanium = vec3(1.0, 0.98, 0.90);

    vec3 col = mix(solarOrange, moltenAmber, smoothstep(0.10, 0.48, energy));
    col = mix(col, infernoGold, smoothstep(0.38, 0.92, energy + uHeat * 0.15));
    col = mix(col, titanium, smoothstep(0.95, 1.85, energy + uFlash * 0.7));

    float edgeFade = smoothstep(1.0, 0.58, r);
    float alpha = clamp(energy * edgeFade * 0.78, 0.0, 1.0);

    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

const EMBLEM_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const EMBLEM_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uSheenPhase;
  uniform float uPulse;
  uniform float uFlash;
  uniform float uHeat;
  uniform float uOpaqueFallback;
  varying vec2 vUv;

  void main() {
    vec4 tex = texture2D(uMap, vUv);

    // Preserve studio PNG alpha cleanly; smoothly key pure black only on JPG fallback
    float lum = max(tex.r, max(tex.g, tex.b));
    float fallbackAlpha = smoothstep(0.012, 0.08, lum);
    float alpha = mix(tex.a, fallbackAlpha, uOpaqueFallback);
    if (alpha < 0.015) discard;

    // Identify golden logo pixels (crown, slashed ring, X) vs crisp titanium white "INFERNO"
    float isGold = smoothstep(0.14, 0.45, tex.r - tex.b);
    vec3 baseColor = tex.rgb;

    // Preserve electric INFERNO gold richness in linear space
    vec3 linearInfernoGold = vec3(1.0, 0.755, 0.010);
    baseColor = mix(baseColor, max(baseColor, linearInfernoGold * lum * 1.04), isGold * 0.35);

    // Diagonal sweeping metallic light sheen matching the ~39 deg INFERNO X slash angle
    float diag = vUv.x * 0.78 + vUv.y * 0.62;
    float sweepCenter = mix(-0.35, 1.75, uSheenPhase);
    float sheenBand = exp(-pow((diag - sweepCenter) * 11.5, 2.0));
    float sheenThin = exp(-pow((diag - sweepCenter - 0.04) * 28.0, 2.0));

    vec3 sheenColor = mix(vec3(1.0, 0.96, 0.80), vec3(1.0, 0.85, 0.14), isGold * 0.55);
    vec3 color = baseColor;
    color += sheenColor * (sheenBand * 0.45 + sheenThin * 0.52);

    // Alive solar heartbeat glow & flash impulse
    float heartBoost = 1.0 + uPulse * 0.32 + uHeat * 0.12 + uFlash * 0.45;
    color *= heartBoost;

    // Molten rim warmth on golden areas during hyperdrive/final10
    color += vec3(1.0, 0.56, 0.03) * isGold * (uHeat * 0.16 + uFlash * 0.28);

    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

const SLASH_RING_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SLASH_RING_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uIntensity;
  uniform float uMode; // 0 = double crescent slash, 1 = precision hairline ticks, 2 = orbital energy arc
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float angle = atan(p.y, p.x); // -PI..PI
    float normAngle = fract((angle / 6.2831853) + 0.5);

    // Ring radial profile centered at r = 0.88
    float thickness = uMode < 0.5 ? 0.022 : (uMode < 1.5 ? 0.011 : 0.014);
    float radialCore = exp(-pow((r - 0.88) / thickness, 2.0));
    float radialGlow = exp(-pow((r - 0.88) / (thickness * 4.2), 2.0)) * 0.38;

    float arcMask = 1.0;
    if (uMode < 0.5) {
      // Twin tapered crescent slashes matching the INFERNO X circular emblem
      float a = fract(normAngle * 2.0 + uTime * 0.08);
      float lead = smoothstep(0.06, 0.26, a);
      float tail = 1.0 - smoothstep(0.62, 0.90, a);
      float tipSpark = exp(-pow((a - 0.25) * 18.0, 2.0)) * 1.4;
      arcMask = lead * tail + tipSpark * 0.65;
    } else if (uMode < 1.5) {
      // Precision hairline segments + glowing scanner node
      float ticks = smoothstep(0.25, 0.75, sin(angle * 36.0) * 0.5 + 0.5);
      float baseLine = 0.32 + 0.68 * ticks;
      float pulse = exp(-pow((fract(normAngle - uTime * 0.16) - 0.5) * 10.0, 2.0)) * 1.3;
      arcMask = baseLine * 0.55 + pulse;
    } else {
      // Triple orbital plasma arcs
      float a = fract(normAngle * 3.0 - uTime * 0.12);
      arcMask = smoothstep(0.05, 0.24, a) * (1.0 - smoothstep(0.54, 0.78, a));
    }

    float intensity = (radialCore + radialGlow) * arcMask * uOpacity * uIntensity;
    if (intensity < 0.004) discard;

    vec3 col = mix(uColorB, uColorA, clamp(radialCore * 1.15, 0.0, 1.0));
    col += vec3(1.0, 0.98, 0.88) * radialCore * arcMask * 0.25;

    gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
  }
`;

/**
 * Living animated looping INFERNO X Solar Core:
 * - Volumetric plasma corona shader with rotating solar flares
 * - Floating alpha-transparent INFERNO X emblem with diagonal metallic sheen
 * - 3 concentric 3D gyroscopic slashed energy rings echoing the logo geometry
 */
export class InfernoCore3D {
  public readonly group = new THREE.Group();

  private readonly billboardGroup = new THREE.Group();
  private readonly emblemPivot = new THREE.Group();
  private readonly ringsGroup = new THREE.Group();

  private readonly coronaMesh: THREE.Mesh;
  private readonly coronaMat: THREE.ShaderMaterial;

  private readonly emblemMesh: THREE.Mesh;
  private readonly emblemMat: THREE.ShaderMaterial;
  private logoTexture: THREE.Texture | null = null;
  private fallbackTexture: THREE.CanvasTexture;

  private readonly ringMeshes: THREE.Mesh[] = [];
  private readonly ringMats: THREE.ShaderMaterial[] = [];

  private simTime = 0;
  private sheenTimer = 1.4;
  private flashValue = 0;
  private currentIntensity = 0.92;
  private currentHeat = 0.12;
  private currentRingSpeed = 0.45;
  private baseScale = 1.0;
  private isDisposed = false;

  private readonly tempQuat = new THREE.Quaternion();
  private readonly gyroEuler = new THREE.Euler();
  private readonly gyroQuat = new THREE.Quaternion();

  constructor(maxAnisotropy: number) {
    this.group.name = 'InfernoCore3D';
    this.group.add(this.ringsGroup);
    this.group.add(this.billboardGroup);
    this.billboardGroup.add(this.emblemPivot);

    // 1. Volumetric Golden Plasma Corona behind the emblem
    const coronaGeo = new THREE.PlaneGeometry(7.8, 7.8, 1, 1);
    this.coronaMat = new THREE.ShaderMaterial({
      vertexShader: CORONA_VERTEX,
      fragmentShader: CORONA_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.92 },
        uPulse: { value: 0 },
        uHeat: { value: 0.12 },
        uFlash: { value: 0 },
      },
    });
    this.coronaMesh = new THREE.Mesh(coronaGeo, this.coronaMat);
    this.coronaMesh.position.z = -0.22;
    this.coronaMesh.renderOrder = 2;
    this.billboardGroup.add(this.coronaMesh);

    // 2. Fallback Canvas Emblem (used only until PNG finishes loading or on offline error)
    this.fallbackTexture = this.createFallbackEmblemTexture();

    const emblemGeo = new THREE.PlaneGeometry(4.85, 4.85, 1, 1);
    this.emblemMat = new THREE.ShaderMaterial({
      vertexShader: EMBLEM_VERTEX,
      fragmentShader: EMBLEM_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: this.fallbackTexture },
        uTime: { value: 0 },
        uSheenPhase: { value: 0 },
        uPulse: { value: 0 },
        uFlash: { value: 0 },
        uHeat: { value: 0.12 },
        uOpaqueFallback: { value: 0.0 },
      },
    });
    this.emblemMesh = new THREE.Mesh(emblemGeo, this.emblemMat);
    this.emblemMesh.position.z = 0.08;
    this.emblemMesh.renderOrder = 10;
    this.emblemPivot.add(this.emblemMesh);

    // Load the official INFERNO X transparent PNG (with JPG fallback keyed cleanly in shader)
    this.loadLogoTexture(maxAnisotropy);

    // 3. Concentric 3D Gyroscopic Slashed Energy Rings
    const ringConfigs = [
      {
        size: 4.35,
        mode: 0.0,
        opacity: 0.92,
        rot: new THREE.Euler(0.18, 0.12, -0.35),
        colorA: new THREE.Color(0xffe11a),
        colorB: new THREE.Color(0xffb800),
      },
      {
        size: 5.3,
        mode: 1.0,
        opacity: 0.56,
        rot: new THREE.Euler(0.78, -0.32, 0.25),
        colorA: new THREE.Color(0xfff1a6),
        colorB: new THREE.Color(0xffb800),
      },
      {
        size: 6.15,
        mode: 2.0,
        opacity: 0.44,
        rot: new THREE.Euler(-0.56, 0.44, 0.62),
        colorA: new THREE.Color(0xffe11a),
        colorB: new THREE.Color(0xff6b00),
      },
    ];

    for (const cfg of ringConfigs) {
      const geo = new THREE.PlaneGeometry(cfg.size, cfg.size, 1, 1);
      const mat = new THREE.ShaderMaterial({
        vertexShader: SLASH_RING_VERTEX,
        fragmentShader: SLASH_RING_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: cfg.opacity },
          uIntensity: { value: 1.0 },
          uMode: { value: cfg.mode },
          uColorA: { value: cfg.colorA },
          uColorB: { value: cfg.colorB },
        },
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.copy(cfg.rot);
      mesh.renderOrder = 3;
      this.ringsGroup.add(mesh);
      this.ringMeshes.push(mesh);
      this.ringMats.push(mat);
    }
  }

  private loadLogoTexture(maxAnisotropy: number): void {
    const loader = new THREE.TextureLoader();
    const baseUrl = import.meta.env.BASE_URL ?? '/';
    const pngUrl = `${baseUrl}assets/inferno-x-logo.png`;
    const jpgUrl = `${baseUrl}assets/inferno-x-logo.jpg`;

    const applyTexture = (tex: THREE.Texture, isOpaqueFallback: boolean) => {
      if (this.isDisposed) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(maxAnisotropy, 8);
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;

      if (this.logoTexture) {
        this.logoTexture.dispose();
      }
      this.logoTexture = tex;
      this.emblemMat.uniforms.uMap.value = tex;
      this.emblemMat.uniforms.uOpaqueFallback.value = isOpaqueFallback
        ? 1.0
        : 0.0;
    };

    loader.load(
      pngUrl,
      (tex) => applyTexture(tex, false),
      undefined,
      () => {
        // Fallback to JPG — shader smoothly keys out pure obsidian black
        loader.load(jpgUrl, (tex) => applyTexture(tex, true));
      }
    );
  }

  private createFallbackEmblemTexture(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, size, size);
      // Slashed gold crescent ring
      ctx.strokeStyle = '#FFE11A';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(256, 256, 136, -Math.PI * 0.72, -Math.PI * 0.16);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(256, 256, 136, Math.PI * 0.25, Math.PI * 0.85);
      ctx.stroke();

      // Bold INFERNO X text fallback
      ctx.font = 'italic 700 66px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('INFERNO', 210, 260);
      ctx.fillStyle = '#FFE11A';
      ctx.font = 'italic 800 108px "Chakra Petch", sans-serif';
      ctx.fillText('X', 392, 262);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Adjust overall emblem scale slightly for narrow portrait mobile vs widescreen desktop.
   */
  public setResponsiveScale(isPortrait: boolean): void {
    this.baseScale = isPortrait ? 1.05 : 1.0;
  }

  /**
   * Trigger an instantaneous golden solar flare flash (meteor impact, final10 pulse, supernova).
   */
  public triggerFlash(strength = 0.85): void {
    this.flashValue = Math.min(1.6, Math.max(this.flashValue, strength));
    // Also trigger a gleaming sweep across the emblem if it isn't currently mid-sweep
    if (this.sheenTimer > 1.2) {
      this.sheenTimer = 0.0;
    }
  }

  public update(
    dt: number,
    camera: THREE.Camera,
    stageParams: StageVisualParams,
    reducedMotion: boolean
  ): void {
    const motionScale = reducedMotion ? 0.18 : 1.0;
    this.simTime += dt * motionScale;

    // Smoothly interpolate stage parameters
    this.currentIntensity = damp(
      this.currentIntensity,
      stageParams.coronaIntensity,
      3.5,
      dt
    );
    this.currentHeat = damp(this.currentHeat, stageParams.coreHeat, 3.0, dt);
    this.currentRingSpeed = damp(
      this.currentRingSpeed,
      stageParams.ringShimmerSpeed,
      3.5,
      dt
    );

    // Decay transient core flash smoothly
    this.flashValue = damp(this.flashValue, 0, 4.6, dt);

    // Solar heartbeat pulse
    const heartbeat = reducedMotion
      ? 0.02
      : Math.sin(this.simTime * stageParams.corePulseRate) *
        stageParams.corePulseStrength;

    // Periodic diagonal metallic sheen sweep (~0.95s pass every sheenInterval)
    this.sheenTimer += dt * (reducedMotion ? 0.35 : 1.0);
    const interval = Math.max(1.1, stageParams.sheenInterval);
    if (this.sheenTimer >= interval) {
      this.sheenTimer -= interval;
    }
    const sheenDuration = 0.92;
    const sheenPhase =
      this.sheenTimer < sheenDuration
        ? this.sheenTimer / sheenDuration
        : 1.2; // parked off-edge between sweeps

    // Softly face camera while preserving subtle 3D gyroscopic float
    this.tempQuat.copy(camera.quaternion);
    this.billboardGroup.quaternion.slerp(this.tempQuat, 1 - Math.exp(-10 * dt));

    const floatY = reducedMotion
      ? 0
      : Math.sin(this.simTime * 1.15) * 0.11 + Math.sin(this.simTime * 2.1) * 0.03;
    this.billboardGroup.position.y = floatY;

    if (!reducedMotion) {
      this.gyroEuler.set(
        Math.sin(this.simTime * 0.85) * 0.085,
        Math.cos(this.simTime * 0.62) * 0.11,
        Math.sin(this.simTime * 0.48) * 0.038
      );
      this.gyroQuat.setFromEuler(this.gyroEuler);
      this.emblemPivot.quaternion.copy(this.gyroQuat);
    } else {
      this.emblemPivot.quaternion.identity();
    }

    const scalePulse = this.baseScale * (1.0 + heartbeat * 0.24 + this.flashValue * 0.06);
    this.emblemPivot.scale.setScalar(scalePulse);
    this.coronaMesh.scale.setScalar(
      this.baseScale * (1.0 + heartbeat * 0.42 + this.flashValue * 0.18)
    );

    // Update corona & emblem uniforms
    this.coronaMat.uniforms.uTime.value = this.simTime;
    this.coronaMat.uniforms.uIntensity.value = this.currentIntensity;
    this.coronaMat.uniforms.uPulse.value = heartbeat;
    this.coronaMat.uniforms.uHeat.value = this.currentHeat;
    this.coronaMat.uniforms.uFlash.value = this.flashValue;

    this.emblemMat.uniforms.uTime.value = this.simTime;
    this.emblemMat.uniforms.uSheenPhase.value = sheenPhase;
    this.emblemMat.uniforms.uPulse.value = heartbeat;
    this.emblemMat.uniforms.uFlash.value = this.flashValue;
    this.emblemMat.uniforms.uHeat.value = this.currentHeat;

    // Rotate 3D gyroscopic concentric slashed energy rings in true 3D space
    const rs = dt * this.currentRingSpeed * motionScale;
    if (this.ringMeshes[0]) {
      this.ringMeshes[0].rotation.z += rs * 0.55;
      this.ringMeshes[0].rotation.y += rs * 0.24;
      this.ringMeshes[0].rotation.x =
        0.18 + Math.sin(this.simTime * 0.45) * 0.18;
    }
    if (this.ringMeshes[1]) {
      this.ringMeshes[1].rotation.z -= rs * 0.36;
      this.ringMeshes[1].rotation.x += rs * 0.18;
    }
    if (this.ringMeshes[2]) {
      this.ringMeshes[2].rotation.z += rs * 0.26;
      this.ringMeshes[2].rotation.y -= rs * 0.31;
    }

    const ringScale = this.baseScale * (1.0 + this.flashValue * 0.08);
    this.ringsGroup.scale.setScalar(ringScale);
    for (const mat of this.ringMats) {
      mat.uniforms.uTime.value = this.simTime;
      mat.uniforms.uIntensity.value =
        0.85 + this.currentIntensity * 0.35 + this.flashValue * 0.6;
    }
  }

  public dispose(): void {
    this.isDisposed = true;
    this.coronaMesh.geometry.dispose();
    this.coronaMat.dispose();
    this.emblemMesh.geometry.dispose();
    this.emblemMat.dispose();
    this.fallbackTexture.dispose();
    if (this.logoTexture) {
      this.logoTexture.dispose();
      this.logoTexture = null;
    }
    for (let i = 0; i < this.ringMeshes.length; i++) {
      this.ringMeshes[i].geometry.dispose();
      this.ringMats[i].dispose();
    }
  }
}
