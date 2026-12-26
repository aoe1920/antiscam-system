import type { Tex } from "./introFrames";

export type Pic = HTMLImageElement | HTMLCanvasElement | ImageBitmap;
export type Layer = { f0: Tex<Pic>; f1: Tex<Pic>; mix: number; scale: number; x: number; y: number };
export type GlCut = {
  kind: number;
  cover: number;
  fog: number;
  showB: boolean;
  zoomA: number;
  zoomB: number;
  light: [number, number, number];
  shade: [number, number, number];
  from: [number, number];
  dir: [number, number];
  soft: number;
};
export type Shot = { a: Layer; b: Layer | null; t: number; cut: GlCut | null };
export type IntroRenderer = { draw(s: Shot): boolean; dispose(): void };

const VERT = `
attribute vec2 p;
varying vec2 v;
void main() {
  v = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;
uniform sampler2D uA0;
uniform sampler2D uA1;
uniform sampler2D uB0;
uniform sampler2D uB1;
uniform float uMA;
uniform float uMB;
uniform vec2 uRes;
uniform vec2 uSA;
uniform vec2 uSB;
uniform vec3 uCA;
uniform vec3 uCB;
uniform float uT;
uniform int uKind;
uniform float uCover;
uniform float uFog;
uniform float uShowB;
uniform float uZA;
uniform float uZB;
uniform vec3 uLight;
uniform vec3 uShade;
uniform vec2 uDir;
uniform vec2 uFrom;
uniform float uSoft;
uniform float uSeed;

const float PI = 3.14159265;

vec2 fit(vec2 q, vec2 s, vec3 cam) {
  float ra = uRes.x / uRes.y;
  float rs = s.x / s.y;
  vec2 k = ra > rs ? vec2(1.0, rs / ra) : vec2(ra / rs, 1.0);
  vec2 uv = (q - 0.5 - cam.yz) / cam.x * k + 0.5;
  return clamp(vec2(uv.x, 1.0 - uv.y), 0.001, 0.999);
}

float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float n(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + 1.0), f.x), f.y);
}

float fbm(vec2 p) { return n(p) * 0.5 + n(p * 2.0) * 0.25 + n(p * 4.0) * 0.125 + n(p * 8.0) * 0.0625; }

float grain(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 A(vec2 q) {
  vec2 uv = fit(q, uSA, uCA);
  return mix(texture2D(uA0, uv).rgb, texture2D(uA1, uv).rgb, uMA);
}

vec3 B(vec2 q) {
  vec2 uv = fit(q, uSB, uCB);
  return mix(texture2D(uB0, uv).rgb, texture2D(uB1, uv).rgb, uMB);
}

vec2 zoom(vec2 q, float z) { return 0.5 + (q - 0.5) / z; }

vec3 tilt(vec2 q) {
  float e = uT * uT * (3.0 - 2.0 * uT);
  float s = sin(uT * PI) * 0.05;
  vec3 c = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float y = q.y + (float(i) / 7.0 - 0.5) * s - e;
    c += mix(B(vec2(q.x, y + 1.0)), A(vec2(q.x, y)), smoothstep(-0.07, 0.07, y));
  }
  return c / 8.0;
}

vec3 clouds(vec2 q, vec3 col, float aspect) {
  vec2 cq = q - 0.5;
  float r = length(cq * vec2(aspect, 1.0)) / aspect - 0.3;
  float g = uT < 0.5 && dot(uFrom, uFrom) > 0.0 ? dot(cq, normalize(uFrom)) : r;
  float th = mix(0.95, 0.2, uCover) - g * 0.8 * (1.0 - uCover);
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float d = fract(fi / 5.0 + 0.13 - uT * 1.5);
    float s = 0.3 + d * 2.2;
    vec2 ctr = 0.5 + uDir * (1.0 - d) * 0.6;
    vec2 p = (q - ctr) * vec2(aspect, 1.0) * s + vec2(fi * 3.7, fi * 1.9);
    float dens = fbm(p * 1.7 + n(p * 0.9 + fi) * 1.3);
    float soft = uSoft * (1.0 + (1.0 - d));
    float a = 0.92 * smoothstep(th - soft, th + soft, dens) * smoothstep(1.0, 0.7, d) * smoothstep(0.0, 0.2, d);
    vec3 sh = mix(uShade, uLight, uCover * uCover * 0.6);
    vec3 cc = mix(sh, uLight, clamp(0.45 + (dens - 0.5) * 1.2 + (q.y - 0.5) * 0.3, 0.0, 1.0));
    col = mix(col, cc, a);
  }
  vec3 fogc = uLight * (0.9 + 0.1 * fbm(q * vec2(aspect, 1.0) * 2.0 + uT));
  return mix(col, fogc, uFog);
}

void main() {
  vec2 q = v;
  float aspect = uRes.x / uRes.y;
  vec3 col;
  if (uKind == 2) {
    col = tilt(q);
  } else {
    col = uShowB > 0.5 ? B(zoom(q, uZB)) : A(zoom(q, uZA));
    if (uKind == 1) col = clouds(q, col, aspect);
  }
  float r = length((q - 0.5) * vec2(aspect, 1.0)) / (0.5 * sqrt(aspect * aspect + 1.0));
  col *= mix(0.82, 1.0, smoothstep(1.0, 0.4, r));
  col += (grain(floor(q * uRes) + uSeed) - 0.5) * 0.05;
  gl_FragColor = vec4(col, 1.0);
}`;

export function size(img: Pic): [number, number] {
  const el = img as HTMLImageElement;
  return [el.naturalWidth || img.width, el.naturalHeight || img.height];
}

export function cover(cw: number, ch: number, iw: number, ih: number, scale: number, x: number, y: number) {
  const s = Math.max(cw / iw, ch / ih) * scale;
  const w = iw * s;
  const h = ih * s;
  return { x: (cw - w) / 2 + (x / 100) * cw, y: (ch - h) / 2 + (y / 100) * ch, w, h };
}

export function lru<V>(cap: number, drop: (v: V) => void) {
  const m = new Map<string, V>();
  return {
    get(k: string) {
      const v = m.get(k);
      if (v === undefined) return undefined;
      m.delete(k);
      m.set(k, v);
      return v;
    },
    set(k: string, v: V) {
      const prev = m.get(k);
      if (prev !== undefined && prev !== v) drop(prev);
      m.delete(k);
      m.set(k, v);
      while (m.size > cap) {
        const old = m.keys().next().value as string;
        const ov = m.get(old) as V;
        m.delete(old);
        drop(ov);
      }
    },
    keys: () => Array.from(m.keys()),
    clear() {
      m.forEach(drop);
      m.clear();
    },
  };
}

function fitCanvas(canvas: HTMLCanvasElement) {
  const w = Math.max(1, Math.round(canvas.clientWidth));
  const h = Math.max(1, Math.round(canvas.clientHeight));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return [w, h];
}

function shader(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function createGl(canvas: HTMLCanvasElement): IntroRenderer | null {
  let ctx: WebGLRenderingContext | null = null;
  try {
    ctx = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false }) as WebGLRenderingContext | null;
  } catch {
    return null;
  }
  if (!ctx) return null;
  const gl = ctx;
  const vs = shader(gl, gl.VERTEX_SHADER, VERT);
  const fs = shader(gl, gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const u = (name: string) => gl.getUniformLocation(prog, name);
  const uni = {
    ma: u("uMA"),
    mb: u("uMB"),
    res: u("uRes"),
    sa: u("uSA"),
    sb: u("uSB"),
    ca: u("uCA"),
    cb: u("uCB"),
    t: u("uT"),
    kind: u("uKind"),
    cover: u("uCover"),
    fog: u("uFog"),
    showB: u("uShowB"),
    za: u("uZA"),
    zb: u("uZB"),
    light: u("uLight"),
    shade: u("uShade"),
    dir: u("uDir"),
    from: u("uFrom"),
    soft: u("uSoft"),
    seed: u("uSeed"),
  };
  ["uA0", "uA1", "uB0", "uB1"].forEach((name, unit) => gl.uniform1i(u(name), unit));

  const cache = lru<WebGLTexture>(16, (t) => gl.deleteTexture(t));
  const upload = (t: Tex<Pic>) => {
    const hit = cache.get(t.key);
    if (hit) return hit;
    const tex = gl.createTexture();
    if (!tex) return null;
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, t.img);
    } catch {
      gl.deleteTexture(tex);
      return null;
    }
    cache.set(t.key, tex);
    return tex;
  };
  const bind = (unit: number, tex: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  };
  const cam = (l: Layer): [number, number, number] => [l.scale, l.x / 100, -l.y / 100];
  let seed = 0;

  return {
    draw(s) {
      const [w, h] = fitCanvas(canvas);
      const a0 = upload(s.a.f0);
      const a1 = a0 && upload(s.a.f1);
      if (!a0 || !a1) return false;
      const b0 = s.b && s.cut ? upload(s.b.f0) : null;
      const b1 = b0 && s.b ? upload(s.b.f1) : null;
      const c = b0 && b1 && s.b ? s.cut : null;
      bind(0, a0);
      bind(1, a1);
      bind(2, c && b0 ? b0 : a0);
      bind(3, c && b1 ? b1 : a1);
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uni.res, w, h);
      gl.uniform2f(uni.sa, ...size(s.a.f0.img));
      gl.uniform3f(uni.ca, ...cam(s.a));
      gl.uniform1f(uni.ma, s.a.mix);
      if (c && s.b) {
        gl.uniform2f(uni.sb, ...size(s.b.f0.img));
        gl.uniform3f(uni.cb, ...cam(s.b));
        gl.uniform1f(uni.mb, s.b.mix);
      }
      gl.uniform1f(uni.t, s.t);
      gl.uniform1i(uni.kind, c ? c.kind : 0);
      gl.uniform1f(uni.cover, c ? c.cover : 0);
      gl.uniform1f(uni.fog, c ? c.fog : 0);
      gl.uniform1f(uni.showB, c && c.showB ? 1 : 0);
      gl.uniform1f(uni.za, c ? c.zoomA : 1);
      gl.uniform1f(uni.zb, c ? c.zoomB : 1);
      gl.uniform3f(uni.light, ...(c ? c.light : ([1, 1, 1] as [number, number, number])));
      gl.uniform3f(uni.shade, ...(c ? c.shade : ([0, 0, 0] as [number, number, number])));
      gl.uniform2f(uni.dir, ...(c ? c.dir : ([0, 0] as [number, number])));
      gl.uniform2f(uni.from, ...(c ? c.from : ([0, 0] as [number, number])));
      gl.uniform1f(uni.soft, c ? c.soft : 0);
      seed = (seed + 1) % 64;
      gl.uniform1f(uni.seed, seed * 17);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return true;
    },
    dispose() {
      cache.clear();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

function create2d(canvas: HTMLCanvasElement): IntroRenderer | null {
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext("2d");
  } catch {
    return null;
  }
  if (!ctx) return null;
  const g = ctx;
  const paint = (l: Layer, alpha: number) => {
    const [iw, ih] = size(l.f0.img);
    if (!iw || !ih) return false;
    const r = cover(canvas.width, canvas.height, iw, ih, l.scale, l.x, l.y);
    try {
      g.globalAlpha = alpha;
      g.drawImage(l.f0.img, r.x, r.y, r.w, r.h);
      if (l.mix > 0 && l.f1.key !== l.f0.key) {
        g.globalAlpha = alpha * l.mix;
        g.drawImage(l.f1.img, r.x, r.y, r.w, r.h);
      }
    } catch {
      return false;
    }
    return true;
  };
  return {
    draw(s) {
      fitCanvas(canvas);
      const ok = paint(s.a, 1);
      if (ok && s.b && s.cut) paint(s.b, s.t * s.t * (3 - 2 * s.t));
      g.globalAlpha = 1;
      return ok;
    },
    dispose() {},
  };
}

export function createIntroRenderer(canvas: HTMLCanvasElement): IntroRenderer | null {
  return createGl(canvas) ?? create2d(canvas);
}
