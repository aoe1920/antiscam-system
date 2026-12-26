export type GlLayer = { el: HTMLVideoElement; scale: number; x: number; y: number };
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
export type GlShot = { a: GlLayer; b: GlLayer | null; t: number; cut: GlCut | null };
export type IntroGl = { draw(s: GlShot): boolean; dispose(): void };

const VERT = `
attribute vec2 p;
varying vec2 v;
void main() {
  v = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
varying vec2 v;
uniform sampler2D uA;
uniform sampler2D uB;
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

const float PI = 3.14159265;

vec2 fit(vec2 q, vec2 s, vec3 cam) {
  float ra = uRes.x / uRes.y;
  float rs = s.x / s.y;
  vec2 k = ra > rs ? vec2(1.0, rs / ra) : vec2(ra / rs, 1.0);
  vec2 uv = (q - 0.5 - cam.yz) / cam.x * k + 0.5;
  return clamp(uv, 0.001, 0.999);
}

float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float n(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + 1.0), f.x), f.y);
}

float fbm(vec2 p) { return n(p) * 0.5 + n(p * 2.0) * 0.25 + n(p * 4.0) * 0.125 + n(p * 8.0) * 0.0625; }

vec3 A(vec2 q) { return texture2D(uA, fit(q, uSA, uCA)).rgb; }
vec3 B(vec2 q) { return texture2D(uB, fit(q, uSB, uCB)).rgb; }

vec2 zoom(vec2 q, float z) { return 0.5 + (q - 0.5) / z; }

void main() {
  vec2 q = v;

  if (uKind == 2) {
    float e = uT * uT * (3.0 - 2.0 * uT);
    float s = sin(uT * PI) * 0.05;
    vec3 c = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float y = q.y + (float(i) / 7.0 - 0.5) * s - e;
      c += mix(B(vec2(q.x, y + 1.0)), A(vec2(q.x, y)), smoothstep(-0.07, 0.07, y));
    }
    gl_FragColor = vec4(c / 8.0, 1.0);
    return;
  }

  vec3 col = uShowB > 0.5 ? B(zoom(q, uZB)) : A(zoom(q, uZA));

  if (uKind == 1) {
    float aspect = uRes.x / uRes.y;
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
      vec3 cc = mix(uShade, uLight, clamp(0.45 + (dens - 0.5) * 1.2 + (q.y - 0.5) * 0.3, 0.0, 1.0));
      col = mix(col, cc, a);
    }
    vec3 fogc = uLight * (0.9 + 0.1 * fbm(q * vec2(aspect, 1.0) * 2.0 + uT));
    col = mix(col, fogc, uFog);
  }

  gl_FragColor = vec4(col, 1.0);
}`;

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

export function createIntroGl(canvas: HTMLCanvasElement): IntroGl | null {
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false }) as WebGLRenderingContext | null;
  } catch {
    return null;
  }
  if (!gl) return null;
  const vs = shader(gl, gl.VERTEX_SHADER, VERT);
  const fs = shader(gl, gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  const u = (name: string) => gl!.getUniformLocation(prog, name);
  const uni = {
    A: u("uA"),
    B: u("uB"),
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
  };

  const tex = [0, 1].map((unit) => {
    const t = gl!.createTexture();
    gl!.activeTexture(gl!.TEXTURE0 + unit);
    gl!.bindTexture(gl!.TEXTURE_2D, t);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
    return t;
  });
  gl.uniform1i(uni.A, 0);
  gl.uniform1i(uni.B, 1);

  const upload = (unit: number, el: HTMLVideoElement) => {
    if (el.readyState < 2 || !el.videoWidth) return false;
    gl!.activeTexture(gl!.TEXTURE0 + unit);
    gl!.bindTexture(gl!.TEXTURE_2D, tex[unit]);
    try {
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGB, gl!.RGB, gl!.UNSIGNED_BYTE, el);
    } catch {
      return false;
    }
    return true;
  };

  const cam = (l: GlLayer): [number, number, number] => [l.scale, l.x / 100, -l.y / 100];

  return {
    draw(s) {
      const g = gl!;
      const w = Math.max(1, Math.round(canvas.clientWidth));
      const hgt = Math.max(1, Math.round(canvas.clientHeight));
      if (canvas.width !== w || canvas.height !== hgt) {
        canvas.width = w;
        canvas.height = hgt;
      }
      if (!upload(0, s.a.el)) return false;
      const both = !!s.b && !!s.cut && upload(1, s.b.el);
      const c = both ? s.cut : null;
      g.viewport(0, 0, w, hgt);
      g.uniform2f(uni.res, w, hgt);
      g.uniform2f(uni.sa, s.a.el.videoWidth, s.a.el.videoHeight);
      g.uniform3f(uni.ca, ...cam(s.a));
      if (c && s.b) {
        g.uniform2f(uni.sb, s.b.el.videoWidth, s.b.el.videoHeight);
        g.uniform3f(uni.cb, ...cam(s.b));
      }
      g.uniform1f(uni.t, s.t);
      g.uniform1i(uni.kind, c ? c.kind : 0);
      g.uniform1f(uni.cover, c ? c.cover : 0);
      g.uniform1f(uni.fog, c ? c.fog : 0);
      g.uniform1f(uni.showB, c && c.showB ? 1 : 0);
      g.uniform1f(uni.za, c ? c.zoomA : 1);
      g.uniform1f(uni.zb, c ? c.zoomB : 1);
      g.uniform3f(uni.light, ...(c ? c.light : ([1, 1, 1] as [number, number, number])));
      g.uniform3f(uni.shade, ...(c ? c.shade : ([0, 0, 0] as [number, number, number])));
      g.uniform2f(uni.dir, ...(c ? c.dir : ([0, 0] as [number, number])));
      g.uniform2f(uni.from, ...(c ? c.from : ([0, 0] as [number, number])));
      g.uniform1f(uni.soft, c ? c.soft : 0);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      return true;
    },
    dispose() {
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
