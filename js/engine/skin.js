// Shading for the player's skinned body and hair.
import * as THREE from '../../lib/three.min.js';
import { U, LIGHTS, FOG } from './shaders.js';

const SKIN = n => /* glsl */`
  attribute vec4 aBone, aWeight; uniform mat4 uBones[${n}];
  mat4 skinMatrix() { ivec4 b = ivec4(aBone + .5); return uBones[b.x] * aWeight.x + uBones[b.y] * aWeight.y + uBones[b.z] * aWeight.z + uBones[b.w] * aWeight.w; }`;

export function bodyMaterial(maps, bones, n) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uBones: bones, uAmb: { value: new THREE.Vector3(0.3, 0.3, 0.35) }, uFx: { value: new THREE.Vector4(0, 1, 0, 0) }, tColour: { value: maps.colour }, tNormal: { value: maps.normal }, tSurface: { value: maps.surface } },
    vertexShader: /* glsl */`
      ${SKIN(n)}
      attribute vec4 aKind; varying vec2 vUv; varying vec3 vW, vN; varying vec4 vKind;
      void main() { mat4 m = skinMatrix(); vec4 w = m * vec4(position / 16000., 1.); vW = w.xyz; vN = mat3(m) * normal; vUv = uv; vKind = aKind; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uMoonDir, uMoonCol, uAmb; uniform vec4 uFx; uniform sampler2D tColour;
      varying vec2 vUv; varying vec3 vW, vN; varying vec4 vKind;
      ${LIGHTS} ${FOG}
      void main() {
        vec3 a = texture2D(tColour, vUv).rgb, n = normalize(vN), v = normalize(cameraPosition - vW); float up = n.y * .5 + .5;
        vec3 L = uAmb * (.3 + .9 * up) + uMoonCol * max(dot(n, uMoonDir), 0.) * uFx.z * .8 + movingLights(vW, n); vec3 c = a * L;
        float glow = vKind.z + vKind.w * step(.6, a.r - a.b); c += a * glow * 1.6 * uFx.y; c = mix(c, vec3(1., .93, .82), uFx.x);
        gl_FragColor = vec4(mix(c, uFogColor, fogAmount(vW) * .82), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function hairMaterial(bones, n, shared) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uBones: bones, uAmb: shared.uAmb, uFx: shared.uFx, uHair: { value: new THREE.Color(0.075, 0.038, 0.02) } },
    vertexShader: /* glsl */`
      ${SKIN(n)}
      attribute vec4 aTangent; varying vec2 vUv; varying vec3 vW, vN, vT;
      void main() { mat4 m = skinMatrix(); vec4 w = m * vec4(position / 16000., 1.); vW = w.xyz; vN = mat3(m) * normal; vT = mat3(m) * aTangent.xyz; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uMoonDir, uMoonCol, uAmb, uHair; uniform vec4 uFx; varying vec2 vUv; varying vec3 vW, vN, vT;
      ${LIGHTS} ${FOG}
      void main() {
        vec3 n = normalize(vN); float up = n.y * .5 + .5; vec3 L = uAmb * (.3 + .9 * up) + uMoonCol * max(dot(n, uMoonDir), 0.) * uFx.z * .8 + movingLights(vW, n); vec3 c = mix(uHair * L, vec3(1., .93, .82), uFx.x);
        gl_FragColor = vec4(mix(c, uFogColor, fogAmount(vW) * .82), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
