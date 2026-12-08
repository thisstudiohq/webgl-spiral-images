precision highp float;

uniform sampler2D tMap;
uniform vec2 uImageSizes;
uniform vec2 uPlaneSizes;
uniform float uAlpha;
uniform float uMorph;

varying vec2 vUv;

vec2 getCoverUv(vec2 uv, vec2 planeSize, vec2 imageSize) {
  vec2 ratio = vec2(
    min((planeSize.x / planeSize.y) / (imageSize.x / imageSize.y), 1.0),
    min((planeSize.y / planeSize.x) / (imageSize.y / imageSize.x), 1.0)
  );

  return vec2(
    uv.x * ratio.x + (1.0 - ratio.x) * 0.5,
    uv.y * ratio.y + (1.0 - ratio.y) * 0.5
  );
}

void main() {
  vec2 uv = getCoverUv(vUv, uPlaneSizes, uImageSizes);
  vec4 textureColor = texture2D(tMap, uv);

  // Subtle shading on back-facing planes in the 3D spiral for clearer depth layering
  float backShade = gl_FrontFacing ? 1.0 : mix(0.86, 1.0, uMorph);

  gl_FragColor = vec4(textureColor.rgb * backShade, textureColor.a * uAlpha);
}
