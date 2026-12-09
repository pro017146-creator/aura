// Window light: the blinds shadow + dust, drawn on a transparent canvas above the whole page.
import * as THREE from 'three';

// Screen-space blinds. Returns 1 in a lit slit, 0 in shadow. Shared by shadows and dust.
const MASK = /* glsl */ `
uniform vec2 uRes;
uniform float uAngle, uOffset, uSpacing, uDuty, uSoft, uOpen;
uniform vec2 uWin;
float lightMask(vec2 fc) {
  vec2 p = (fc - 0.5 * uRes) / uRes.y;
  vec2 d = p - uWin;
  float c = cos(uAngle), s = sin(uAngle);
  vec2 q = vec2(c * d.x - s * d.y, s * d.x + c * d.y);
  // projected from an oblique window: slits widen and soften away from it
  float spread = 1.0 + max(q.x + 0.9, 0.0) * 0.32;
  float f = fract((q.y / spread + uOffset) / uSpacing);
  float duty = uDuty * uOpen;
  float soft = min(uSoft * spread * spread, duty * 0.49 + 1e-4);
  float slit = smoothstep(0.0, soft, f) * (1.0 - smoothstep(duty - soft, duty, f));
  // the window's patch of light, with soft edges that blur further from the frame
  float win = smoothstep(-0.78, -0.5, q.x) * (1.0 - smoothstep(0.62, 1.0, q.x))
            * smoothstep(-0.5, -0.34, q.y) * (1.0 - smoothstep(0.26, 0.44, q.y));
  float mullion = smoothstep(0.008, 0.03 * spread, abs(q.x - 0.12));
  return slit * win * mullion;
}`;

export function createLight(canvas, dpr) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true });
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);

  const u = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uAngle: { value: -0.42 },
    uOffset: { value: 0 },
    uSpacing: { value: 0.058 },
    uDuty: { value: 0.62 },
    uSoft: { value: 0.006 },
    uOpen: { value: 0 },
    uWin: { value: new THREE.Vector2(-0.2, 0.05) },
    uStrength: { value: 0.2 },
    uShadow: { value: new THREE.Color('#4a4038') },
    uTime: { value: 0 },
    uDpr: { value: dpr },
  };

  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `${MASK}
        uniform float uStrength; uniform vec3 uShadow;
        void main(){
          vec2 p = gl_FragCoord.xy / uRes - 0.5;
          float room = 0.45 + 0.55 * smoothstep(0.25, 0.75, length(p * vec2(1.0, 1.3)));
          float a = (1.0 - lightMask(gl_FragCoord.xy)) * uStrength * (0.7 + 0.5 * room);
          gl_FragColor = vec4(uShadow * a, a);
        }`,
    }),
  );
  quad.frustumCulled = false;
  scene.add(quad);

  // Dust: only glints where an air-borne slit crosses it (the beam sits off the wall pattern by depth)
  const N = 260;
  const pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos.set([THREE.MathUtils.randFloat(-4, 4), THREE.MathUtils.randFloat(0.1, 3.6), THREE.MathUtils.randFloat(1.8, 5)], i * 3);
    seed[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const dust = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float seed; uniform float uTime, uDpr; varying float vSeed; varying vec2 vBeam;
      void main(){
        vSeed = seed;
        vec3 p = position;
        float t = uTime * (0.05 + seed * 0.07);
        p += vec3(sin(t + seed * 40.0) * 0.35, sin(t * 0.7 + seed * 17.0) * 0.25 - mod(uTime * 0.015 * (0.5 + seed), 1.0) * 0.4, cos(t + seed * 9.0) * 0.3);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (1.2 + seed * 2.6) * uDpr * (6.0 / -mv.z);
        vBeam = vec2(-1.0, 0.6) * (p.z - 0.0) * 40.0 * uDpr; // beam shift with depth, in px
      }`,
    fragmentShader: `${MASK}
      uniform float uTime; varying float vSeed; varying vec2 vBeam;
      void main(){
        float r = length(gl_PointCoord - 0.5);
        float disc = smoothstep(0.5, 0.0, r);
        float tw = 0.55 + 0.45 * sin(uTime * (0.8 + vSeed * 2.0) + vSeed * 30.0);
        float a = disc * tw * lightMask(gl_FragCoord.xy + vBeam) * uOpen;
        gl_FragColor = vec4(vec3(1.0, 0.9, 0.75) * a * 0.9, 0.0);
      }`,
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  return {
    u,
    resize(w, h) {
      renderer.setSize(w, h, false);
      renderer.getDrawingBufferSize(u.uRes.value);
    },
    render(camera, t) {
      u.uTime.value = t;
      renderer.render(scene, camera);
    },
  };
}
