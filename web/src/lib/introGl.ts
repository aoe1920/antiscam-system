export type GlLayer = { el: HTMLVideoElement; scale: number; x: number; y: number };
export type GlShot = { a: GlLayer; b: GlLayer | null; t: number; mode: number };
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
uniform int uMode;

const float PI = 3.14159265;

vec2 cover(vec2 q, vec2 s, vec3 cam) {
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

float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

vec3 A(vec2 q) { return texture2D(uA, cover(q, uSA, uCA)).rgb; }
vec3 B(vec2 q) { return texture2D(uB, cover(q, uSB, uCB)).rgb; }

float key(float k, float t, float w) {
  float th = mix(1.0 + w, -w, t);
  return smoothstep(th - w, th + w, k);
}

vec3 blurA(vec2 q, float r) {
  vec3 c = A(q);
  for (int i = 0; i < 12; i++) {
    float a = float(i) / 12.0 * 2.0 * PI;
    c += A(q + vec2(cos(a), sin(a)) * r * (0.5 + 0.5 * mod(float(i), 2.0)));
  }
  return c / 13.0;
}

vec3 blurB(vec2 q, float r) {
  vec3 c = B(q);
  for (int i = 0; i < 12; i++) {
    float a = float(i) / 12.0 * 2.0 * PI;
    c += B(q + vec2(cos(a), sin(a)) * r * (0.5 + 0.5 * mod(float(i), 2.0)));
  }
  return c / 13.0;
}

void main() {
  vec2 q = v;
  float t = uT;
  vec3 col;

  if (uMode == 1) {
    vec2 c = vec2(0.5, 0.42);
    float z = 1.0 + t * t * 1.8;
    vec3 a = vec3(0.0);
    for (int i = 0; i < 8; i++) a += A(c + (q - c) / (z * (1.0 + float(i) * 0.018 * t)));
    a /= 8.0;
    vec3 b = B(c + (q - c) / (1.3 - 0.3 * t));
    float m = key(lum(a) * 0.7 + fbm(q * 3.0 + t) * 0.3, t, 0.18);
    col = mix(a, b, m) + vec3(sin(t * PI) * 0.12);
  } else if (uMode == 2) {
    vec3 a = A(q + vec2(0.0, t * 0.06));
    vec3 b = B(q - vec2(0.0, (1.0 - t) * 0.04));
    float m = key(lum(a) * 0.55 + fbm(q * 4.0 + vec2(t * 1.5, 0.0)) * 0.45, t, 0.16);
    col = mix(a, b, m);
  } else if (uMode == 3) {
    vec3 a0 = A(q);
    vec3 a = a0 * (1.0 + t * 2.4);
    vec3 b = B(q) * (1.0 + (1.0 - t) * 2.4);
    float m = key(lum(a0) * 0.8 + fbm(q * 2.0) * 0.2, t, 0.22);
    col = min(mix(a, b, m), vec3(1.0));
  } else if (uMode == 4) {
    float N = 14.0;
    float i = floor(q.x * N);
    float d = h(vec2(i, 3.0)) * 0.45;
    float lt = clamp((t - d) / 0.55, 0.0, 1.0);
    lt = lt * lt * (3.0 - 2.0 * lt);
    float off = lt * 1.15;
    float y = q.y - off;
    vec3 b = B(q + vec2(0.0, (1.0 - t) * 0.12));
    if (y >= 0.0) {
      col = A(vec2(q.x, y)) * (1.0 - 0.25 * lt);
    } else {
      float shade = 1.0 - 0.45 * exp(y * 18.0);
      col = b * shade;
    }
  } else if (uMode == 5) {
    vec2 w = vec2(fbm(q * 3.0 + t * 2.0), fbm(q * 3.0 + 7.3 - t * 2.0)) - 0.5;
    vec3 a = A(q + w * t * 0.28);
    vec3 b = B(q - w * (1.0 - t) * 0.28);
    float m = smoothstep(0.35, 0.65, t + (fbm(q * 2.5) - 0.5) * 0.7);
    col = mix(a, b, m);
  } else if (uMode == 6) {
    vec3 a = blurA(q, t * 0.03);
    a += pow(a, vec3(3.0)) * t * 1.6;
    vec3 b = blurB(q, (1.0 - t) * 0.03);
    float m = smoothstep(0.3, 0.7, t);
    col = min(mix(a, b, m), vec3(1.0));
  } else if (uMode == 7) {
    float e = t * t * (3.0 - 2.0 * t);
    float s = sin(t * PI) * 0.05;
    vec3 c = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float dy = (float(i) / 7.0 - 0.5) * s;
      float y = q.y + dy - e;
      c += mix(B(vec2(q.x, y + 1.0)), A(vec2(q.x, y)), smoothstep(-0.07, 0.07, y));
    }
    col = c / 8.0;
  } else {
    col = A(q);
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
    mode: u("uMode"),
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
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const hgt = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== hgt) {
        canvas.width = w;
        canvas.height = hgt;
      }
      if (!upload(0, s.a.el)) return false;
      const both = !!s.b && upload(1, s.b.el);
      g.viewport(0, 0, w, hgt);
      g.uniform2f(uni.res, w, hgt);
      g.uniform2f(uni.sa, s.a.el.videoWidth, s.a.el.videoHeight);
      g.uniform3f(uni.ca, ...cam(s.a));
      if (both && s.b) {
        g.uniform2f(uni.sb, s.b.el.videoWidth, s.b.el.videoHeight);
        g.uniform3f(uni.cb, ...cam(s.b));
      }
      g.uniform1f(uni.t, s.t);
      g.uniform1i(uni.mode, both ? s.mode : 0);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      return true;
    },
    dispose() {
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
