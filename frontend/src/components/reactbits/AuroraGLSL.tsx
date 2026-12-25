import React, { useEffect, useRef } from 'react';
import { Color, Mesh, Program, Renderer, Triangle } from 'ogl';

interface AuroraGLSLProps {
  theme: 'dark' | 'light';
  className?: string;
}

const VERTEX_SHADER = `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uPointer;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform vec3 uBg;
uniform float uLightMode;

out vec4 fragColor;

// Simplex-inspired smooth value noise
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float val = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    val += amp * noise(p);
    p = rot * p * 2.02;
    amp *= 0.5;
  }
  return val;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution.xy;
  vec2 p = uv - 0.5;
  float aspect = uResolution.x / max(1.0, uResolution.y);
  p.x *= aspect;

  vec2 ptr = (uPointer - 0.5);
  ptr.x *= aspect;

  float t = uTime * 0.14;
  float n1 = fbm(p * 1.45 + vec2(t, -t * 0.6) + ptr * 0.25);
  float n2 = fbm(p * 1.9 - vec2(t * 0.8, t * 0.5) - ptr * 0.15 + n1 * 0.65);

  float ribbon = smoothstep(0.28, 0.82, n2);
  float radial = 1.0 - smoothstep(0.08, 1.15, length(p * vec2(0.75, 1.05)));

  vec3 grad = mix(uColorA, uColorB, smoothstep(-0.6, 0.6, p.x + n1 * 0.45));
  grad = mix(grad, uColorC, smoothstep(0.15, 0.85, n1));

  float intensity = mix(0.46, 0.28, uLightMode) * ribbon * (0.45 + 0.55 * radial);
  vec3 col = mix(uBg, grad, intensity);

  // Ultra subtle film grain to prevent gradient banding
  float grain = (hash(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * 0.012;
  col += grain;

  fragColor = vec4(col, 1.0);
}
`;

export const AuroraGLSL: React.FC<AuroraGLSLProps> = ({ theme, className = '' }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const uniformsRef = useRef<Record<string, { value: unknown }> | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: Renderer | null = null;
    try {
      renderer = new Renderer({
        webgl: 2,
        alpha: false,
        antialias: true,
        dpr: Math.min(window.devicePixelRatio || 1, 1.75),
      });
    } catch {
      return;
    }

    const gl = renderer.gl;
    const canvas = gl.canvas;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    const isDark = theme === 'dark';
    const geometry = new Triangle(gl);
    const program = new Program(gl, {
      vertex: VERTEX_SHADER,
      fragment: FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uResolution: { value: [container.offsetWidth || 1, container.offsetHeight || 1] },
        uPointer: { value: [0.5, 0.5] },
        uBg: { value: new Color(isDark ? '#050507' : '#f5f5f7') },
        uColorA: { value: new Color(isDark ? '#1d2b4e' : '#c9dcfa') },
        uColorB: { value: new Color(isDark ? '#17384e' : '#d6eaf5') },
        uColorC: { value: new Color(isDark ? '#2a2a38' : '#e4e7ee') },
        uLightMode: { value: isDark ? 0.0 : 1.0 },
      },
    });
    uniformsRef.current = program.uniforms;

    const mesh = new Mesh(gl, { geometry, program });
    const targetPtr = { x: 0.5, y: 0.5 };
    const currentPtr = { x: 0.5, y: 0.5 };

    const handleResize = () => {
      if (!container || !renderer) return;
      const w = Math.max(1, container.offsetWidth);
      const h = Math.max(1, container.offsetHeight);
      renderer.setSize(w, h);
      program.uniforms.uResolution.value = [gl.drawingBufferWidth, gl.drawingBufferHeight];
    };

    const handlePointerMove = (e: PointerEvent) => {
      targetPtr.x = e.clientX / Math.max(1, window.innerWidth);
      targetPtr.y = 1.0 - e.clientY / Math.max(1, window.innerHeight);
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    let rafId = 0;
    const start = performance.now();
    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      currentPtr.x += (targetPtr.x - currentPtr.x) * 0.04;
      currentPtr.y += (targetPtr.y - currentPtr.y) * 0.04;
      program.uniforms.uTime.value = (now - start) * 0.001;
      program.uniforms.uPointer.value = [currentPtr.x, currentPtr.y];
      renderer?.render({ scene: mesh });
    };
    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      if (canvas.parentNode === container) container.removeChild(canvas);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  useEffect(() => {
    const u = uniformsRef.current;
    if (!u) return;
    const isDark = theme === 'dark';
    u.uBg.value = new Color(isDark ? '#050507' : '#f5f5f7');
    u.uColorA.value = new Color(isDark ? '#1d2b4e' : '#c9dcfa');
    u.uColorB.value = new Color(isDark ? '#17384e' : '#d6eaf5');
    u.uColorC.value = new Color(isDark ? '#2a2a38' : '#e4e7ee');
    u.uLightMode.value = isDark ? 0.0 : 1.0;
  }, [theme]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    />
  );
};
