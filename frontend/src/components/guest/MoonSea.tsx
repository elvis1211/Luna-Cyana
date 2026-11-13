import { useEffect, useRef, useState } from 'react'

/**
 * Nền hero "trăng trên biển" động, vẽ bằng WebGL trên chính ảnh hero-moon.jpg:
 * - Biển: sóng fbm có phối cảnh (xa nhỏ, gần to), đốm lấp lánh sắc trên dải ánh trăng,
 *   gợn sáng tối theo sóng và sương mờ sát chân trời.
 * - Trời: sao nhấp nháy (chỉ các điểm sáng đơn lẻ), quầng sáng quanh trăng "thở" chậm, sương trôi gần chân trời.
 * - Cả khung: zoom rất chậm quanh mặt trăng + lệch nhẹ theo chuột, phủ tông teal và làm tối để chữ dễ đọc.
 * Không có WebGL thì canvas không hiện, ảnh tĩnh phía dưới vẫn hiển thị.
 * Bật "giảm chuyển động" thì chỉ vẽ một khung tĩnh (vẫn có tông màu), không chạy animation.
 */

/** Toạ độ trong hero-moon.jpg (tỉ lệ 0..1 theo kích thước ảnh, y tính từ mép trên) */
const MOON = { x: 0.497, y: 0.255, r: 0.255 }
const HORIZON = 0.562
/** Ảnh được co theo tối đa chiều cao này (px CSS): chân trời nằm ngay dưới cụm chữ, phần hero dài hơn là mặt biển */
const FIT_HEIGHT = 1100

const VERT = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_tex;
uniform vec2 u_res;     // kích thước canvas (px)
uniform vec2 u_img;     // kích thước ảnh (px)
uniform float u_fitH;   // chiều cao dùng để co ảnh (px) — cố định để hero cao thêm không đẩy chân trời xuống
uniform float u_time;
uniform vec2 u_mouse;   // -1..1, đã làm mượt
uniform float u_dpr;
const vec3 MOON = vec3(${MOON.x}, ${MOON.y}, ${MOON.r});
const float H = ${HORIZON};
const vec3 LUMA = vec3(0.299, 0.587, 0.114);

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return v;
}

void main() {
  float t = u_time;
  vec2 frag = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);   // gốc ở góc trên trái

  // Phủ kín khung (cover), neo theo mép trên để trăng nằm sau tiêu đề
  float scale = max(u_res.x / u_img.x, u_fitH / u_img.y);
  vec2 disp = u_img * scale;
  vec2 moonPx = vec2((u_res.x - disp.x) * 0.5, 0.0) + MOON.xy * disp;
  float zoom = 1.07 + 0.035 * sin(t * 0.045);
  vec2 uv = MOON.xy + (frag - moonPx - u_mouse * vec2(14.0, 8.0) * u_dpr) / (disp * zoom);
  float aspect = u_img.x / u_img.y;
  vec3 col;

  if (uv.y > H + 0.002) {
    // ---------- Biển ----------
    float d = uv.y - H;
    float near = smoothstep(0.0, 0.44, d);                       // 0 ở chân trời, 1 sát người xem
    vec2 q = vec2(uv.x * aspect * mix(70.0, 14.0, near), sqrt(d) * 95.0);
    // Dòng đối lưu: trôi từ trái sang phải + cuộn theo một vòng tròn chậm (trừ toạ độ = hoạ tiết dịch theo chiều dương)
    float spin = t * 0.35;
    vec2 swirl = vec2(cos(spin), sin(spin)) * 1.4;
    vec2 flow = vec2(t * 0.7, 0.0) + swirl;
    float w1 = fbm(q - flow);
    float w2 = fbm(q * 1.7 - flow * 1.3 + 4.0);
    vec2 off = vec2((w1 - 0.5) * 0.010, (w2 - 0.5) * 0.012) * (0.15 + near);
    off.y = max(off.y, -(d - 0.002));                            // không lấy màu bầu trời
    col = texture2D(u_tex, uv + off).rgb;

    // Dải ánh trăng: phân bố Gauss dưới mặt trăng, loe rộng dần về phía trước
    float colW = 0.035 + near * 0.16;
    float path = exp(-pow((uv.x - MOON.x) / colW, 2.0));

    // Đốm lấp lánh: nhỏ, sắc, loé lên rồi tắt trên đỉnh sóng
    vec2 gq = vec2(uv.x * aspect * mix(260.0, 70.0, near), sqrt(d) * 380.0);
    // Đốm sáng chạy cùng dòng đối lưu, nhanh hơn mặt nước một chút; hai lớp lệch pha vòng xoáy
    float g1 = noise(gq - vec2(t * 2.2, 0.0) - swirl * 2.6);
    float g2 = noise(gq * 1.9 - vec2(t * 3.0, 0.0) - vec2(-swirl.y, swirl.x) * 2.0 + 9.0);
    float glint = pow(g1 * g2, 6.0) * 40.0;
    col += vec3(0.85, 0.95, 1.0) * glint * path * (0.35 + near);

    col *= 0.94 + 0.12 * (w1 - 0.5) * (0.4 + near);              // gợn sáng tối theo sóng
    col = mix(col, vec3(0.62, 0.75, 0.84), exp(-d * 120.0) * 0.25); // sương mờ sát chân trời
  } else {
    // ---------- Bầu trời ----------
    col = texture2D(u_tex, uv).rgb;
    float dist = length((uv - MOON.xy) * vec2(aspect, 1.0));

    // Sao nhấp nháy: chỉ điểm sáng hơn hẳn xung quanh nên vùng trời sáng đều không bị chớp
    float lum = dot(col, LUMA);
    vec2 px = 4.0 / u_img;
    float around = 0.25 * (
      dot(texture2D(u_tex, uv + vec2(px.x, 0.0)).rgb, LUMA) +
      dot(texture2D(u_tex, uv - vec2(px.x, 0.0)).rgb, LUMA) +
      dot(texture2D(u_tex, uv + vec2(0.0, px.y)).rgb, LUMA) +
      dot(texture2D(u_tex, uv - vec2(0.0, px.y)).rgb, LUMA));
    float star = smoothstep(0.08, 0.2, lum - around);
    float away = smoothstep(MOON.z * 1.15, MOON.z * 1.35, dist);
    vec2 cell = floor(uv * vec2(160.0, 90.0));
    float tw = 0.35 + 0.65 * (0.5 + 0.5 * sin(t * (1.2 + hash(cell) * 2.5) + hash(cell + 3.1) * 6.283));
    col = mix(col, col * tw * 1.25, star * away);

    // Quầng sáng quanh trăng nở ra thu vào chậm
    float rim = max(dist - MOON.z, 0.0);
    float pulse = 0.5 + 0.5 * sin(t * 0.7);
    float halo = exp(-rim / (MOON.z * (0.22 + 0.06 * pulse))) * (0.10 + 0.06 * pulse);
    col += vec3(0.65, 0.85, 0.95) * halo * (away * 1.4 + (1.0 - away) * 0.25);

    // Sương trôi, dày dần về phía chân trời
    float band = smoothstep(H - 0.35, H, uv.y);
    float mist = fbm(vec2(uv.x * 3.0 + t * 0.018, uv.y * 9.0 - t * 0.006));
    col = mix(col, vec3(0.55, 0.72, 0.80), smoothstep(0.45, 0.85, mist) * band * 0.22);

    // Nâng sáng bầu trời + trăng một chút; nhạt dần về chân trời để không tạo vệt nối với mặt biển
    col *= 1.0 + 0.12 * smoothstep(H, H - 0.12, uv.y);
  }

  // Khung cao hơn ảnh thì phần dưới đáy ảnh mờ dần về tối thay vì kéo dãn hàng pixel cuối
  col *= smoothstep(1.0, 0.86, uv.y);

  // Tông màu thương hiệu: ngả teal + tối bớt cho tiêu đề nổi
  col = mix(col, col * vec3(0.72, 0.95, 1.0), 0.55);
  col *= 0.78;
  gl_FragColor = vec4(col, 1.0);
}`

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)
  if (!sh) return null
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.warn('[MoonSea] shader:', gl.getShaderInfoLog(sh))
    gl.deleteShader(sh)
    return null
  }
  return sh
}

export function MoonSea({ src, className = '' }: { src: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl || gl.isContextLost()) return

    const vs = compile(gl, gl.VERTEX_SHADER, VERT)
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
    const prog = gl.createProgram()
    if (!vs || !fs || !prog) return
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
    gl.useProgram(prog)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const aPos = gl.getAttribLocation(prog, 'a_pos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    const u = (name: string) => gl.getUniformLocation(prog, name)
    const uRes = u('u_res')
    const uImg = u('u_img')
    const uFitH = u('u_fitH')
    const uTime = u('u_time')
    const uMouse = u('u_mouse')
    const uDpr = u('u_dpr')
    gl.uniform1i(u('u_tex'), 0)

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 }
    const start = performance.now()
    let tex: WebGLTexture | null = null
    let raf = 0
    let visible = true
    let loaded = false
    let disposed = false

    const draw = (now: number) => {
      mouse.x += (mouse.tx - mouse.x) * 0.04
      mouse.y += (mouse.ty - mouse.y) * 0.04
      // Giữ thời gian trong khoảng nhỏ để không mất độ chính xác khi để trang mở lâu
      gl.uniform1f(uTime, still ? 0 : ((now - start) / 1000) % 3600)
      gl.uniform2f(uMouse, mouse.x, mouse.y)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
    const frame = (now: number) => {
      draw(now)
      raf = visible && !document.hidden && !disposed ? requestAnimationFrame(frame) : 0
    }
    const kick = () => {
      if (loaded && !still && !raf && visible && !document.hidden && !disposed) raf = requestAnimationFrame(frame)
    }
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr))
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      gl.viewport(0, 0, w, h)
      gl.uniform2f(uRes, w, h)
      gl.uniform1f(uFitH, Math.min(h, FIT_HEIGHT * dpr))
      gl.uniform1f(uDpr, dpr)
      // Khung tĩnh / đang dừng thì vẽ lại ngay để không bị méo khi đổi kích thước
      if (loaded && (still || !raf)) draw(performance.now())
    }

    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      if (disposed) return
      tex = gl.createTexture()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img)
      gl.uniform2f(uImg, img.naturalWidth, img.naturalHeight)
      loaded = true
      resize()
      draw(performance.now())
      setReady(true)
      kick()
    }
    img.src = src

    const onPointer = (e: PointerEvent) => {
      mouse.tx = (e.clientX / window.innerWidth) * 2 - 1
      mouse.ty = (e.clientY / window.innerHeight) * 2 - 1
    }
    if (!still) window.addEventListener('pointermove', onPointer, { passive: true })
    document.addEventListener('visibilitychange', kick)
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    // Cuộn khỏi hero thì ngừng vẽ cho nhẹ máy
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      kick()
    })
    io.observe(canvas)

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onPointer)
      document.removeEventListener('visibilitychange', kick)
      ro.disconnect()
      io.disconnect()
      // Không gọi loseContext(): canvas giữ nguyên context, StrictMode chạy lại effect sẽ nhận context đã chết.
      gl.deleteTexture(tex)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
    }
  }, [src])

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={`transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'} ${className}`}
    />
  )
}
