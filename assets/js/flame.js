// AMOURÉ living candle: a pillar candle drawn live in WebGL. No video.
// The flame flickers on its own, leans and smokes when the cursor (or a finger) disturbs the air near it,
// and as the page scrolls the view dives into the flame until its light washes the screen cream.
//
// window.AmoureFlame.mount(canvas, { still }) → { setProgress(p), setLayout({ x, y, scale }), puff(), destroy() } or null
(function () {
  const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

  const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uWind;      // -1..1, sideways air on the flame
uniform float uSmoke;     // how much smoke rises
uniform float uZoom;      // 1 = whole candle, larger dives into the flame
uniform float uWash;      // 0..1 light fills the screen with cream
uniform float uFlick;     // extra flicker (scroll, gusts)
uniform vec3 uCandle;     // xy: wick top in scene units (1 = screen height), z: candle scale

const vec3 BG    = vec3(0.071, 0.060, 0.052);
const vec3 EMBER = vec3(1.0, 0.50, 0.20);
const vec3 CREAM = vec3(0.953, 0.925, 0.882);

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 screen = (frag - 0.5 * uRes) / uRes.y;          // y up, origin at centre, 1 = screen height
  float S = uCandle.z;
  vec2 wick = uCandle.xy;
  float t = uTime;

  // dive toward the middle of the flame
  vec2 focus = wick + vec2(0.0, 0.11 * S);
  vec2 uv = focus + (screen - focus) / uZoom;
  vec2 p = (uv - wick) / S;                            // candle space: wick top at 0, flame ~0.34 tall
  float aa = 1.6 / (uRes.y * S * uZoom);

  float fl = 0.86 + 0.14 * noise(vec2(t * 5.5, 1.3)) + 0.06 * (noise(vec2(t * 17.0, 4.1)) - 0.5);
  fl *= 1.0 + uFlick * (noise(vec2(t * 23.0, 7.7)) - 0.5);

  // ---- room: warm charcoal lit by the flame ----
  float d = length((uv - focus) * vec2(1.0, 1.1)) / S;
  vec3 col = BG;
  col += EMBER * (0.40 * exp(-d / 0.18) + 0.20 * exp(-d / 0.6) + 0.07 * exp(-d / 1.8)) * fl;

  // ---- floor: the candle stands on a surface that catches a little light ----
  float capY = -0.07, ry = 0.07, botY = -0.66, hw = 0.30;
  float floorY = botY;
  float onFloor = smoothstep(floorY + 0.06, floorY - 0.10, p.y);
  float fd = length(vec2(p.x * 0.5, (p.y - floorY) * 2.6));
  col += EMBER * 0.10 * exp(-fd * 2.0) * fl * onFloor;
  // soft contact shadow where the candle meets the surface
  col *= 1.0 - 0.6 * exp(-pow(p.x / 0.40, 2.0) - pow((p.y - floorY + 0.01) / 0.045, 2.0));

  // ---- the pillar ----
  float nx = p.x / hw;
  float inside = 1.0 - nx * nx;
  float bodyX = smoothstep(hw + aa, hw - aa, abs(p.x));
  float bottomCurve = botY - ry * sqrt(max(inside, 0.0));
  float inRect = bodyX * smoothstep(capY + aa, capY - aa, p.y) * smoothstep(bottomCurve - aa, bottomCurve + aa, p.y);
  float capR = length(vec2(nx, (p.y - capY) / ry));
  float inCap = smoothstep(1.0 + aa * 8.0, 1.0 - aa * 8.0, capR);
  float body = max(inRect, inCap);
  if (body > 0.0) {
    float cyl = sqrt(max(inside, 0.0));
    float depth = max(0.0, capY - p.y);
    vec3 wax = vec3(0.97, 0.87, 0.74);
    // side of the pillar: warm ivory, rounded by the light, glowing from inside near the top
    float sss = exp(-depth * 4.2) * fl;
    float shade = pow(cyl, 1.4);
    vec3 side = wax * (0.035 + 0.19 * shade) * (0.55 + 0.45 * exp(-depth * 1.2));
    side += vec3(1.0, 0.55, 0.24) * sss * (0.25 + 0.75 * shade) * 0.85;
    side += vec3(1.0, 0.62, 0.32) * exp(-depth * 14.0) * 0.35 * fl;          // bright band just under the rim
    side *= 1.0 - 0.06 * (noise(p * vec2(40.0, 9.0)) - 0.5);                  // faint wax texture
    // pool of melted wax: translucent amber, brightest under the flame; a lip of solid wax at the rim
    vec3 pool = mix(vec3(0.95, 0.52, 0.20), vec3(1.0, 0.84, 0.56), exp(-capR * 2.2)) * (0.62 + 0.38 * exp(-capR * 3.0)) * fl;
    pool += vec3(1.0, 0.9, 0.7) * exp(-pow(capR / 0.18, 2.0)) * 0.25 * fl;   // reflection of the flame
    pool = mix(pool, wax * (0.62 + 0.25 * fl) * vec3(1.0, 0.86, 0.72), smoothstep(0.80, 0.97, capR));
    vec3 waxCol = mix(side, pool, inCap);                 // the top face is the ellipse; below it, the side
    col = mix(col, waxCol, body);
  }

  // ---- wick ----
  float lean = uWind * 0.6;
  float wy = clamp((p.y - capY) / (0.04 - capY), 0.0, 1.0);
  float wx = p.x - lean * 0.05 * wy * wy;
  float wickM = smoothstep(0.008 + aa, 0.008 - aa, abs(wx)) * smoothstep(capY - 0.03, capY - 0.01, p.y) * step(p.y, 0.035);
  col = mix(col, mix(vec3(0.08, 0.05, 0.04), vec3(1.0, 0.45, 0.15), smoothstep(0.0, 0.04, p.y) * fl), wickM);

  // ---- flame ----
  float h = 0.34 * (0.93 + 0.12 * fl) * (1.0 + abs(uWind) * 0.12);
  vec2 q = p;
  float y0 = q.y / h;
  float sway = (noise(vec2(t * 1.3, 0.0)) - 0.5) * 0.08 + (noise(vec2(t * 3.4, 5.0)) - 0.5) * 0.035;
  float bend = (uWind * 0.85 + sway) * h;
  q.x -= bend * pow(max(y0, 0.0), 1.7);
  q.x += (fbm(vec2(q.y * 7.0 - t * 4.2, t * 0.8)) - 0.5) * 0.06 * smoothstep(0.15, 1.0, y0) * (1.0 + abs(uWind) * 2.0);
  float yy = q.y / h;
  float w = 0.088;
  float yc = 0.24;
  float ex, ey;
  if (yy < yc) { ex = q.x / w; ey = (yc - yy) / (yc + 0.10); }
  else {
    float k = clamp((yy - yc) / (1.0 - yc), 0.0, 1.0);
    ex = q.x / max(w * pow(1.0 - k * k, 1.15), 0.0015);   // zero slope at the shoulder, a fine point at the tip
    ey = k;
  }
  float core = length(vec2(ex, ey));
  float mask = smoothstep(1.0, 0.72, core) * smoothstep(1.08, 0.8, yy);
  vec3 fcol = mix(vec3(1.0, 0.40, 0.10), vec3(1.0, 0.76, 0.36), smoothstep(0.98, 0.55, core));
  fcol = mix(fcol, vec3(1.0, 0.97, 0.88), smoothstep(0.6, 0.12, core) * smoothstep(0.95, 0.25, yy));
  fcol *= 1.0 - 0.45 * smoothstep(0.14, 0.0, yy) * smoothstep(0.55, 0.0, abs(ex));     // dark zone around the wick
  fcol += vec3(0.22, 0.36, 1.0) * smoothstep(0.22, 0.0, yy) * smoothstep(1.0, 0.5, core) * smoothstep(0.25, 0.7, abs(ex)) * 0.7;
  col += fcol * mask * (1.05 + 0.15 * fl);
  col += vec3(1.0, 0.62, 0.30) * exp(-core * 1.6) * 0.22 * fl * smoothstep(1.4, 0.6, yy);

  // ---- smoke: thin wisps above the tip, more when the air is disturbed ----
  vec2 s = p - vec2(bend, h);
  if (s.y > -0.02 && uSmoke > 0.01) {
    s.x -= uWind * s.y * 0.9 + sin(s.y * 5.0 - t * 1.4) * 0.035 * s.y;
    float spread = 0.018 + s.y * 0.16;
    float n = fbm(vec2(s.x * 7.0 / (1.0 + s.y * 2.5), s.y * 3.2 - t * 0.95));
    float dens = exp(-pow(s.x / spread, 2.0)) * smoothstep(0.32, 0.78, n) * smoothstep(0.0, 0.1, s.y) * exp(-s.y * 1.3) * uSmoke;
    col = mix(col, vec3(0.62, 0.55, 0.49) * (0.6 + 0.4 * exp(-s.y)), clamp(dens, 0.0, 0.55));
  }

  // ---- specks of light drifting up through the glow ----
  vec2 g = screen * 14.0;
  g.y -= t * 0.35;
  vec2 cell = floor(g);
  float r = hash(cell);
  vec2 off = vec2(hash(cell + 1.3), hash(cell + 7.1)) - 0.5;
  off.x += sin(t * 0.6 + r * 6.28) * 0.18;
  float m = smoothstep(0.045, 0.0, length(fract(g) - 0.5 - off * 0.6)) * step(0.82, r);
  float near = exp(-length(screen - focus) / (0.5 * S + 0.2));
  col += vec3(1.0, 0.78, 0.52) * m * near * (0.4 + 0.6 * noise(vec2(t * 2.0, r * 50.0))) * (1.0 - uWash);

  // ---- frame ----
  col *= 1.0 - 0.38 * smoothstep(0.35, 1.05, length(screen * vec2(0.85, 1.0)));
  col = col / (1.0 + col * 0.18);                       // gentle tone map, keeps the core from clipping harshly
  col = mix(col, CREAM, uWash);
  col += (hash(frag + fract(t)) - 0.5) / 255.0;        // dither: no banding in the dark gradients
  gl_FragColor = vec4(col, 1.0);
}`;

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.warn("AMOURÉ flame:", gl.getShaderInfoLog(sh)); return null; }
    return sh;
  }

  function mount(canvas, { still = false } = {}) {
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
    if (!gl) return null;
    const vs = compile(gl, gl.VERTEX_SHADER, VERT), fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {};
    ["uRes", "uTime", "uWind", "uSmoke", "uZoom", "uWash", "uFlick", "uCandle"].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });

    const coarse = matchMedia("(pointer: coarse)").matches;
    let quality = coarse ? 1.0 : 1.35;          // render scale; drops itself if frames run slow
    const layout = { x: 0, y: 0.16, scale: 0.42 };
    const state = { wind: 0, windV: 0, smoke: 0.25, flick: 0, progress: 0, zoom: 1, wash: 0 };

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2) * quality / (coarse ? 1.4 : 1.6);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    }

    // the air: pointer movement near the flame pushes it; a spring brings it back upright
    let last = null;
    function onMove(e) {
      const now = performance.now();
      if (last) {
        const dt = Math.max(8, now - last.t);
        const vx = (e.clientX - last.x) / dt;            // px per ms
        const r = canvas.getBoundingClientRect();
        const fx = r.left + r.width / 2 + layout.x * r.height;
        const fy = r.top + r.height / 2 - (layout.y + 0.12 * layout.scale) * r.height;
        const dist = Math.hypot(e.clientX - fx, e.clientY - fy) / r.height;
        const reach = Math.exp(-dist / 0.22);
        state.windV += vx * reach * 1.6;
        state.flick = Math.min(1.2, state.flick + Math.abs(vx) * reach * 0.25);
      }
      last = { x: e.clientX, y: e.clientY, t: now };
    }
    const onLeave = () => { last = null; };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave);

    let raf = 0, running = false, prev = performance.now(), t = Math.random() * 100, slow = 0, frames = 0, gust = 4;
    function frame(now) {
      if (!running) return;
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      t += dt;

      // now and then a breath of air from nowhere, so it never looks frozen
      gust -= dt;
      if (gust < 0) { state.windV += (Math.random() - 0.5) * 1.4; gust = 3 + Math.random() * 5; }
      const a = -14 * state.wind - 3.2 * state.windV;
      state.windV += a * dt;
      state.wind = Math.max(-1, Math.min(1, state.wind + state.windV * dt));
      state.flick += (0 - state.flick) * Math.min(1, dt * 1.5);
      state.smoke += ((0.22 + Math.min(1.3, Math.abs(state.wind) * 2.2 + state.flick * 0.6)) - state.smoke) * Math.min(1, dt * 2);

      draw();

      // adaptive quality: if frames run long, render fewer pixels
      frames++;
      if (dt > 0.024) slow++;
      if (frames >= 90) {
        if (slow > 30 && quality > 0.55) { quality -= 0.15; resize(); }
        frames = 0; slow = 0;
      }
      raf = requestAnimationFrame(frame);
    }
    function draw() {
      resize();
      gl.uniform2f(U.uRes, canvas.width, canvas.height);
      gl.uniform1f(U.uTime, t);
      gl.uniform1f(U.uWind, state.wind);
      gl.uniform1f(U.uSmoke, state.smoke);
      gl.uniform1f(U.uZoom, state.zoom);
      gl.uniform1f(U.uWash, state.wash);
      gl.uniform1f(U.uFlick, state.flick);
      gl.uniform3f(U.uCandle, layout.x, layout.y, layout.scale);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function start() { if (running || still) return; running = true; prev = performance.now(); raf = requestAnimationFrame(frame); }
    function stop() { running = false; cancelAnimationFrame(raf); }

    // only burn while on screen
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()));
    io.observe(canvas);
    document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
    window.addEventListener("resize", () => { if (!running) draw(); });
    draw();

    const ease = (x) => x * x * x;
    return {
      setProgress(p) {
        state.progress = p;
        // into the flame first (so the screen is all bright core), then the light turns to cream
        state.zoom = 1 + ease(Math.min(1, Math.max(0, (p - 0.06) / 0.72))) * 15;
        state.wash = Math.min(1, Math.max(0, (p - 0.7) / 0.24));
        state.wash = state.wash * state.wash * (3 - 2 * state.wash);
        if (!running) draw();
      },
      setLayout(l) { Object.assign(layout, l); if (!running) draw(); },
      puff(strength = 1) { state.windV += (Math.random() < 0.5 ? -1 : 1) * 1.6 * strength; state.flick = Math.min(1.2, state.flick + 0.6 * strength); },
      get gl() { return gl; },
      destroy() { stop(); io.disconnect(); window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerleave", onLeave); }
    };
  }

  window.AmoureFlame = { mount };
})();
