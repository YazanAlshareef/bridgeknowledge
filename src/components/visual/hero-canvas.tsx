"use client";

import { useEffect, useRef } from "react";

/**
 * The animated hero surface.
 *
 * Hand-written WebGL rather than three.js on purpose. three.js is roughly
 * 150KB gzipped before a single shader is written, which is a poor trade for
 * one decorative panel on a page whose job is to start a school search — and
 * the audience is largely on mid-range phones over mobile data. This is about
 * 80 lines of GLSL and adds nothing to the dependency tree.
 *
 * It is DECORATIVE: `aria-hidden`, no text over it, and the page is complete
 * without it. If WebGL is unavailable, the canvas never mounts and the static
 * fallback stays.
 */

const VERTEX = `#version 300 es
in vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }
`;

/**
 * A lit, contoured surface — topographic lines over a shaded height field.
 */
const FRAGMENT = `#version 300 es
precision mediump float;

uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uLight;
uniform vec3 uAccent;

out vec4 fragColor;

/** Height field: three summed sines, enough to read as terrain without noise
    texture lookups. */
float surface(vec2 p) {
  return sin(p.x * 1.7 + uTime * 0.24) * 0.62
       + sin(p.y * 2.2 - uTime * 0.19) * 0.46
       + sin((p.x * 0.8 + p.y * 1.3) + uTime * 0.13) * 0.38;
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - uResolution) / max(uResolution.y, 1.0);
  vec2 p = vec2(uv.x * 2.0, uv.y * 1.6 + 0.4);

  float h = surface(p);

  // Finite-difference normal, for lighting that is actually dimensional
  // rather than a gradient pretending to be one.
  float e = 0.05;
  vec3 normal = normalize(vec3(
    surface(p - vec2(e, 0.0)) - surface(p + vec2(e, 0.0)),
    surface(p - vec2(0.0, e)) - surface(p + vec2(0.0, e)),
    e * 2.6
  ));

  vec3 lightDir = normalize(vec3(-0.42, 0.68, 0.60));
  float diffuse = clamp(dot(normal, lightDir), 0.0, 1.0);

  vec3 colour = mix(uDeep, uLight, 0.18 + diffuse * 0.78);

  /*
   * Contour lines.
   *
   * The lit surface alone rendered as a soft radial blur at this size — a
   * gradient blob, which is exactly the generated-looking default the project
   * design standard rules out. Contours give it structure and a reason to
   * exist: they read as maps and route-finding, which is what the product
   * does. fwidth() keeps each line one pixel wide however steep the slope
   * is, so nothing aliases into a moire.
   */
  float bands = h * 5.0;
  float dist = abs(fract(bands - 0.5) - 0.5) / max(fwidth(bands), 1e-4);
  float line = 1.0 - smoothstep(0.0, 1.4, dist);

  colour = mix(colour, uLight, line * 0.42);
  colour += uAccent * line * (0.10 + diffuse * 0.16);

  // A gentle darkening at the edges only, so the panel has no hard seam.
  // Deliberately weak: a strong radial falloff is what made this a blob.
  float edge = smoothstep(2.35, 0.85, length(uv * vec2(0.62, 1.0)));
  colour = mix(uDeep, colour, clamp(edge + 0.42, 0.0, 1.0));

  // Ordered dither. Without it, a smooth gradient in 8-bit colour bands
  // visibly across a wide panel.
  float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  colour += (dither - 0.5) / 255.0;

  fragColor = vec4(colour, 1.0);
}
`;

/** `#rrggbb` or `rgb(r g b)` from a custom property, to linear-ish 0–1. */
function readColour(value: string, fallback: [number, number, number]) {
  const hex = value.trim().match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  const rgb = value.match(/(\d+(?:\.\d+)?)/g);
  if (rgb && rgb.length >= 3) {
    return rgb.slice(0, 3).map((c) => Number(c) / 255);
  }
  return fallback;
}

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export default function HeroCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      // The panel is redrawn every frame, so there is nothing to preserve.
      preserveDrawingBuffer: false,
      powerPreference: "low-power",
    });
    if (!gl) return;

    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    if (!vertex || !fragment) return;

    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const uResolution = gl.getUniformLocation(program, "uResolution");
    const uTime = gl.getUniformLocation(program, "uTime");

    // Colours come from the design tokens, so the panel follows the brand and
    // the colour scheme instead of hard-coding a second palette.
    const styles = getComputedStyle(document.documentElement);
    const deep = readColour(
      styles.getPropertyValue("--bk-primary-subtle"),
      [0.06, 0.18, 0.17],
    );
    const light = readColour(
      styles.getPropertyValue("--bk-primary"),
      [0.05, 0.37, 0.34],
    );
    const accent = readColour(
      styles.getPropertyValue("--bk-accent"),
      [0.54, 0.34, 0.0],
    );
    gl.uniform3f(
      gl.getUniformLocation(program, "uDeep"),
      ...(deep as [number, number, number]),
    );
    gl.uniform3f(
      gl.getUniformLocation(program, "uLight"),
      ...(light as [number, number, number]),
    );
    gl.uniform3f(
      gl.getUniformLocation(program, "uAccent"),
      ...(accent as [number, number, number]),
    );

    let frame = 0;
    let running = true;

    const resize = () => {
      // Capped device pixel ratio: rendering a full-rate shader at 3x on a
      // phone burns battery for a decorative panel nobody is inspecting.
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.max(1, Math.floor(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.floor(canvas.clientHeight * ratio));
      if (canvas.width === width && canvas.height === height) return;
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.uniform2f(uResolution, width, height);
    };

    const start = performance.now();
    const render = (now: number) => {
      if (!running) return;
      resize();
      gl.uniform1f(uTime, (now - start) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);

    // Stop when the tab is hidden. An animation nobody can see is pure drain.
    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(frame);
      } else if (!running) {
        running = true;
        frame = requestAnimationFrame(render);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onVisibility);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 h-full w-full"
    />
  );
}
