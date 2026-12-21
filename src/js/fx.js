// Visual effects helpers: night environment, filmic colour grade, flashlight rig
// (round cookie + volumetric shaft) and lightning weather.
import * as THREE from 'three';
import { makeFlashlightCookie, makeGlowTexture } from './textures.js';

/** Pre-filtered night environment: cold sky + moon + a faint warm bounce. Gives wood, tile and metal real reflections. */
export function createEnvironment(renderer) {
  try {
    const pm = new THREE.PMREMGenerator(renderer);
    const es = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(12, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir);
          vec3 top = vec3(0.030, 0.048, 0.095);
          vec3 hor = vec3(0.10, 0.14, 0.23);
          vec3 bot = vec3(0.050, 0.034, 0.022);
          vec3 col = d.y > 0.0 ? mix(hor, top, pow(d.y, 0.6)) : mix(hor, bot, pow(-d.y, 0.5));
          col += vec3(0.55, 0.68, 1.0) * pow(max(dot(d, normalize(vec3(-0.45, 0.55, -0.6))), 0.0), 22.0) * 1.8;
          col += vec3(1.0, 0.55, 0.25) * pow(max(dot(d, normalize(vec3(0.75, -0.15, 0.35))), 0.0), 5.0) * 0.25;
          gl_FragColor = vec4(col, 1.0);
        }`,
    }));
    es.add(sky);
    const tex = pm.fromScene(es, 0.04).texture;
    sky.geometry.dispose(); sky.material.dispose();
    pm.dispose();
    return tex;
  } catch (e) { return null; }
}

/** Filmic split-tone grade: teal shadows, warm highlights, grain, vignette, chromatic aberration and the fear pulse. */
export const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFear: { value: 0 }, uSat: { value: 1.0 }, uVig: { value: 0.62 }, uGrain: { value: 0.0 }, uAb: { value: 0.9 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uFear, uSat, uVig, uGrain, uAb; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5; float r2 = dot(c, c);
      float ab = (uAb * 0.0014 + uFear * 0.0045) * (0.3 + r2 * 5.0);
      vec2 off = c * ab;
      float pr = texture2D(tDiffuse, vUv + off).r;
      float pg = texture2D(tDiffuse, vUv).g;
      float pb = texture2D(tDiffuse, vUv - off).b;
      vec3 col = vec3(pr, pg, pb);
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      // filmic split tone: cold teal shadows, warm candle highlights (like modern horror films)
      col = mix(vec3(l), col, uSat * 0.9);
      col *= mix(vec3(0.84, 0.94, 1.09), vec3(1.07, 1.0, 0.90), smoothstep(0.04, 0.72, l));
      // gentle S-curve for depth
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);
      // slightly lifted, blue-tinted blacks
      col = col * 0.985 + vec3(0.008, 0.011, 0.018);
      // film grain; stronger in shadows
      float g = hash(vUv * vec2(1920.0, 1080.0) + fract(uTime * 1.7) * 71.3) - 0.5;
      col += g * uGrain * (1.2 - 0.75 * clamp(l, 0.0, 1.0));
      // vignette
      float vig = smoothstep(0.95, 0.22, sqrt(r2));
      col *= mix(1.0 - uVig, 1.0, vig);
      // red pulse creeping in from the edges when the Shadow is close
      float pulse = 0.65 + 0.35 * sin(uTime * 6.0 + r2 * 14.0);
      col = mix(col, vec3(col.r * 1.35 + 0.07, col.g * 0.32, col.b * 0.3), uFear * pulse * (1.0 - vig) * 0.85);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

/**
 * Flashlight rig attached to the camera:
 * - SpotLight with a round cookie (soft white pool, bright hot spot) and physical falloff.
 * - Additive volumetric light shaft.
 * - Small dark torch body in the lower right corner + lens halo.
 */
export function buildTorchRig(camera, tier, shadowSize = 512) {
  const spot = new THREE.SpotLight(0xffe8c8, 0, 26, 0.43, 0.9, 2.0);
  spot.position.set(0, -0.12, 0.0);
  spot.map = makeFlashlightCookie();
  spot.castShadow = true;
  spot.shadow.mapSize.set(shadowSize, shadowSize);
  spot.shadow.camera.near = 0.18; spot.shadow.camera.far = 26;
  spot.shadow.bias = -0.0015; spot.shadow.normalBias = 0.03; spot.shadow.radius = 2.2;
  const target = new THREE.Object3D();
  target.position.set(0, -0.22, -6);
  camera.add(spot); camera.add(target);
  spot.target = target;

  // small dark torch body in the lower right corner, like Outlast / Alien Isolation
  const body = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.32, metalness: 0.85, envMapIntensity: 0.9 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.2, 12), shellMat);
  handle.rotation.x = Math.PI / 2; body.add(handle);
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.028, 0.055, 16), shellMat);
  bezel.rotation.x = Math.PI / 2; bezel.position.z = -0.12; body.add(bezel);
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xfff0d2, transparent: true, opacity: 0, toneMapped: false, fog: false });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.032, 18), lensMat);
  lens.position.z = -0.149; lens.rotation.y = Math.PI; body.add(lens);
  body.position.set(0.19, -0.2, -0.36); body.rotation.set(0.05, -0.07, 0);
  camera.add(body);

  // lens halo
  const glowMat = new THREE.SpriteMaterial({ map: makeGlowTexture(), color: 0xffe3b8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false, toneMapped: false });
  const lensGlow = new THREE.Sprite(glowMat);
  lensGlow.scale.set(0.34, 0.34, 1); lensGlow.position.set(0.185, -0.2, -0.52); lensGlow.renderOrder = 7;
  camera.add(lensGlow);

  return { light: spot, base: 95, target, beam: null, beamMat: null, body, lens, lensMat, lensGlow, glowMat, cookie: spot.map };
}

/** Apply the current torch level (0..1+) to the light and its effects. The extra effects only show when tier.beam is set. */
export function applyTorchFx(torch, tier, level) {
  if (!torch || !torch.light) return;
  const lv = Math.max(0, level);
  torch.light.intensity = torch.base * lv;
  const on = tier && tier.beam ? 1 : 0;
  if (torch.beamMat) torch.beamMat.opacity = 0.2 * lv * on;
  if (torch.glowMat) torch.glowMat.opacity = 0.5 * lv * on;
  if (torch.lensMat) torch.lensMat.opacity = 0.95 * lv * on;
}

/**
 * Lightning outside the windows. Every 16-40 s a cold flash brightens the sky, the glass
 * and every moonlit corner for about half a second (two-flicker strike), with thunder.
 */
export function createWeather(getWorld, getAudio) {
  let lightningT = 0, next = 12 + Math.random() * 14, value = 0;
  function update(dt, force = false) {
    next -= dt;
    if (next <= 0 || force) {
      next = 16 + Math.random() * 24;
      lightningT = 0.62;
      const a = getAudio(); if (a && a.ready) a.thunder();
    }
    let k = 0;
    if (lightningT > 0) {
      lightningT -= dt;
      const t = 1 - Math.max(0, lightningT) / 0.62;
      k = (Math.sin(t * Math.PI * 7) > -0.25 ? 0.85 : 0.16) * Math.sin(Math.min(1, t * 1.1) * Math.PI);
    }
    value = k;
    const world = getWorld();
    if (world && world.moon) {
      world.moon.intensity = 0.8 * (1 + k * 11);
      world.hemi.intensity = 1.5 * (1 + k * 2.4);
      if (world.M) {
        if (world.M.glass) world.M.glass.emissiveIntensity = 0.55 + k * 5.5;
        if (world.M.windowGlow) world.M.windowGlow.opacity = 0.34 + k * 0.85;
      }
    }
  }
  return { update, get value() { return value; }, get active() { return lightningT > 0; } };
}
