import { useEffect, useRef } from 'react'

const VERT = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform float uDark;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    v += amp * vnoise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    amp *= 0.5;
  }
  return v;
}

float smoke(vec2 uv, vec2 mouse, float time) {
  vec2 sp = uv * 1.3;
  vec2 away = sp - mouse * 1.3;
  sp += normalize(away + 1e-4) * 0.12 * exp(-length(away) * 3.5);
  sp.y -= time * 0.6;
  vec2 q = vec2(fbm(sp + vec2(0.0, time)), fbm(sp + vec2(5.2, 1.3) - time * 0.7));
  vec2 r = vec2(fbm(sp + 2.6 * q + vec2(1.7, 9.2) + time * 0.5), fbm(sp + 2.6 * q + vec2(8.3, 2.8)));
  float s = fbm(sp + 2.4 * r);
  return smoothstep(0.42, 0.95, s) * (0.6 + 0.4 * q.x);
}

float height(vec2 p, float t) {
  float h = 0.0;
  vec2 q = p;
  q += 0.35 * vec2(sin(p.y * 1.3 + t * 0.7), cos(p.x * 1.1 - t * 0.5));
  h += sin(q.x * 1.6 + q.y * 0.7 + t * 1.1) * 0.6;
  h += sin(q.x * -0.9 + q.y * 1.9 - t * 0.8) * 0.35;
  return h;
}


void main() {
  vec2 uv = gl_FragCoord.xy / uRes.y;
  float t = uTime * 0.12;
  vec2 p = uv * 1.7;
  float e = 0.004;
  float h = height(p, t);
  float hx = height(p + vec2(e, 0.0), t) - h;
  float hy = height(p + vec2(0.0, e), t) - h;
  vec3 n = normalize(vec3(-hx / e * 0.42, -hy / e * 0.42, 1.0));
  vec2 m = uMouse * vec2(uRes.x / uRes.y, 1.0) * 1.7;
  vec3 L = normalize(vec3((m - p) * 0.08 + vec2(0.4, 0.3), 0.6));
  vec3 V = vec3(0.0, 0.0, 1.0);
  float diff = clamp(dot(n, L), 0.0, 1.0);
  vec3 H = normalize(L + V);
  float spec = pow(clamp(dot(n, H), 0.0, 1.0), 26.0);
  float sheen = pow(1.0 - abs(n.z), 1.4);
  float band = 0.5 + 0.5 * sin(h * 3.2);
  float dk = uDark;
  vec3 base = mix(vec3(0.68), vec3(0.03), dk);
  vec3 mid = mix(vec3(0.97), vec3(0.16), dk);
  vec3 hi = mix(vec3(1.0), vec3(0.78), dk);
  vec3 col = mix(base, mid, smoothstep(0.1, 1.0, diff) * 0.9 + band * 0.1);
  col += hi * spec * mix(0.1, 0.15, dk);
  col += sheen * mix(-0.08, 0.06, dk);
  float vig = smoothstep(1.35, 0.25, distance(gl_FragCoord.xy / uRes, vec2(0.5, 0.45)));
  col = mix(mix(vec3(0.9), vec3(0.0), dk), col, mix(0.55, 1.0, vig));
  vec2 muv = uMouse * vec2(uRes.x / uRes.y, 1.0);
  float sm = smoke(uv, muv, uTime * 0.05);
  col = mix(col, mix(vec3(0.5), vec3(0.8), dk), sm * mix(0.26, 0.18, dk) * vig);
  float dither = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
  col += (dither - 0.5) * (1.5 / 255.0);
  gl_FragColor = vec4(col, 1.0);
}
`

export function Silk() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const gl = canvas?.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' })
    if (!canvas || !gl) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      return s
    }
    const prog = gl.createProgram()!
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT))
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const uRes = gl.getUniformLocation(prog, 'uRes')
    const uTime = gl.getUniformLocation(prog, 'uTime')
    const uMouse = gl.getUniformLocation(prog, 'uMouse')
    const uDark = gl.getUniformLocation(prog, 'uDark')

    const SCALE = 0.4
    let lastDraw = 0
    let lastInput = performance.now()
    const resize = () => {
      canvas.width = Math.max(1, Math.round(window.innerWidth * SCALE))
      canvas.height = Math.max(1, Math.round(window.innerHeight * SCALE))
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(uRes, canvas.width, canvas.height)
    }

    const mouse = { x: 0.7, y: 0.75, tx: 0.7, ty: 0.75 }
    let dark = document.documentElement.classList.contains('dark') ? 1 : 0
    let darkTarget = dark
    const start = performance.now()
    const now = () => (performance.now() - start) / 1000

    let raf = 0
    const frame = (ts?: number) => {
      const t = ts ?? performance.now()
      const idle = t - lastInput > 8000
      const interval = idle ? 1000 / 15 : 1000 / 30
      if (!reduce && t - lastDraw < interval - 1) {
        if (!document.hidden) raf = requestAnimationFrame(frame)
        return
      }
      lastDraw = t
      mouse.x += (mouse.tx - mouse.x) * 0.08
      mouse.y += (mouse.ty - mouse.y) * 0.04
      dark += (darkTarget - dark) * 0.12
      gl.uniform1f(uTime, reduce ? 4 : now())
      gl.uniform2f(uMouse, mouse.x, mouse.y)
      gl.uniform1f(uDark, dark)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (!reduce && !document.hidden) raf = requestAnimationFrame(frame)
    }

    const onMove = (e: PointerEvent) => {
      lastInput = performance.now()
      mouse.tx = e.clientX / window.innerWidth
      mouse.ty = 1 - e.clientY / window.innerHeight
    }
    const onDown = () => {
      lastInput = performance.now()
    }
    const onVis = () => {
      cancelAnimationFrame(raf)
      if (!document.hidden) raf = requestAnimationFrame(frame)
    }
    const themeObserver = new MutationObserver(() => {
      darkTarget = document.documentElement.classList.contains('dark') ? 1 : 0
      if (reduce) {
        dark = darkTarget
        frame()
      }
    })

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown, { passive: true })
    document.addEventListener('visibilitychange', onVis)
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      document.removeEventListener('visibilitychange', onVis)
      themeObserver.disconnect()
    }
  }, [])

  return <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full" />
}
