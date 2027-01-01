// Shading for the player: steel, leather, cloth, skin and hair, each lit by the
// moon, the strongest nearby torches (`uKey`) and the game's moving lights.
import * as THREE from '../../lib/three.min.js';
import { U, MAX_LIGHTS, FOG } from './shaders.js';

const SKIN = n => /* glsl */`
  attribute vec4 aBone, aWeight; uniform mat4 uBones[${n}];
  mat4 skinMatrix() { ivec4 b = ivec4(aBone + .5); return uBones[b.x] * aWeight.x + uBones[b.y] * aWeight.y + uBones[b.z] * aWeight.z + uBones[b.w] * aWeight.w; }`;

// Calls shine(direction, colour, wrap) once for every light.
const EACH_LIGHT = /* glsl */`
  uniform vec4 uLPos[${MAX_LIGHTS}]; uniform vec3 uLCol[${MAX_LIGHTS}]; uniform vec3 uMoonDir, uMoonCol, uKeyDir, uKeyCol, uAmb; uniform vec4 uFx;
  #define EVERY_LIGHT(p) \\
    shine(uMoonDir, uMoonCol * uFx.z); shine(uKeyDir, uKeyCol); \\
    for (int i = 0; i < ${MAX_LIGHTS}; i++) { vec3 d = uLPos[i].xyz - p; float q = max(0., 1. - dot(d, d) / (uLPos[i].w * uLPos[i].w)); if (q > 0.) shine(normalize(d), uLCol[i] * q * q); }
  // What a polished surface sees: dark floor, torchlit walls, night sky.
  vec3 surroundings(vec3 r, float rough) {
    vec3 c = mix(uAmb * .22, uAmb * vec3(.75, .95, 1.25), smoothstep(-.35 - rough, .55 + rough, r.y)); float wall = exp(-pow((r.y - .12) / (.22 + rough * .6), 2.));
    return c + wall * (uKeyCol * (.10 + .30 * smoothstep(-.2, 1., dot(r, uKeyDir))) + uAmb * .35);
  }`;

const shared = () => ({ uAmb: { value: new THREE.Vector3(0.3, 0.3, 0.35) }, uFx: { value: new THREE.Vector4(0, 1, 0, 0) }, uKeyDir: { value: new THREE.Vector3(0, 1, 0) }, uKeyCol: { value: new THREE.Vector3() } });

export function bodyMaterial(maps, bones, n) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, ...shared(), uBones: bones, tColour: { value: maps.colour }, tNormal: { value: maps.normal }, tSurface: { value: maps.surface } },
    vertexShader: /* glsl */`
      ${SKIN(n)}
      attribute vec4 aKind; varying vec2 vUv; varying vec3 vW, vN; varying vec4 vKind; varying mat3 vTurn;
      void main() { mat4 m = skinMatrix(); vec4 w = m * vec4(position / 16000., 1.); vW = w.xyz; vTurn = mat3(m); vN = vTurn * normal; vUv = uv; vKind = aKind; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tColour, tNormal, tSurface; varying vec2 vUv; varying vec3 vW, vN; varying vec4 vKind; varying mat3 vTurn;
      ${EACH_LIGHT} ${FOG}
      vec3 n, g, v, F0, diffuse = vec3(0.), gloss = vec3(0.); float a2, nv, k, skin;
      void shine(vec3 l, vec3 c) {
        float d = dot(n, l), w = max(d, 0.);
        // Light entering skin scatters: red travels furthest, past the shadow's edge and under fine relief.
        float s = dot(g, l); vec3 deep = clamp((mix(vec3(d), vec3(s), vec3(.75, .4, .2)) + vec3(.34, .12, .06)) / vec3(1.34, 1.12, 1.06), 0., 1.);
        diffuse += c * mix(vec3(w * .92 + .08 * (d * .5 + .5)), deep, skin);
        if (w > 0.) { vec3 h = normalize(l + v); float nh = max(dot(n, h), 0.), q = nh * nh * (a2 - 1.) + 1.; gloss += c * w * (a2 / (q * q)) * .25 / ((w * (1. - k) + k) * (nv * (1. - k) + k)) * (F0 + (1. - F0) * pow(1. - max(dot(l, h), 0.), 5.)); }
      }
      void main() {
        vec3 a = texture2D(tColour, vUv).rgb, s = texture2D(tSurface, vUv).rgb; g = normalize(vN); n = normalize(vTurn * (texture2D(tNormal, vUv).rgb * 2. - 1.)); v = normalize(cameraPosition - vW);
        float ao = s.r, metal = s.b, cloth = vKind.y; skin = vKind.x; 
        // Relief too fine for the pixel turns into roughness, so steel never sparkles.
        vec3 dn = fwidth(n); float rough = clamp(sqrt(s.g * s.g + min(.25, dot(dn, dn) * .35)), .16, 1.); a2 = rough * rough; a2 *= a2; k = rough * rough * .5; nv = max(dot(n, v), .02); F0 = mix(vec3(skin > .5 ? .030 : .042), a, metal);
        EVERY_LIGHT(vW)
        float up = n.y * .5 + .5; vec3 around = uAmb * mix(vec3(.34, .30, .27), vec3(1.08, 1.14, 1.24), up) * mix(vec3(ao), pow(vec3(ao), vec3(.65, .9, 1.)), skin);
        vec3 c = a * (1. - metal) * (around + diffuse * mix(ao, 1., .45));
        // Reflections, dimmed inside folds and seams.
        vec4 e = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float e4 = min(e.x * e.x, exp2(-9.28 * nv)) * e.x + e.y; vec2 ab = vec2(-1.04, 1.04) * e4 + e.zw; float hole = clamp(pow(nv + ao, exp2(-12. * rough - 1.)) - 1. + ao, 0., 1.);
        c += (surroundings(reflect(-v, n), rough) * (F0 * ab.x + ab.y) * 1.25 + gloss * 1.1) * hole * mix(1., .18, cloth);
        // Loose fibres catch the light at the edges of cloth; everything gets a faint night-sky edge.
        float edge = 1. - nv; c += edge * edge * edge * (cloth * (a * 1.6 + .02) * (uAmb + uKeyCol * .5) * ao + (.10 + .35 * up) * (uAmb * .22 + uMoonCol * (.03 + .10 * uFx.z)) * ao);
        float rune = vKind.w * smoothstep(.25, .6, a.r - a.b); c += a * (vKind.z * 2.6 * (.93 + .07 * sin(uTime * 11.) * sin(uTime * 7.3)) + rune * 1.5) * uFx.y;
        c = mix(c, vec3(1., .93, .82), uFx.x); gl_FragColor = vec4(mix(c, uFogColor, fogAmount(vW) * .82), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function hairMaterial(bones, n, from) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uBones: bones, uAmb: from.uAmb, uFx: from.uFx, uKeyDir: from.uKeyDir, uKeyCol: from.uKeyCol, uHair: { value: new THREE.Color(0.060, 0.032, 0.018) } },
    vertexShader: /* glsl */`
      ${SKIN(n)}
      attribute vec4 aTangent; varying vec2 vUv; varying vec3 vW, vN, vT;
      void main() { mat4 m = skinMatrix(); vec4 w = m * vec4(position / 16000., 1.); vW = w.xyz; vN = mat3(m) * normal; vT = mat3(m) * aTangent.xyz; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uHair; varying vec2 vUv; varying vec3 vW, vN, vT;
      ${EACH_LIGHT} ${FOG}
      float hash(float x) { return fract(sin(x * 91.7) * 43758.5); }
      float strand(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f)); }
      vec3 n, v, t1, t2, diffuse = vec3(0.), sheen = vec3(0.), deep = vec3(0.);
      float ring(vec3 t, vec3 h, float p) { float d = dot(t, h); return pow(max(1. - d * d, 0.), p * .5); }
      // Hair shines in rings across the strands: one white and sharp, one tinted and soft.
      void shine(vec3 l, vec3 c) { float w = clamp(dot(n, l) * .8 + .2, 0., 1.); vec3 h = normalize(l + v); diffuse += c * w; sheen += c * w * ring(t1, h, 160.); deep += c * w * ring(t2, h, 34.); }
      void main() {
        n = normalize(vN); v = normalize(cameraPosition - vW); vec3 t = normalize(vT); float s = strand(vUv.x * 26.) * .6 + strand(vUv.x * 61. + 7.) * .4, fine = 1. - smoothstep(.4, 1.6, fwidth(vUv.x * 26.)); s = mix(.5, s, fine);
        n = normalize(n + cross(t, n) * (s - .5) * .7); t1 = normalize(t + n * (.10 + (s - .5) * .30)); t2 = normalize(t - n * (.12 - (s - .5) * .34)); EVERY_LIGHT(vW)
        float up = n.y * .5 + .5, thick = mix(.45, 1.15, s); vec3 c = uHair * thick * (uAmb * mix(.25, .95, up) + diffuse * .38) + sheen * .050 * thick * thick + deep * uHair * 1.15 * thick; float e = 1. - max(dot(n, v), 0.); c += e * e * e * uHair * 1.6 * (uAmb + uMoonCol * .3 * uFx.z);
        c = mix(c, vec3(1., .93, .82), uFx.x); gl_FragColor = vec4(mix(c, uFogColor, fogAmount(vW) * .82), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
