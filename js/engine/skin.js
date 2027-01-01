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

export function bodyMaterial(maps, bones, n, sword) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, ...shared(), uEdge: { value: new THREE.Vector3() }, uBones: bones, tColour: { value: maps.colour }, tNormal: { value: maps.normal }, tSurface: { value: maps.surface } },
    vertexShader: /* glsl */`
      ${SKIN(n)}
      attribute vec4 aKind; varying vec2 vUv, vEdge; varying vec3 vW, vN; varying vec4 vKind; varying mat3 vTurn;
      void main() { mat4 m = skinMatrix(); vec4 w = m * vec4(position / 16000., 1.); vW = w.xyz; vTurn = mat3(m); vN = vTurn * normal; vUv = uv; vKind = aKind; vEdge = vec2(1. - step(.5, abs(aBone.x - ${sword}.)), position.y / 16000.); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tColour, tNormal, tSurface; uniform vec3 uEdge; varying vec2 vUv, vEdge; varying vec3 vW, vN; varying vec4 vKind; varying mat3 vTurn;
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
        if (vEdge.x > .5) { float along = smoothstep(.10, .16, vEdge.y), lick = .7 + .3 * sin(vEdge.y * 38. - uTime * 9.) * sin(vEdge.y * 17. - uTime * 5.3); c += uEdge * (along * (.35 + 1.1 * edge) * lick + (1. - along) * .22 * smoothstep(-.02, .06, vEdge.y)); }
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

// Hanging cloth, drawn from both sides: the coat's skirt (0) and the scarf (1).
export function clothMaterial(from) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uAmb: from.uAmb, uFx: from.uFx, uKeyDir: from.uKeyDir, uKeyCol: from.uKeyCol }, side: THREE.DoubleSide,
    vertexShader: 'attribute float aWhich; varying vec2 vUv; varying vec3 vW, vN; varying float vWhich; void main() { vW = position; vN = normal; vUv = uv; vWhich = aWhich; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying vec3 vW, vN; varying float vWhich;
      ${EACH_LIGHT} ${FOG}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      vec3 n, v, diffuse = vec3(0.), through = vec3(0.);
      void shine(vec3 l, vec3 c) { float d = dot(n, l); diffuse += c * (max(d, 0.) * .9 + .1 * (d * .5 + .5)); through += c * max(-d, 0.); }
      void main() {
        float scarf = step(.5, vWhich), face = gl_FrontFacing ? 1. : -1.; vec2 m = vUv * mix(vec2(1.05, .43), vec2(.15, .74), scarf);   // metres
        if (scarf > .5 && vUv.y > .945 && abs(fract(vUv.x * 11.) - .5) > mix(.44, .20, (vUv.y - .945) / .055)) discard;   // frayed end
        // Weave and small creases tilt the surface; both fade out before they could shimmer.
        vec2 w = m * 620.; float near = 1. - smoothstep(.25, .9, fwidth(w.x) + fwidth(w.y)), crease = noise(m * vec2(46., 15.)) + .5 * noise(m * vec2(95., 40.) + 7.); vec3 dx = dFdx(vW), dy = dFdy(vW); vec3 N = normalize(vN);
        vec3 r1 = cross(dy, N), r2 = cross(N, dx); float det = dot(dx, r1), high = crease * .0042 + near * .0003 * sin(w.x) * sin(w.y); vec3 grad = sign(det) * (dFdx(high) * r1 + dFdy(high) * r2); n = normalize(abs(det) * N - grad) * face; v = normalize(cameraPosition - vW);
        float side = min(vUv.x, 1. - vUv.x) * (scarf > .5 ? .15 : 1.05), low = (1. - vUv.y) * .43, age = noise(m * 9.);
        vec3 a = mix(mix(vec3(.050, .088, .104), vec3(.028, .050, .061), age * .9), mix(vec3(.50, .112, .022), vec3(.27, .050, .012), age * .8), scarf) * (.9 + .22 * near * (sin(w.x) * sin(w.y)) * .5 + .12 * hash(floor(w * .5)) * near);
        if (scarf < .5) { float hem = min(low, side); a = mix(a, vec3(.085, .044, .022) * (.8 + .4 * age), 1. - smoothstep(.0150, .0165, hem)); a *= 1. - .45 * smoothstep(.0022, .0008, abs(hem - .0170)); a = mix(a, vec3(.052, .040, .028), smoothstep(.16, .0, low) * (.25 + .5 * noise(m * 30.))); if (face < 0.) a = vec3(.050, .030, .020) * (.7 + .5 * age); }
        else a = mix(a, vec3(.075, .030, .016), (smoothstep(.0045, .0030, abs(vUv.y - .865) * .74) + smoothstep(.0045, .0030, abs(vUv.y - .905) * .74)) * .85);
        float ao = scarf > .5 ? .92 : (face > 0. ? mix(.45, 1., smoothstep(.0, .16, vUv.y)) * mix(1., .78 + .22 * sin((vUv.x - .5) * 37.5), vUv.y) : .42);
        EVERY_LIGHT(vW)
        float up = n.y * .5 + .5, edge = 1. - max(dot(n, v), 0.); vec3 c = a * (uAmb * mix(vec3(.34, .30, .27), vec3(1.08, 1.14, 1.24), up) * ao + diffuse * mix(ao, 1., .4) + through * mix(.06, .32, scarf));
        c += edge * edge * edge * (a * 1.5 + .02) * (uAmb + uKeyCol * .5) * ao; c = mix(c, vec3(1., .93, .82), uFx.x); gl_FragColor = vec4(mix(c, uFogColor, fogAmount(vW) * .82), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
