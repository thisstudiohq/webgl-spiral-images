attribute vec3 position;
attribute vec2 uv;

uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform float uTime;
uniform float uPhase;
uniform float uWindStrength;
uniform float uSpinSpeed;
uniform float uDropVelocity;
uniform float uScrollVelocity;
uniform float uMorph;

varying vec2 vUv;

const float PI = 3.14159265;

void main() {
  vUv = uv;
  vec3 displaced = position;

  vec2 centered = uv - 0.5;

  // Wind-blown curvature during spiral mode (cupped arch + travelling breeze ripple + corner lift)
  float gust = 0.78 + 0.22 * sin(uTime * 1.15 + uPhase * 0.7);
  float windAmp = uWindStrength * gust * (1.0 + min(abs(uSpinSpeed), 4.0) * 0.08);

  float cupArch = centered.x * centered.x * 0.22 + centered.y * centered.y * 0.14;
  float windWaveZ =
    sin(uv.x * 3.4 + uv.y * 1.8 - uTime * 2.1 + uPhase) * 0.058 +
    cos(uv.y * 2.8 - uTime * 1.5 + uPhase * 1.3) * 0.026;
  float windCurlY =
    sin(uv.x * 2.6 - uTime * 1.8 + uPhase) * 0.058 * (0.35 + abs(centered.x));

  displaced.z += (cupArch + windWaveZ) * windAmp;
  displaced.y += windCurlY * windAmp;

  // Smooth OGL air-resistance bend as cards drop into the vertical scroll gallery
  float dropBow = sin(uv.x * PI) * 0.13 + (0.25 - centered.y * centered.y) * 0.09;
  displaced.z += dropBow * uDropVelocity;
  displaced.y += sin(uv.x * PI) * uDropVelocity * 0.045;

  // Subtle wave deformation while scrolling the settled vertical gallery
  displaced.z += sin(uv.x * PI) * uScrollVelocity * 0.14 * uMorph;
  displaced.y += sin(uv.x * PI) * uScrollVelocity * 0.025 * uMorph;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
}
