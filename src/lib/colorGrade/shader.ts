/** GLSL ES 1.00, so the grade runs in WebGL 1 and 2 alike. */

export const COLOR_GRADE_VERTEX_SHADER = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

/**
 * Grades a copy of the framebuffer. The copy is premultiplied, so each pixel
 * is unpremultiplied, graded and premultiplied again with its alpha kept.
 * Effects measured on screen (scanlines, dots, bands) are in CSS pixels, so an
 * export at 2x looks like the map.
 */
export const COLOR_GRADE_FRAGMENT_SHADER = `
// The noise behind grain and glitch needs high precision: at mediump, as on
// many phone GPUs, it bands into blocks.
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_image;
uniform vec2 u_texel;
uniform float u_aspect;
uniform float u_time;
uniform float u_pixelRatio;
uniform float u_brightness;
uniform float u_contrast;
uniform float u_saturation;
uniform float u_gamma;
uniform vec3 u_tint;
uniform float u_tintAmount;
uniform float u_sharpen;
uniform float u_vignette;
uniform float u_grain;
uniform float u_thermal;
uniform float u_crt;
uniform float u_halftone;
uniform float u_paper;
uniform float u_vhs;
uniform float u_glitch;
uniform float u_wobble;
varying vec2 v_uv;
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

// Ironbow: black, indigo, magenta, orange, near-white.
vec3 ironbow(float t) {
  vec3 c0 = vec3(0.0, 0.0, 0.02);
  vec3 c1 = vec3(0.25, 0.0, 0.5);
  vec3 c2 = vec3(0.85, 0.1, 0.35);
  vec3 c3 = vec3(1.0, 0.6, 0.0);
  vec3 c4 = vec3(1.0, 1.0, 0.85);
  t = clamp(t, 0.0, 1.0) * 4.0;
  if (t < 1.0) return mix(c0, c1, t);
  if (t < 2.0) return mix(c1, c2, t - 1.0);
  if (t < 3.0) return mix(c2, c3, t - 2.0);
  return mix(c3, c4, t - 3.0);
}

vec3 straight(vec2 uv) {
  vec4 p = texture2D(u_image, uv);
  return p.a > 0.0 ? p.rgb / p.a : vec3(0.0);
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

// An arithmetic hash, without sin, for the noise sampled many times a pixel.
float hashFast(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Smooth value noise, for paper mottling.
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hashFast(i), hashFast(i + vec2(1.0, 0.0)), f.x),
    mix(hashFast(i + vec2(0.0, 1.0)), hashFast(i + vec2(1.0, 1.0)), f.x), f.y);
}

// Three octaves of value noise, 0 to 1: soft, uneven mottling with no single blob size.
float fbm(vec2 p) {
  return (vnoise(p) * 4.0 + vnoise(p * 2.03 + 17.0) * 2.0 + vnoise(p * 4.12 + 51.0)) / 7.0;
}

float lumaAt(vec2 uv) {
  return dot(straight(uv), LUMA);
}

// Edge strength from the four neighbors one CSS pixel away, scaled to match a
// Sobel kernel's.
float edgeAt(vec2 uv) {
  vec2 s = u_pixelRatio * u_texel;
  float gx = lumaAt(uv + vec2(s.x, 0.0)) - lumaAt(uv - vec2(s.x, 0.0));
  float gy = lumaAt(uv + vec2(0.0, s.y)) - lumaAt(uv - vec2(0.0, s.y));
  return 4.0 * length(vec2(gx, gy));
}

// 0 at the center of the screen, 1 at its corners, round whatever the aspect.
float edgeRadius() {
  vec2 d = (v_uv - 0.5) * vec2(u_aspect, 1.0);
  return length(d) / length(vec2(u_aspect, 1.0) * 0.5);
}

// YIQ, the analog-TV color space: its own luma weights, not LUMA.
const vec3 YIQ_Y = vec3(0.299, 0.587, 0.114);
const vec3 YIQ_I = vec3(0.596, -0.274, -0.322);
const vec3 YIQ_Q = vec3(0.211, -0.523, 0.312);
vec3 fromYiq(vec3 y) {
  return vec3(dot(y, vec3(1.0, 0.956, 0.621)), dot(y, vec3(1.0, -0.272, -0.647)),
    dot(y, vec3(1.0, -1.106, 1.703)));
}

void main() {
  vec2 uv = v_uv;
  // Where the fragment is in CSS pixels, for effects measured on screen.
  vec2 css = gl_FragCoord.xy / u_pixelRatio;
  if (u_wobble > 0.0) {
    float t = mod(u_time, 62.831853);
    uv.x += sin(css.y * 0.09 + t * 3.1) * u_wobble * 3.0 * u_pixelRatio * u_texel.x;
    uv.y += cos(css.x * 0.07 + t * 2.3) * u_wobble * 2.0 * u_pixelRatio * u_texel.y;
  }
  float glitchBand = 0.0;
  vec2 split = vec2(0.0);
  if (u_glitch > 0.0) {
    // A new glitch eight times a second: some bands tear sideways, a few flash.
    float tick = floor(fract(u_time / 16.0) * 128.0);
    float band = floor(gl_FragCoord.y / (18.0 * u_pixelRatio));
    float r = hash(vec2(band, tick));
    if (r < u_glitch * 0.3) {
      uv.x += (hash(vec2(tick, band)) - 0.5) * 0.12 * u_glitch;
      glitchBand = r < u_glitch * 0.04 ? 1.0 : 0.5;
    }
    split = vec2((hash(vec2(tick, 7.0)) - 0.5) * 0.02 * u_glitch, 0.0);
  }
  float tracking = 0.0;
  float line = floor(css.y);
  if (u_vhs > 0.0) {
    // Line jitter, a tracking band rolling up, and head-switching at the bottom.
    uv.x += (hash(vec2(line, floor(u_time * 30.0))) - 0.5) * 0.0015 * u_vhs;
    float band = fract(u_time * 0.07);
    tracking = (1.0 - smoothstep(0.0, 0.03, abs(v_uv.y - band))) * u_vhs;
    uv.x += tracking * (hash(vec2(floor(line / 2.0), floor(u_time * 24.0))) - 0.5) * 0.03;
    float bottom = 1.0 - smoothstep(0.0, 0.035, v_uv.y);
    uv.x += bottom * u_vhs * 0.015 * sin(line * 0.7 + u_time * 37.0);
  }
  uv = clamp(uv, 0.0, 1.0);
  vec4 src = texture2D(u_image, uv);
  float alpha = src.a;
  if (alpha <= 0.0) { gl_FragColor = vec4(0.0); return; }
  vec3 c = src.rgb / alpha;
  if (u_vhs > 0.0) {
    // Color smears to the right while brightness stays sharp.
    vec2 o = vec2(u_pixelRatio * u_texel.x, 0.0);
    vec4 smear = texture2D(u_image, uv - o * 3.0) + texture2D(u_image, uv - o * 6.0)
      + texture2D(u_image, uv - o * 9.0) + texture2D(u_image, uv - o * 13.0);
    vec3 chroma = smear.a > 0.0 ? smear.rgb / smear.a : vec3(0.0);
    vec3 tape = fromYiq(vec3(dot(c, YIQ_Y), vec2(dot(chroma, YIQ_I), dot(chroma, YIQ_Q)) * 1.3));
    c = mix(c, tape, u_vhs);
  }
  if (u_crt > 0.0) {
    // Convergence error: red and blue land a little apart.
    vec2 off = vec2(u_crt * 1.5 * u_pixelRatio * u_texel.x, 0.0);
    c.r = straight(uv + off).r;
    c.b = straight(uv - off).b;
  }
  if (u_glitch > 0.0) {
    c.r = straight(uv + split).r;
    c.b = straight(uv - split).b;
  }
  if (u_sharpen > 0.0) {
    vec3 blur = (straight(uv + vec2(u_texel.x, 0.0))
      + straight(uv - vec2(u_texel.x, 0.0))
      + straight(uv + vec2(0.0, u_texel.y))
      + straight(uv - vec2(0.0, u_texel.y))) * 0.25;
    c += (c - blur) * u_sharpen * 2.5;
  }
  c *= 1.0 + u_brightness;
  c = (c - 0.5) * (1.0 + u_contrast) + 0.5;
  float l = dot(clamp(c, 0.0, 1.0), LUMA);
  c = mix(vec3(l), c, 1.0 + u_saturation);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / u_gamma));
  c = mix(c, ironbow(dot(c, LUMA)), u_thermal);
  vec3 tinted = dot(c, LUMA) * u_tint / max(max(u_tint.r, max(u_tint.g, u_tint.b)), 0.001);
  c = mix(c, tinted, u_tintAmount);
  if (u_paper > 0.0) {
    // Sepia ink on cream paper, outlines inked, a hint of the original colors,
    // stains and burnt edges. The paper is fixed to the screen.
    float light = min(smoothstep(0.1, 0.95, dot(c, LUMA)),
      1.0 - smoothstep(0.08, 0.35, edgeAt(uv)) * 0.75);
    vec3 p = mix(vec3(0.30, 0.20, 0.12), vec3(0.94, 0.88, 0.74), light);
    p = mix(p, p * (0.7 + 0.6 * c), 0.5);
    // Age: broad, faint warm-brown mottling, and fine paper grain.
    float age = smoothstep(0.4, 0.8, fbm(css / 320.0));
    p *= mix(vec3(1.0), vec3(0.95, 0.89, 0.78), age);
    p *= 0.96 + 0.05 * hash(floor(css / 1.5));
    p *= mix(vec3(1.0), vec3(0.62, 0.45, 0.30), smoothstep(0.7, 1.05, edgeRadius()));
    c = mix(c, p, u_paper);
  }
  if (u_halftone > 0.0) {
    // Ink dots on a 45-degree grid, bigger where the image is darker.
    float cell = 7.0 * u_pixelRatio;
    vec2 p = gl_FragCoord.xy;
    vec2 q = vec2(p.x + p.y, p.x - p.y) * 0.70710678 / cell;
    float d = length(fract(q) - 0.5);
    float radius = sqrt(clamp(1.0 - dot(c, LUMA), 0.0, 1.0)) * 0.62;
    float aa = 1.0 / cell;
    float ink = 1.0 - smoothstep(radius - aa, radius + aa, d);
    c = mix(c, mix(vec3(1.0, 0.97, 0.9), c * 0.75, ink), u_halftone);
  }
  if (glitchBand > 0.75) c = 1.0 - c;
  else if (glitchBand > 0.0) c = mix(c, c.gbr, 0.6);
  if (u_crt > 0.0) {
    // Glow, then scanlines every 3 CSS pixels and an RGB phosphor-dot mask.
    c += u_crt * 0.12 * c * c;
    float row = gl_FragCoord.y / (3.0 * u_pixelRatio);
    float scan = 0.5 + 0.5 * cos(row * 6.2831853);
    c *= 1.0 - u_crt * 0.5 * (1.0 - scan);
    float column = mod(floor(gl_FragCoord.x / u_pixelRatio), 3.0);
    vec3 mask = column < 1.0 ? vec3(1.2, 0.85, 0.85)
      : column < 2.0 ? vec3(0.85, 1.2, 0.85)
      : vec3(0.85, 0.85, 1.2);
    c *= mix(vec3(1.0), mask, u_crt * 0.6);
  }
  if (u_vhs > 0.0) {
    // Lifted blacks, tape noise, sparkle in the tracking band, faint lines.
    c = mix(c, c * 0.9 + vec3(0.06, 0.04, 0.05), u_vhs);
    float n = hash(floor(css) + fract(u_time) * 311.0);
    c += tracking * step(0.86, n) * 0.8;
    c += (n - 0.5) * 0.06 * u_vhs;
    c *= 1.0 - 0.08 * u_vhs * step(1.0, mod(line, 2.0));
  }
  if (u_vignette > 0.0) {
    c *= 1.0 - u_vignette * smoothstep(0.35, 1.0, edgeRadius());
  }
  if (u_grain > 0.0) {
    float n = hash(floor(gl_FragCoord.xy) + fract(u_time) * 517.0) - 0.5;
    // Grain shows most in the shadows, as in an intensified image.
    c += n * u_grain * (0.35 - 0.2 * dot(c, LUMA));
  }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0) * alpha, alpha);
}`;
