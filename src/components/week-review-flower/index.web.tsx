// The blooming flower (web), drawn with WebGL — no 3D library. Every petal is a smooth curved
// sheet; the vertex shader bends it (cupped, rounded tip, the tip curling back as it opens) and
// unfolds it from a closed bud, outer layers first. The fragment shader gives it a silky, pearly
// finish: soft light through the petal, a sheen that shifts colour with the viewing angle, and
// darker folds near the heart. A soft shadow sits on the "floor" below.
import { createElement, useEffect, useState } from "react";
import { View } from "react-native";
import { flowerPetals, SEG_U, SEG_V } from "@/lib/flower";

const BLOOM_MS = 4200;

const VERT = `
attribute vec2 a_uv;        // u: base→tip 0..1, v: across -1..1
attribute vec4 a_shape;     // layer, angle, delay, len
attribute vec2 a_shape2;    // width, tilt
attribute vec3 a_base;
attribute vec3 a_tip;
uniform float u_p;          // bloom progress 0..1
uniform float u_spin;
uniform float u_aspect;
varying vec3 v_normal;
varying vec3 v_pos;
varying vec3 v_color;
varying float v_u;
varying float v_layer;

mat3 rotX(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
mat3 rotY(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
mat3 rotZ(float a){ float c=cos(a), s=sin(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }

float ease(float x){ x = clamp(x, 0., 1.); return 1. - pow(1. - x, 3.); }

vec3 petal(float u, float v){
  float layer = a_shape.x, angle = a_shape.y, delay = a_shape.z, len = a_shape.w;
  float width = a_shape2.x, tilt = a_shape2.y;
  float open = ease((u_p - delay) / 0.55);
  float grow = 0.35 + 0.65 * ease(u_p / 0.6);
  float L = len * grow;
  // Teardrop outline: narrow at the base, broad and round at the tip.
  float w = width * grow * pow(sin(3.14159 * (0.015 + 0.985 * u)), 0.5) * (0.5 + 0.5 * u);
  float x = v * w;
  float y = L * u;
  // Cupped across, and the tip rolls back as the petal opens.
  float z = -0.9 * v * v * w * (1. - 0.35 * u) - 0.55 * L * u * u * open * (0.4 + 0.6 * layer);
  vec3 q = vec3(x, y, z);
  // A gentle sideways swirl, stronger on the outer petals.
  q = rotY(0.55 * u * open * (0.3 + 0.7 * layer)) * q;
  // Bud → open: lean away from the centre.
  q = rotX(0.12 + tilt * open) * q;
  q = rotY(angle + u_spin * (0.6 + 0.4 * (1. - layer))) * q;
  // Look into the flower from a little above.
  return rotZ(-0.12) * rotX(0.95) * q;
}

void main(){
  float u = a_uv.x, v = a_uv.y;
  vec3 p = petal(u, v);
  vec3 du = petal(min(1., u + 0.01), v) - petal(max(0., u - 0.01), v);
  vec3 dv = petal(u, min(1., v + 0.02)) - petal(u, max(-1., v - 0.02));
  v_normal = normalize(cross(du, dv));
  v_pos = p;
  v_u = u;
  v_layer = a_shape.x;
  v_color = mix(a_base, a_tip, smoothstep(0.35, 1.05, u));
  float persp = 3.4 / (3.4 - p.z);
  gl_Position = vec4(p.x * persp / u_aspect * 0.7, (p.y * 0.7 + 0.02) * persp, -p.z * 0.25, 1.);
}`;

const FRAG = `
precision highp float;
varying vec3 v_normal;
varying vec3 v_pos;
varying vec3 v_color;
varying float v_u;
varying float v_layer;

void main(){
  vec3 n = normalize(v_normal);
  vec3 viewDir = vec3(0., 0., 1.);
  bool back = dot(n, viewDir) < 0.;
  if (back) n = -n;                            // both sides of the petal
  vec3 L1 = normalize(vec3(-0.5, 0.8, 0.7));   // key light, upper left
  vec3 L2 = normalize(vec3(0.7, -0.2, 0.6));   // soft fill
  float diff = 0.45 * max(dot(n, L1), 0.) + 0.2 * max(dot(n, L2), 0.) + 0.55;
  // Light through the thin petal near the edges.
  float translucent = 0.18 * pow(1. - abs(dot(n, viewDir)), 1.5);
  // Silky highlight.
  vec3 h = normalize(L1 + viewDir);
  float spec = 0.35 * pow(max(dot(n, h), 0.), 28.);
  // Pearly sheen: shifts from champagne to lilac-rose with the angle.
  float fres = pow(1. - max(dot(n, viewDir), 0.), 2.2);
  vec3 pearl = mix(vec3(0.98, 0.90, 0.84), vec3(0.86, 0.72, 0.90), 0.5 + 0.5 * sin(fres * 5.0 + v_u * 3.0));
  // Deeper colour in the folds near the heart.
  // Near the heart the colour deepens towards wine (not grey).
  float heart = 1. - smoothstep(0., 0.4, v_u);
  vec3 col = mix(v_color, vec3(0.55, 0.16, 0.26), 0.45 * heart * (1. - 0.5 * v_layer)) * diff + translucent * v_color + spec * vec3(1., 0.97, 0.95);
  // The underside glows a little pinker (light coming through), never grey.
  if (back) col = mix(col, v_color * vec3(1.05, 0.92, 0.97), 0.35);
  col = mix(col, pearl, 0.28 * fres);
  gl_FragColor = vec4(pow(col, vec3(0.95)), 1.);
}`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader");
  return sh;
}

/** All petals as one indexed mesh, with each petal's layout baked into its vertices. */
function buildMesh() {
  const petals = flowerPetals();
  const per = (SEG_U + 1) * (SEG_V + 1);
  const data: number[] = []; // uv(2) shape(4) shape2(2) base(3) tip(3) = 14
  const idx: number[] = [];
  petals.forEach((pt, n) => {
    for (let a = 0; a <= SEG_U; a++)
      for (let b = 0; b <= SEG_V; b++)
        data.push(a / SEG_U, -1 + (2 * b) / SEG_V, pt.layer, pt.angle, pt.delay, pt.len, pt.width, pt.tilt, ...pt.base, ...pt.tip);
    const o = n * per;
    for (let a = 0; a < SEG_U; a++)
      for (let b = 0; b < SEG_V; b++) {
        const i = o + a * (SEG_V + 1) + b;
        idx.push(i, i + SEG_V + 1, i + 1, i + 1, i + SEG_V + 1, i + SEG_V + 2);
      }
  });
  return { data: new Float32Array(data), idx: new Uint32Array(idx) };
}

export function BloomingFlower({ size, delay = 0, still = false }: { size: number; delay?: number; still?: boolean }) {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const dpr = typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1);
  const W = size, H = Math.round(size * 1.05);
  useEffect(() => {
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { antialias: true, premultipliedAlpha: false, alpha: true });
    if (!gl || !gl.getExtension("OES_element_index_uint")) return;
    let raf = 0;
    try {
      const prog = gl.createProgram()!;
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link");
      gl.useProgram(prog);
      const { data, idx } = buildMesh();
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      const F = 4, stride = 14 * F;
      ([["a_uv", 2, 0], ["a_shape", 4, 2], ["a_shape2", 2, 6], ["a_base", 3, 8], ["a_tip", 3, 11]] as const).forEach(([name, n, off]) => {
        const loc = gl.getAttribLocation(prog, name);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride, off * F);
      });
      const uP = gl.getUniformLocation(prog, "u_p");
      const uSpin = gl.getUniformLocation(prog, "u_spin");
      gl.uniform1f(gl.getUniformLocation(prog, "u_aspect"), W / H);
      gl.enable(gl.DEPTH_TEST);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      const start = performance.now() + delay;
      const draw = (now: number) => {
        const ms = Math.max(0, now - start);
        gl.uniform1f(uP, still ? 1 : Math.min(1, ms / BLOOM_MS));
        gl.uniform1f(uSpin, still ? 0 : ms / 9000);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);
        if (!still) raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
    } catch {
      /* no WebGL here: the page shows without the flower */
    }
    return () => cancelAnimationFrame(raf);
  }, [canvas, W, H, delay, still]);
  return (
    <View style={{ width: W, height: H * 1.08, alignItems: "center" }}>
      {createElement("canvas", { ref: setCanvas, width: Math.round(W * dpr), height: Math.round(H * dpr), "aria-hidden": true, style: { width: W, height: H, display: "block", position: "relative", zIndex: 1 } })}
      {/* Soft shadow on the floor. */}
      <View
        style={{
          position: "absolute",
          bottom: 0,
          width: W * 0.7,
          height: H * 0.12,
          borderRadius: 999,
          ...({ backgroundImage: "radial-gradient(ellipse at center, rgba(95,55,50,0.22) 0%, rgba(95,55,50,0) 70%)" } as object),
        }}
      />
    </View>
  );
}
