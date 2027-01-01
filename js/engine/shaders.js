// Two lightweight shaders cover the whole scene.
//  - world: baked light in vertex colours, plus a few moving lights
//  - character: chiselled flat-shaded figures with a rim light and glowing eyes
// Both share `U`, so lights and fog are set once per frame.
import * as THREE from '../../lib/three.min.js';

export const MAX_LIGHTS = 4;

export const U = {
  uTime: { value: 0 },
  uFlicker: { value: 1 },
  uFogColor: { value: new THREE.Color(0.012, 0.02, 0.03) },
  uFogDensity: { value: 0.03 },
  uLPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, -99, 0, 1)) },  // xyz, radius
  uLCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
  uMoonDir: { value: new THREE.Vector3(-0.45, 0.78, 0.42).normalize() },
  uMoonCol: { value: new THREE.Color(0.36, 0.5, 0.74) },
};

export const LIGHTS = /* glsl */`
  uniform vec4 uLPos[${MAX_LIGHTS}]; uniform vec3 uLCol[${MAX_LIGHTS}];
  vec3 movingLights(vec3 p, vec3 n) {
    vec3 sum = vec3(0.);
    for (int i = 0; i < ${MAX_LIGHTS}; i++) {
      vec3 d = uLPos[i].xyz - p; float r = uLPos[i].w; float q = dot(d, d) / (r * r);
      float a = max(0., 1. - q); a *= a;
      sum += uLCol[i] * a * (max(dot(n, normalize(d)), 0.) * .75 + .25);
    }
    return sum;
  }`;
export const FOG = /* glsl */`
  uniform vec3 uFogColor; uniform float uFogDensity; uniform float uTime;
  float fogAmount(vec3 p) {
    float d = distance(p, cameraPosition) * uFogDensity;
    float low = exp(-max(p.y, 0.) * 1.5) * .35;
    return 1. - exp(-d * d * (1. + low * 2.));
  }`;

export function worldMaterial(map, extra = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, map: { value: map }, uGloss: { value: extra.gloss || 0 } },
    vertexShader: /* glsl */`
      attribute vec3 aLight; attribute vec3 aTorch;
      varying vec2 vUv; varying vec3 vLight, vTorch, vW, vN;
      uniform float uTime, uFlicker;
      void main() {
        vUv = uv; vLight = aLight;
        float f = .9 + .1 * sin(uTime * 9.1 + position.x * .7 + position.z * .5) * sin(uTime * 5.3 + position.z * .9);
        vTorch = aTorch * f * uFlicker;
        vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform float uGloss;
      varying vec2 vUv; varying vec3 vLight, vTorch, vW, vN;
      ${LIGHTS} ${FOG}
      void main() {
        vec3 a = texture2D(map, vUv).rgb; vec3 n = normalize(vN);
        vec3 L = vLight + vTorch + movingLights(vW, n);
        vec3 c = a * L;
        // Damp stone catches a little of the torchlight.
        if (uGloss > 0.) {
          vec3 v = normalize(cameraPosition - vW);
          float fr = pow(1. - max(dot(v, n), 0.), 4.);
          c += (vTorch * .55 + vLight * .4) * fr * uGloss * (.3 + a.g * 1.6);
        }
        c = mix(c, uFogColor, fogAmount(vW));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    ...extra.params,
  });
}

// Vertex colour alpha is glow. Works for both plain and instanced meshes.
export function characterMaterial(o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      uAmb: { value: new THREE.Vector3(0.3, 0.3, 0.35) },
      uFx: { value: new THREE.Vector4(0, 1, 0, 0) },      // flash, glow, moonlight, fade-to-black
      uTint: { value: new THREE.Color(1, 1, 1) },
      uGlowColor: { value: new THREE.Color(1, 1, 1) },
      uRim: { value: o.rim === undefined ? 0.9 : o.rim },
    },
    defines: o.nearFade ? { NEAR_FADE: 1 } : {},
    side: o.side || THREE.FrontSide,
    vertexShader: /* glsl */`
      attribute vec4 color;
      #ifdef USE_INSTANCING
        attribute vec3 iLight; attribute vec4 iFx; attribute vec3 iTint;
      #endif
      uniform vec3 uAmb, uTint; uniform vec4 uFx;
      varying vec3 vW, vN, vAmb, vTint; varying vec4 vC, vFx;
      void main() {
        vC = color;
        vec4 w = vec4(position, 1.); vec3 n = normal;
        #ifdef USE_INSTANCING
          w = instanceMatrix * w; n = mat3(instanceMatrix) * n; vAmb = iLight; vFx = iFx; vTint = iTint;
        #else
          vAmb = uAmb; vFx = uFx; vTint = uTint;
        #endif
        w = modelMatrix * w; vN = normalize(mat3(modelMatrix) * n); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uMoonDir, uMoonCol, uGlowColor; uniform float uRim;
      varying vec3 vW, vN, vAmb, vTint; varying vec4 vC, vFx;
      ${LIGHTS} ${FOG}
      void main() {
        #ifdef NEAR_FADE
          // Bodies pressed against the camera dissolve so they never block the view.
          float nd = distance(cameraPosition, vW);
          if (nd < 2.3) { vec2 q = floor(mod(gl_FragCoord.xy, 4.)); float b = fract(dot(q, vec2(.25, .5625)) + step(2., mod(q.x + q.y, 4.)) * .125); if (b > smoothstep(.75, 2.3, nd) * .92 + .1) discard; }
        #endif
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
        float up = n.y * .5 + .5;
        vec3 L = vAmb * (.3 + .9 * up) + uMoonCol * max(dot(n, uMoonDir), 0.) * vFx.z * .8 + movingLights(vW, n);
        vec3 c = vC.rgb * vTint * L;
        float rim = pow(1. - max(dot(n, v), 0.), 2.6) * (.3 + .7 * up);
        c += rim * uRim * (vAmb * .8 + uMoonCol * (.12 + .3 * vFx.z)) * (.35 + vC.rgb);
        c *= 1. - vC.a * .85;
        c = mix(c, vec3(1., .93, .82), vFx.x);
        c *= 1. - vFx.w;
        float f = fogAmount(vW) * .82;                     // figures stay readable in fog
        c = mix(c, uFogColor, f);
        c += vC.rgb * uGlowColor * vC.a * vFx.y * (1. - f * .55);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function skyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...U }, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`
      varying vec3 vD; uniform float uTime; uniform vec3 uMoonDir, uFogColor;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main() {
        vec3 d = normalize(vD); float y = max(d.y, 0.);
        vec3 c = mix(uFogColor * 1.5, vec3(.012, .022, .05), smoothstep(0., .55, y));
        float m = max(dot(d, uMoonDir), 0.);
        c += vec3(.5, .62, .8) * (smoothstep(.9975, .9982, m) * .9 + pow(m, 60.) * .16 + pow(m, 9.) * .035);
        vec2 q = d.xz / (y + .22) * 1.6 + uTime * .012;
        float cl = ns(q) * .55 + ns(q * 2.3) * .3 + ns(q * 5.1) * .15;
        cl = smoothstep(.42, .8, cl);
        c = mix(c, vec3(.022, .032, .05) + vec3(.16, .2, .27) * pow(m, 7.), cl * smoothstep(.02, .3, y) * .85);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
