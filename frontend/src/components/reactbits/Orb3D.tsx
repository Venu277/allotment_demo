import React, { useEffect, useRef } from 'react';
import { Mesh, Program, Renderer, Triangle } from 'ogl';

interface Orb3DProps {
  theme: 'dark' | 'light';
  className?: string;
}

const VERT = `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

/**
 * Raymarched 3D spatial-glass torus/orb shader (inspired by React Bits LiquidChrome/Orb).
 * Gives a whisper-subtle Apple-keynote floating 3D object with crisp Fresnel rim light.
 */
const FRAG = `#version 300 es
precision highp float;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uPointer;
uniform float uLightMode;

out vec4 fragColor;

mat2 rot(float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c);
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float map(vec3 p) {
  float t = uTime * 0.42;
  vec3 q = p;
  q.xz *= rot(t * 0.45 + (uPointer.x - 0.5) * 1.15);
  q.yz *= rot(sin(t * 0.35) * 0.35 + (uPointer.y - 0.5) * 0.85);

  // Subtle organic glass sculpture (morphing sphere + tilted ring echoing a connected table pair)
  float dMain = length(q) - 0.82 - 0.045 * sin(q.x * 3.8 + t) * cos(q.y * 3.4 - t * 0.7);
  vec3 r = q;
  r.xy *= rot(0.55);
  vec2 ring = vec2(length(r.xz) - 1.24, r.y);
  float dRing = length(ring) - 0.055;

  // Two orbiting micro nodes (representing 2+2 table merge)
  vec3 a1 = vec3(cos(t * 0.9) * 1.24, sin(t * 0.9) * 0.02, sin(t * 0.9) * 1.24);
  a1.xy *= rot(-0.55);
  float dNode1 = length(q - a1) - 0.11;
  float dNode2 = length(q + a1) - 0.11;

  float d = smin(dMain, dRing, 0.22);
  d = smin(d, dNode1, 0.12);
  d = smin(d, dNode2, 0.12);
  return d;
}

vec3 calcNormal(vec3 p) {
  vec2 e = vec2(0.0025, 0.0);
  return normalize(vec3(
    map(p + e.xyy) - map(p - e.xyy),
    map(p + e.yxy) - map(p - e.yxy),
    map(p + e.yyx) - map(p - e.yyx)
  ));
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution.xy) / min(uResolution.x, uResolution.y);
  vec3 ro = vec3(0.0, 0.0, 3.85);
  vec3 rd = normalize(vec3(uv, -1.65));

  float dist = 0.0;
  float hit = 0.0;
  vec3 pos = ro;

  for (int i = 0; i < 64; i++) {
    pos = ro + rd * dist;
    float d = map(pos);
    if (d < 0.0025) {
      hit = 1.0;
      break;
    }
    if (dist > 7.5) break;
    dist += d * 0.92;
  }

  if (hit < 0.5) {
    fragColor = vec4(0.0);
    return;
  }

  vec3 n = calcNormal(pos);
  vec3 viewDir = -rd;
  float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 2.8);

  vec3 keyLight = normalize(vec3(0.7, 0.9, 0.8));
  vec3 fillLight = normalize(vec3(-0.8, -0.4, 0.6));
  float diffKey = max(dot(n, keyLight), 0.0);
  float diffFill = max(dot(n, fillLight), 0.0);
  float spec = pow(max(dot(reflect(-keyLight, n), viewDir), 0.0), 38.0);

  vec3 darkBase = vec3(0.06, 0.07, 0.11);
  vec3 darkRim = mix(vec3(0.26, 0.58, 1.0), vec3(0.84, 0.90, 1.0), fresnel);
  vec3 darkCol = darkBase + diffKey * vec3(0.16, 0.22, 0.34) + diffFill * vec3(0.08, 0.12, 0.18) + fresnel * darkRim * 0.85 + spec * vec3(0.95);

  vec3 lightBase = vec3(0.90, 0.92, 0.96);
  vec3 lightRim = mix(vec3(0.08, 0.42, 0.88), vec3(0.55, 0.68, 0.88), 0.5 + 0.5 * n.y);
  vec3 lightCol = lightBase + diffKey * vec3(0.18, 0.20, 0.24) - (1.0 - diffFill) * 0.06 + fresnel * lightRim * 0.48 + spec * vec3(1.0) * 0.9;

  vec3 col = mix(darkCol, lightCol, uLightMode);
  float alpha = mix(0.28 + fresnel * 0.72, 0.34 + fresnel * 0.54, uLightMode);
  fragColor = vec4(col, alpha);
}
`;

export const Orb3D: React.FC<Orb3DProps> = ({ theme, className = '' }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const uniformsRef = useRef<Record<string, { value: unknown }> | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: Renderer | null = null;
    try {
      renderer = new Renderer({
        webgl: 2,
        alpha: true,
        antialias: true,
        premultipliedAlpha: false,
        dpr: Math.min(window.devicePixelRatio || 1, 1.75),
      });
    } catch {
      return;
    }

    const gl = renderer.gl;
    gl.clearColor(0, 0, 0, 0);
    const canvas = gl.canvas;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    const geometry = new Triangle(gl);
    const program = new Program(gl, {
      vertex: VERT,
      fragment: FRAG,
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uResolution: { value: [container.offsetWidth || 400, container.offsetHeight || 400] },
        uPointer: { value: [0.5, 0.5] },
        uLightMode: { value: theme === 'dark' ? 0.0 : 1.0 },
      },
    });
    uniformsRef.current = program.uniforms;

    const mesh = new Mesh(gl, { geometry, program });
    const targetPtr = { x: 0.5, y: 0.5 };
    const currentPtr = { x: 0.5, y: 0.5 };

    const handleResize = () => {
      if (!container || !renderer) return;
      renderer.setSize(Math.max(1, container.offsetWidth), Math.max(1, container.offsetHeight));
      program.uniforms.uResolution.value = [gl.drawingBufferWidth, gl.drawingBufferHeight];
    };

    const handleMove = (e: PointerEvent) => {
      targetPtr.x = e.clientX / Math.max(1, window.innerWidth);
      targetPtr.y = 1.0 - e.clientY / Math.max(1, window.innerHeight);
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('pointermove', handleMove, { passive: true });

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      currentPtr.x += (targetPtr.x - currentPtr.x) * 0.05;
      currentPtr.y += (targetPtr.y - currentPtr.y) * 0.05;
      program.uniforms.uTime.value = (now - start) * 0.001;
      program.uniforms.uPointer.value = [currentPtr.x, currentPtr.y];
      renderer?.render({ scene: mesh });
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handleMove);
      if (canvas.parentNode === container) container.removeChild(canvas);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  useEffect(() => {
    if (uniformsRef.current) {
      uniformsRef.current.uLightMode.value = theme === 'dark' ? 0.0 : 1.0;
    }
  }, [theme]);

  return <div ref={containerRef} aria-hidden="true" className={`pointer-events-none ${className}`} />;
};
