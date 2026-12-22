/* X Banner: free editor. Runs fully in the browser. No uploads, no keys, no server. */
(() => {
  "use strict";
  const W = 1500, H = 500;
  const SYS = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
  const EMO = ',"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji"';
  const FONTS = [
    ["Inter","sans",[400,700]],["Poppins","sans",[400,700]],["Montserrat","sans",[400,700]],["Nunito","sans",[400,700]],["Space Grotesk","sans",[400,700]],
    ["Playfair Display","serif",[400,700]],["Merriweather","serif",[400,700]],["Lora","serif",[400,700]],["DM Serif Display","serif",[400]],
    ["Archivo Black","display",[400]],["Abril Fatface","display",[400]],["Lilita One","display",[400]],["Righteous","display",[400]],["Bungee","display",[400]],
    ["Bebas Neue","condensed",[400]],["Anton","condensed",[400]],["Oswald","condensed",[400,700]],["Barlow Condensed","condensed",[400,700]],
    ["Caveat","script",[400,700]],["Pacifico","script",[400]],["Dancing Script","script",[400,700]],["Kalam","script",[400,700]],["Gloria Hallelujah","script",[400]],["Shadows Into Light","script",[400]],
    ["JetBrains Mono","mono",[400,700]],["Space Mono","mono",[400,700]]
  ];
  const CATS = [["sans","Sans-serif"],["serif","Serif"],["display","Display and bold"],["condensed","Condensed"],["script","Handwriting and script"],["mono","Monospace"]];
  const PALETTE = [["Black","#000000"],["Dark grey","#3f3f46"],["Grey","#9ca3af"],["Light grey","#e5e7eb"],["White","#ffffff"],
    ["Red","#dc1f2e"],["Bright red","#ff3b4a"],["Orange","#ea580c"],["Amber","#f59e0b"],["Yellow","#facc15"],
    ["Lime","#84cc16"],["Green","#15803d"],["Mint","#4ade80"],["Teal","#0d9488"],["Cyan","#06b6d4"],
    ["Blue","#2563eb"],["Sky","#60a5fa"],["Navy","#1e3a8a"],["Purple","#9333ea"],["Pink","#ec4899"],["Brown","#7c4a2d"]];
  const EMOJIS = ["\u2728","\uD83D\uDD25","\uD83D\uDE80","\uD83D\uDCA1","\uD83C\uDFAF","\u2764\uFE0F","\uD83D\uDC4D","\uD83D\uDE0E","\uD83E\uDD16","\uD83E\uDDE0","\uD83C\uDFA8","\uD83D\uDCF7","\uD83C\uDFB5","\uD83D\uDCAC","\u2705","\u26A1","\uD83C\uDF0D","\uD83C\uDFC6","\uD83D\uDCBB","\uD83D\uDCC8","\uD83D\uDD14","\u2615","\uD83C\uDF31","\u2B50"];
  const MAX_EL = 40, MAX_IMG_SIDE = 2400;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const k in attrs || {}) { if (k === "text") n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]); }
    for (const c of kids) if (c) n.append(c);
    return n;
  }
  const canvas = $("bn-canvas"), ctx = canvas.getContext("2d");
  const overlay = $("bn-overlay"), statusEl = $("bn-status");
  function say(msg) { statusEl.textContent = ""; requestAnimationFrame(() => { statusEl.textContent = msg; }); }

  /* ---------- state and history ---------- */
  let state = { bg: null, els: [], sel: null, seq: 1 };
  const imgs = {}; let imgSeq = 1;
  const BUILTIN = { "ex-500-bg": "/banner/example-500-bg.webp" };
  function loadBuiltins() {
    return Promise.all(Object.entries(BUILTIN).map(([id, url]) => new Promise((res) => {
      if (imgs[id]) return res();
      const im = new Image(); im.onload = () => { imgs[id] = im; res(); }; im.onerror = () => res(); im.src = url;
    })));
  }
  const hist = [], redoS = []; let last = "", ct = 0;
  const snap = () => JSON.stringify({ bg: state.bg, els: state.els, sel: state.sel, seq: state.seq }, (k, v) => (k[0] === "_" ? undefined : v));
  function syncHist() { $("bn-undo").disabled = !hist.length; $("bn-redo").disabled = !redoS.length; }
  function commit() {
    clearTimeout(ct);
    const s = snap(); if (s === last) return;
    hist.push(last); if (hist.length > 80) hist.shift();
    last = s; redoS.length = 0; syncHist();
  }
  function later() { clearTimeout(ct); ct = setTimeout(commit, 450); }
  function restore(s) { const o = JSON.parse(s); state = { bg: o.bg, els: o.els, sel: o.sel, seq: o.seq }; refresh(true); }
  function undo() { commit(); if (!hist.length) return; redoS.push(last); last = hist.pop(); restore(last); syncHist(); say("Undone."); }
  function redo() { if (!redoS.length) return; hist.push(last); last = redoS.pop(); restore(last); syncHist(); say("Redone."); }
  const byId = (id) => state.els.find((e) => e.id === id);
  const sel = () => byId(state.sel);

  /* ---------- elements ---------- */
  function base(type, o) { return Object.assign({ id: state.seq++, type, cx: 750, cy: 250, w: 300, h: 100, rot: 0, op: 100, lock: false, shadow: false }, o); }
  function newText(o) { return base("text", Object.assign({ text: "Your text", font: "Inter", size: 72, bold: true, italic: false, align: "left", color: "#ffffff", ow: 0, oc: "#000000", autoH: true, lock: false, w: 600, h: 90 }, o)); }
  function newShape(kind, o) {
    const d = { rect: { w: 360, h: 200, rad: 8 }, ellipse: { w: 240, h: 240, rad: 0 }, line: { w: 500, h: 8, rad: 0 }, star: { w: 220, h: 220, rad: 0 } }[kind];
    return base("shape", Object.assign({ kind, fill: "#dc1f2e", nofill: false, stroke: "#ffffff", sw: 0 }, d, o));
  }
  function newImage(src, o) { return base("image", Object.assign({ src, rad: 0, blur: 0, bright: 100, gray: 0, name: "Photo" }, o)); }
  function labelOf(e) {
    if (e.type === "text") { const t = e.text.replace(/\s+/g, " ").trim(); return "Text: " + (t.length > 28 ? t.slice(0, 28) + "\u2026" : t || "(empty)"); }
    if (e.type === "image") return "Photo";
    return { rect: "Rectangle", ellipse: "Circle", line: "Line", star: "Star" }[e.kind];
  }
  function add(e, atBack) {
    if (state.els.length >= MAX_EL) { say("That is a lot already. Delete something first."); return null; }
    if (atBack) state.els.unshift(e); else state.els.push(e);
    state.sel = e.id; refresh(true); commit(); return e;
  }

  /* ---------- fonts ---------- */
  const fontInfo = (name) => FONTS.find((f) => f[0] === name);
  const family = (name) => (name === "System" ? SYS : '"' + name + '",' + SYS) + EMO;
  const fontStr = (e) => (e.italic ? "italic " : "") + (e.bold ? "700" : "400") + " " + Math.round(e.size) + "px " + family(e.font);
  const pending = new Set(), fontDone = new Set();
  const fontSpec = (e) => (e.bold ? "700" : "400") + " 40px " + family(e.font);
  function loadFont(e) {
    if (e.font === "System") return Promise.resolve();
    const spec = fontSpec(e);
    if (fontDone.has(spec)) return Promise.resolve();
    return document.fonts.load(spec, e.text || "A").then(() => { fontDone.add(spec); }, () => { fontDone.add(spec); });
  }
  function ensureFonts() {
    state.els.forEach((e) => {
      if (e.type !== "text" || e.font === "System") return;
      const spec = fontSpec(e);
      if (!fontDone.has(spec) && !pending.has(spec)) { pending.add(spec); loadFont(e).then(() => { pending.delete(spec); refresh(); }); }
      if (e.runs && e.font !== "System") {
        const rs = "400 40px " + family(e.font);
        if (!fontDone.has(rs) && !pending.has(rs)) { pending.add(rs); document.fonts.load(rs, "A").then(() => { fontDone.add(rs); pending.delete(rs); refresh(); }, () => { fontDone.add(rs); pending.delete(rs); }); }
      }
    });
  }

  /* ---------- drawing ---------- */
  function setSpacing(e) { try { ctx.letterSpacing = (e.ls || 0) + "px"; } catch (x) {} }
  const runFont = (e, r) => (e.italic ? "italic " : "") + ((r.bold == null ? e.bold : r.bold) ? "700" : "400") + " " + Math.round(e.size) + "px " + family(e.font);
  function runsWidth(e) {
    let w = 0; setSpacing(e);
    e.runs.forEach((r) => { ctx.font = runFont(e, r); w += ctx.measureText(r.t).width; });
    return w;
  }
  function drawRuns(e) {
    const total = runsWidth(e);
    let x = e.align === "left" ? -e.w / 2 : e.align === "right" ? e.w / 2 - total : -total / 2;
    if (e.ls) x += e.ls / 2;
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    const pass = (fn) => { if (!e.stretch) { fn(); return; } ctx.save(); ctx.scale(e.stretch, 1); fn(); ctx.restore(); };
    e.runs.forEach((r) => {
      ctx.font = runFont(e, r);
      const x0 = x;
      if (e.shadow) { if (e.glow) { ctx.shadowColor = e.glow; ctx.shadowBlur = e.glowBlur || 30; ctx.shadowOffsetY = 0; } else shadowOn(e.size * 0.22); }
      ctx.fillStyle = r.color || e.color;
      pass(() => { ctx.fillText(r.t, x0, 0); if (e.glow) ctx.fillText(r.t, x0, 0); });
      shadowOff();
      x += ctx.measureText(r.t).width;
    });
    setSpacing({ ls: 0 });
  }
  function wrap(e) {
    ctx.font = fontStr(e); setSpacing(e);
    const out = [];
    String(e.text || "").split("\n").forEach((para) => {
      const words = para.split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(""); return; }
      let line = "";
      const flush = () => { if (line) out.push(line); line = ""; };
      words.forEach((w) => {
        let next = line ? line + " " + w : w;
        if (ctx.measureText(next).width <= e.w || !line && ctx.measureText(w).width <= e.w) { line = next; return; }
        flush();
        if (ctx.measureText(w).width <= e.w) { line = w; return; }
        let chunk = "";
        for (const ch of w) { if (ctx.measureText(chunk + ch).width > e.w && chunk) { out.push(chunk); chunk = ch; } else chunk += ch; }
        line = chunk;
      });
      flush();
    });
    return out;
  }
  function fitAuto(e) { if (e.type === "text" && e.autoH) e.h = Math.max(e.size * 1.2, wrap(e).length * e.size * 1.2); }
  function rr(x, y, w, hh, r) { ctx.beginPath(); ctx.roundRect(x, y, w, hh, Math.max(0, Math.min(r, w / 2, hh / 2))); }
  function shadowOn(blur) { ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = blur; ctx.shadowOffsetY = blur * 0.3; }
  function shadowOff() { ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; }

  function drawBg() {
    const b = state.bg;
    if (b.kind === "solid") ctx.fillStyle = b.c1;
    else if (b.kind === "radial") {
      const gx = b.gx == null ? 1050 : b.gx; const g = ctx.createRadialGradient(gx, 250, 0, gx, 250, b.gr || 900); g.addColorStop(0, b.c1); g.addColorStop(1, b.c2); ctx.fillStyle = g;
    } else {
      const a = (b.angle * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a), len = Math.abs(W * dx) + Math.abs(H * dy);
      const g = ctx.createLinearGradient(W / 2 - (dx * len) / 2, H / 2 - (dy * len) / 2, W / 2 + (dx * len) / 2, H / 2 + (dy * len) / 2);
      g.addColorStop(0, b.c1); g.addColorStop(1, b.c2); ctx.fillStyle = g;
    }
    ctx.fillRect(0, 0, W, H);
    if (b.pattern !== "none") {
      ctx.save(); ctx.fillStyle = b.pc; ctx.strokeStyle = b.pc;
      if (b.pattern === "dots") { ctx.globalAlpha = 0.22; for (let y = 18; y < H; y += 36) for (let x = 18; x < W; x += 36) { ctx.beginPath(); ctx.arc(x, y, 3, 0, 6.2832); ctx.fill(); } }
      else if (b.pattern === "stripes") { ctx.globalAlpha = 0.12; ctx.lineWidth = 12; ctx.beginPath(); for (let x = -H; x < W + H; x += 48) { ctx.moveTo(x, H); ctx.lineTo(x + H, 0); } ctx.stroke(); }
      else if (b.pattern === "grid") { ctx.globalAlpha = 0.13; ctx.lineWidth = 2; ctx.beginPath(); for (let x = 0; x <= W; x += 50) { ctx.moveTo(x, 0); ctx.lineTo(x, H); } for (let y = 0; y <= H; y += 50) { ctx.moveTo(0, y); ctx.lineTo(W, y); } ctx.stroke(); }
      else if (b.pattern === "checks") { ctx.globalAlpha = 0.10; for (let y = 0; y < H; y += 50) for (let x = 0; x < W; x += 50) if (((x + y) / 50) % 2 === 0) ctx.fillRect(x, y, 50, 50); }
      ctx.restore();
    }
  }

  function processed(e) {
    const src = imgs[e.src]; if (!src) return null;
    if (!e.blur && e.bright === 100 && !e.gray) return src;
    const w = Math.max(2, Math.min(2000, Math.round(e.w))), hh = Math.max(2, Math.min(2000, Math.round(e.h)));
    const key = [e.src, w, hh, e.blur, e.bright, e.gray].join("|");
    if (e._pk === key && e._pc) return e._pc;
    const c = document.createElement("canvas"); c.width = w; c.height = hh;
    const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high";
    x.drawImage(src, 0, 0, w, hh);
    if (e.blur > 0) {
      const f = Math.max(2, e.blur), t1 = document.createElement("canvas"), t2 = document.createElement("canvas");
      t1.width = Math.max(2, Math.round(w / f)); t1.height = Math.max(2, Math.round(hh / f));
      t2.width = Math.max(2, Math.round(w / (f / 2.2))); t2.height = Math.max(2, Math.round(hh / (f / 2.2)));
      const a = t1.getContext("2d"), b = t2.getContext("2d"); a.imageSmoothingQuality = b.imageSmoothingQuality = "high";
      a.drawImage(c, 0, 0, t1.width, t1.height); b.drawImage(t1, 0, 0, t2.width, t2.height);
      x.clearRect(0, 0, w, hh); x.drawImage(t2, 0, 0, w, hh);
    }
    if (e.bright !== 100 || e.gray) {
      const d = x.getImageData(0, 0, w, hh), p = d.data, br = e.bright / 100, g = e.gray / 100;
      for (let i = 0; i < p.length; i += 4) {
        let r = p[i], gg = p[i + 1], b = p[i + 2];
        if (g) { const l = 0.299 * r + 0.587 * gg + 0.114 * b; r += (l - r) * g; gg += (l - gg) * g; b += (l - b) * g; }
        p[i] = Math.min(255, r * br); p[i + 1] = Math.min(255, gg * br); p[i + 2] = Math.min(255, b * br);
      }
      x.putImageData(d, 0, 0);
    }
    e._pk = key; e._pc = c; return c;
  }

  function starPath(w, hh) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.42 : 1;
      const x = Math.cos(a) * r * (w / 2), y = Math.sin(a) * r * (hh / 2);
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath();
  }

  function drawEl(e) {
    ctx.save();
    ctx.translate(e.cx, e.cy); ctx.rotate((e.rot * Math.PI) / 180); ctx.globalAlpha = e.op / 100;
    if (e.type === "text" && e.runs) {
      drawRuns(e);
    } else if (e.type === "text") {
      const lines = wrap(e), lh = e.size * 1.2, top = -(lines.length * lh) / 2;
      ctx.font = fontStr(e); setSpacing(e); ctx.textBaseline = "middle"; ctx.textAlign = e.align; ctx.lineJoin = "round";
      const x = e.align === "left" ? -e.w / 2 : e.align === "right" ? e.w / 2 : 0;
      const shift = e.ls ? (e.align === "center" ? e.ls / 2 : e.align === "right" ? e.ls : 0) : 0;
      lines.forEach((l, i) => {
        const y = top + (i + 0.5) * lh;
        const pass = (fn) => { if (!e.stretch) { fn(l, x + shift, y); return; } ctx.save(); ctx.scale(e.stretch, 1); fn(l, x + shift, y); ctx.restore(); };
        if (e.ow > 0) { ctx.lineWidth = e.ow * 2; ctx.strokeStyle = e.oc; pass((t, px, py) => ctx.strokeText(t, px, py)); }
        if (e.shadow) { if (e.glow) { ctx.shadowColor = e.glow; ctx.shadowBlur = e.glowBlur || 30; ctx.shadowOffsetY = 0; } else shadowOn(e.size * 0.22); }
        ctx.fillStyle = e.color;
        if (e.grad) { const g = ctx.createLinearGradient(0, -e.size * 0.5, 0, e.size * 0.5); g.addColorStop(0, e.color); g.addColorStop(1, e.grad); ctx.fillStyle = g; }
        const draw = (t, px, py) => { ctx.fillText(t, px, py); if (e.glow) ctx.fillText(t, px, py); };
        pass(draw); shadowOff();
      });
      setSpacing({ ls: 0 });
    } else if (e.type === "shape") {
      if (e.kind === "ellipse") { ctx.beginPath(); ctx.ellipse(0, 0, e.w / 2, e.h / 2, 0, 0, 6.2832); }
      else if (e.kind === "star") starPath(e.w, e.h);
      else if (e.kind === "line") rr(-e.w / 2, -e.h / 2, e.w, e.h, e.h / 2);
      else rr(-e.w / 2, -e.h / 2, e.w, e.h, (Math.min(e.w, e.h) * e.rad) / 100);
      if (e.shadow) shadowOn(24);
      if (!e.nofill || e.kind === "line") { ctx.fillStyle = e.fill; ctx.fill(); shadowOff(); }
      if (e.sw > 0 && e.kind !== "line") { ctx.lineWidth = e.sw; ctx.lineJoin = "round"; ctx.strokeStyle = e.stroke; ctx.stroke(); }
      shadowOff();
    } else {
      const src = processed(e);
      if (src) {
        const r = (Math.min(e.w, e.h) * e.rad) / 100;
        if (e.shadow) { shadowOn(30); rr(-e.w / 2, -e.h / 2, e.w, e.h, r); ctx.fillStyle = "#000"; ctx.fill(); shadowOff(); }
        rr(-e.w / 2, -e.h / 2, e.w, e.h, r); ctx.clip();
        ctx.imageSmoothingQuality = "high"; ctx.drawImage(src, -e.w / 2, -e.h / 2, e.w, e.h);
      }
    }
    ctx.restore();
  }
  function render() {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    drawBg(); state.els.forEach((e) => { fitAuto(e); drawEl(e); });
    ctx.restore();
  }

  /* ---------- overlay: select, move, resize, rotate ---------- */
  const nodes = new Map();
  const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
  const HD = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] };
  function makeNode(e) {
    const n = h("div", { class: "bn-hit", "aria-hidden": "true", "data-id": String(e.id) });
    return n;
  }
  function syncOverlay() {
    const seen = new Set();
    state.els.forEach((e, i) => {
      let n = nodes.get(e.id);
      if (!n) { n = makeNode(e); nodes.set(e.id, n); overlay.append(n); }
      seen.add(e.id);
      n.style.left = ((e.cx - e.w / 2) / W) * 100 + "%"; n.style.top = ((e.cy - e.h / 2) / H) * 100 + "%";
      n.style.width = (e.w / W) * 100 + "%"; n.style.height = (e.h / H) * 100 + "%";
      n.style.transform = "rotate(" + e.rot + "deg)";
      const s = e.id === state.sel;
      n.style.zIndex = s ? 200 : i + 1;
      n.classList.toggle("is-sel", s);
      const has = n.querySelector(".bn-h");
      if (s && !has) {
        HANDLES.forEach((k) => n.append(h("span", { class: "bn-h", "data-h": k, "aria-hidden": "true" })));
        n.append(h("span", { class: "bn-h bn-rot", "data-h": "rot", "aria-hidden": "true" }));
      } else if (!s && has) n.querySelectorAll(".bn-h").forEach((x) => x.remove());
      if (s) placeHandles(n, e);
    });
    const se = sel();
    overlay.classList.toggle("is-over", !!se && overflows(se));
    nodes.forEach((n, id) => { if (!seen.has(id)) { n.remove(); nodes.delete(id); } });
  }
  /* Keep handles of big items inside the visible canvas (the overlay clips everything outside it). */
  const corners = (e) => { const a = (e.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => { const lx = (x * e.w) / 2, ly = (y * e.h) / 2; return [e.cx + lx * c - ly * s, e.cy + lx * s + ly * c]; }); };
  const overflows = (e) => corners(e).some(([x, y]) => x < -1 || y < -1 || x > W + 1 || y > H + 1);
  function placeHandles(n, e) {
    const k = W / (canvas.getBoundingClientRect().width || W), m = 10 * k;
    const a = (e.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const toLocal = (x, y) => { const dx = x - e.cx, dy = y - e.cy; return [dx * c + dy * s, -dx * s + dy * c]; };
    const place = (el, lx, ly) => { el.style.left = ((lx + e.w / 2) / e.w) * 100 + "%"; el.style.top = ((ly + e.h / 2) / e.h) * 100 + "%"; };
    const clampPt = (lx, ly) => { const gx = e.cx + lx * c - ly * s, gy = e.cy + lx * s + ly * c;
      const x = clamp(gx, m, W - m), y = clamp(gy, m, H - m); return { x, y, l: toLocal(x, y), moved: x !== gx || y !== gy }; };
    /* On screen, handle touch areas are 42px; on small layers the middle ones would cover the centre. */
    const sw = e.w / k, sh = e.h / k;
    n.classList.toggle("is-short", sh < 84); n.classList.toggle("is-narrow", sw < 84); n.classList.toggle("is-tiny", sw < 50 && sh < 50);
    let nTop = null;
    n.querySelectorAll(".bn-h").forEach((el) => {
      const d = HD[el.dataset.h];
      if (d) { const q = clampPt((d[0] * e.w) / 2, (d[1] * e.h) / 2); place(el, q.l[0], q.l[1]); if (el.dataset.h === "n") nTop = q; return; }
      const q = clampPt(0, -e.h / 2 - 30 * k);
      el.classList.toggle("is-side", q.moved && !!nTop);
      if (!q.moved || !nTop) { place(el, q.l[0], q.l[1]); return; }
      /* No room above: put the turn handle beside the top handle, along the canvas edge. */
      const x = nTop.x + 40 * k <= W - m ? nTop.x + 40 * k : nTop.x - 40 * k, l = toLocal(x, nTop.y);
      place(el, l[0], l[1]);
    });
  }
  function pt(ev) { const r = canvas.getBoundingClientRect(), k = W / r.width; return { x: (ev.clientX - r.left) * k, y: (ev.clientY - r.top) * k }; }
  let drag = null;
  const snapAngle = (v, force) => {
    v = ((((v + 180) % 360) + 360) % 360) - 180;
    const n = Math.round(v / 45) * 45;
    return force !== false && Math.abs(v - n) <= 4 ? (n === -180 ? 180 : n) : Math.round(v);
  };
  function doResize(d, p, ev) {
    const e = d.e, s = d.s0, sx = HD[d.kind][0], sy = HD[d.kind][1];
    const r = (-s.rot * Math.PI) / 180, dx = p.x - d.start.x, dy = p.y - d.start.y;
    const lx = (sx * s.w) / 2 + dx * Math.cos(r) - dy * Math.sin(r), ly = (sy * s.h) / 2 + dx * Math.sin(r) + dy * Math.cos(r);
    const ax = (-sx * s.w) / 2, ay = (-sy * s.h) / 2, minH = e.type === "shape" && e.kind === "line" ? 2 : 12;
    let nw = sx ? Math.max(12, (lx - ax) * sx) : s.w, nh = sy ? Math.max(minH, (ly - ay) * sy) : s.h, size = s.size;
    const lock = e.lock !== ev.shiftKey;
    if (sx && sy && (lock || e.type === "text")) {
      const k = Math.max(nw / s.w, nh / s.h); nw = s.w * k; nh = s.h * k;
      if (e.type === "text") size = clamp(s.size * k, 8, 600);
    } else if (e.type === "text" && sy) e.autoH = false;
    e.w = nw; e.h = nh; if (e.type === "text") e.size = size;
    const cxl = ax + (sx * nw) / 2, cyl = ay + (sy * nh) / 2, a = (s.rot * Math.PI) / 180;
    e.cx = s.cx + cxl * Math.cos(a) - cyl * Math.sin(a); e.cy = s.cy + cxl * Math.sin(a) + cyl * Math.cos(a);
  }
  function onMove(ev) {
    if (!drag || ev.pointerId !== drag.pid) return;
    const p = pt(ev), e = drag.e, s = drag.s0;
    if (drag.kind === "move") {
      let x = s.cx + (p.x - drag.start.x), y = s.cy + (p.y - drag.start.y);
      if (Math.abs(x - W / 2) < 8) x = W / 2; if (Math.abs(y - H / 2) < 8) y = H / 2;
      e.cx = clamp(x, 0, W); e.cy = clamp(y, 0, H);
    } else if (drag.kind === "rot") {
      const ang = (q) => (Math.atan2(q.y - s.cy, q.x - s.cx) * 180) / Math.PI;
      e.rot = snapAngle(s.rot + ang(p) - ang(drag.start), !ev.altKey);
    } else doResize(drag, p, ev);
    refresh();
  }
  function onUp(ev) {
    if (!drag || ev.pointerId !== drag.pid) return;
    window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp);
    drag = null; commit();
  }
  overlay.addEventListener("pointerdown", (ev) => {
    const hit = ev.target.closest(".bn-hit"); if (!hit || (ev.pointerType === "mouse" && ev.button !== 0)) return;
    const e = byId(Number(hit.dataset.id)); if (!e) return;
    const hd = ev.target.closest("[data-h]");
    const changed = state.sel !== e.id; state.sel = e.id;
    drag = { kind: hd ? hd.dataset.h : "move", e, start: pt(ev), pid: ev.pointerId, s0: { cx: e.cx, cy: e.cy, w: e.w, h: e.h, rot: e.rot, size: e.size } };
    ev.preventDefault();
    window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onUp);
    if (changed) refresh(true);
  });
  overlay.addEventListener("click", (ev) => { if (ev.target === overlay && state.sel != null) { state.sel = null; refresh(true); } });
  /* Tap outside the banner (not on a control) deselects. Pointer events with a move threshold, so scrolling
     by finger or a drag that started in the preview never deselects; iOS does not fire click on plain elements. */
  const KEEP = "#bn-overlay, #bn-canvas, #bn-zone, #bn-sel, .bn-layers, .bn-fontlist, #bn-emoji-details, button, a, input, select, textarea, label, summary, [role=button], [role=option], [contenteditable], [tabindex]";
  let tap = null;
  const endTap = () => { tap = null; };
  document.addEventListener("pointerdown", (ev) => {
    tap = null;
    if (!ev.isPrimary || drag || state.sel == null || (ev.pointerType === "mouse" && ev.button !== 0)) return;
    if (!(ev.target instanceof Element) || ev.target.closest(KEEP)) return;
    tap = { pid: ev.pointerId, x: ev.clientX, y: ev.clientY, el: ev.target };
  });
  document.addEventListener("pointermove", (ev) => { if (tap && ev.pointerId === tap.pid && Math.hypot(ev.clientX - tap.x, ev.clientY - tap.y) > 10) endTap(); });
  document.addEventListener("pointercancel", endTap);
  window.addEventListener("scroll", endTap, { passive: true });
  document.addEventListener("pointerup", (ev) => {
    const t = tap; tap = null;
    if (!t || ev.pointerId !== t.pid || drag || state.sel == null || Math.hypot(ev.clientX - t.x, ev.clientY - t.y) > 10) return;
    /* The edit panel hides on deselect; keep what was tapped at the same spot on screen. */
    const top0 = t.el.getBoundingClientRect().top;
    state.sel = null; refresh(true);
    const dy = t.el.isConnected ? t.el.getBoundingClientRect().top - top0 : 0;
    if (Math.abs(dy) > 1) window.scrollBy({ top: dy, behavior: "instant" });
  });
  overlay.addEventListener("dblclick", (ev) => {
    const hit = ev.target.closest(".bn-hit"); const e = hit && byId(Number(hit.dataset.id));
    if (e && e.type === "text") { const t = $("bn-text"); t.focus(); t.select(); }
  });
  document.addEventListener("keydown", (ev) => {
    const e = sel(); if (!e || /INPUT|TEXTAREA|SELECT|SUMMARY/.test(document.activeElement.tagName) || document.activeElement.closest(".bn-fontlist")) return;
    const step = ev.shiftKey ? 10 : 1;
    const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[ev.key];
    if (mv && !ev.metaKey && !ev.ctrlKey) { ev.preventDefault(); e.cx = clamp(e.cx + mv[0], 0, W); e.cy = clamp(e.cy + mv[1], 0, H); refresh(); later(); }
    else if (ev.key === "Delete") { ev.preventDefault(); del(); }
    else if (ev.key === "Escape" && (!ui.fontList || ui.fontList.hidden)) { state.sel = null; refresh(true); }
  });
  let layersKey = "";
  function syncLayers() {
    const box = $("bn-layers-list"); if (!box) return;
    const key = state.els.map((e) => e.id + ":" + labelOf(e) + (e.id === state.sel ? "*" : "")).join("|");
    if (key === layersKey) return; layersKey = key;
    box.textContent = "";
    $("bn-layers-sum").textContent = "Layers (" + state.els.length + ")";
    state.els.slice().reverse().forEach((e) => {
      const b = h("button", { type: "button", class: "bn-layer", "aria-pressed": e.id === state.sel ? "true" : "false", text: labelOf(e) });
      b.addEventListener("click", () => { state.sel = e.id; refresh(true); });
      box.append(b);
    });
    if (!state.els.length) box.append(h("p", { class: "bn-hint", text: "Nothing on the banner yet." }));
  }

  /* ---------- colour control: swatches + free picker ---------- */
  const colours = {};
  function colourCtl(key, label, onPick) {
    const d = h("details", { class: "bn-col" });
    const chip = h("i", { class: "bn-chip", "aria-hidden": "true" }), hex = h("code", { text: "#000000" });
    d.append(h("summary", {}, chip, h("span", { text: label }), hex));
    const grid = h("div", { class: "bn-sw", role: "group", "aria-label": label + " swatches" });
    const native = h("input", { type: "color", name: "c-" + key, "aria-label": label + ", free colour picker", value: "#000000" });
    const hexIn = h("input", { type: "text", name: "h-" + key, class: "bn-hex", maxlength: "7", spellcheck: "false", autocomplete: "off", "aria-label": label + ", hex code", placeholder: "#rrggbb" });
    const btns = PALETTE.map(([n, c]) => {
      const b = h("button", { type: "button", class: "bn-swatch", "aria-label": n, title: n, "aria-pressed": "false" });
      b.style.background = c; b.dataset.c = c; b.addEventListener("click", () => pick(c)); grid.append(b); return b;
    });
    d.append(h("div", { class: "bn-col-body" }, grid, h("div", { class: "bn-col-free" }, native, hexIn)));
    function set(c) { c = String(c).toLowerCase(); chip.style.background = c; hex.textContent = c; native.value = c; if (document.activeElement !== hexIn) hexIn.value = c; btns.forEach((b) => b.setAttribute("aria-pressed", b.dataset.c === c ? "true" : "false")); }
    function pick(c) { set(c); onPick(c); }
    native.addEventListener("input", () => pick(native.value));
    hexIn.addEventListener("input", () => {
      let v = hexIn.value.trim(); if (v[0] !== "#") v = "#" + v;
      if (/^#[0-9a-f]{3}$/i.test(v)) v = "#" + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
      if (/^#[0-9a-f]{6}$/i.test(v)) pick(v.toLowerCase());
    });
    colours[key] = { set, el: d }; return d;
  }

  /* ---------- panel ---------- */
  const rows = {}, shows = [];
  function applySize(e, nw, nh) {
    const minH = e.type === "shape" && e.kind === "line" ? 2 : 12, keep = e.lock && e.type !== "text";
    if (nw != null) { nw = Math.max(12, nw); if (keep) e.h = Math.max(minH, (e.h * nw) / e.w); e.w = nw; }
    if (nh != null) { nh = Math.max(minH, nh); if (keep) e.w = Math.max(12, (e.w * nh) / e.h); e.h = nh; if (e.type === "text") e.autoH = false; }
  }
  const NUMS = [
    { id: "size", label: "Text size", min: 10, max: 400, only: "text", get: (e) => e.size, set: (e, v) => { e.size = v; } },
    { id: "w", label: "Width", min: 12, max: 3000, get: (e) => e.w, set: (e, v) => applySize(e, v, null) },
    { id: "h", label: "Height", min: 2, max: 1500, get: (e) => e.h, set: (e, v) => applySize(e, null, v) },
    { id: "rot", label: "Angle", min: -180, max: 180, get: (e) => e.rot, set: (e, v) => { e.rot = snapAngle(v); } },
    { id: "rad", label: "Rounded corners", min: 0, max: 50, only: "image shape", pred: (e) => e.type === "image" || e.kind === "rect", get: (e) => e.rad, set: (e, v) => { e.rad = v; } },
    { id: "op", label: "Opacity", min: 0, max: 100, more: true, get: (e) => e.op, set: (e, v) => { e.op = v; } },
    { id: "ow", label: "Outline", min: 0, max: 30, only: "text", more: true, get: (e) => e.ow, set: (e, v) => { e.ow = v; } },
    { id: "sw", label: "Border width", min: 0, max: 40, only: "shape", pred: (e) => e.kind !== "line", more: true, get: (e) => e.sw, set: (e, v) => { e.sw = v; } },
    { id: "blur", label: "Blur", min: 0, max: 24, only: "image", more: true, get: (e) => e.blur, set: (e, v) => { e.blur = v; } },
    { id: "bright", label: "Brightness", min: 20, max: 200, only: "image", more: true, get: (e) => e.bright, set: (e, v) => { e.bright = v; } },
    { id: "gray", label: "Black and white", min: 0, max: 100, only: "image", more: true, get: (e) => e.gray, set: (e, v) => { e.gray = v; } },
    { id: "px", label: "Position left to right", min: 0, max: 1500, more: true, get: (e) => e.cx, set: (e, v) => { e.cx = v; } },
    { id: "py", label: "Position top to bottom", min: 0, max: 500, more: true, get: (e) => e.cy, set: (e, v) => { e.cy = v; } }
  ];
  function numRow(spec, bound) {
    const w = h("div", { class: "bn-num" });
    const lab = h("label", { for: "bn-n-" + spec.id, text: spec.label });
    const rg = h("input", { type: "range", name: "r-" + spec.id, min: spec.min, max: spec.max, step: "1", "aria-label": spec.label + " slider" });
    const nb = h("input", { type: "number", name: "n-" + spec.id, id: "bn-n-" + spec.id, min: spec.min, max: spec.max, step: "1", inputmode: "numeric" });
    w.append(lab, rg, nb);
    const apply = (v) => { const e = sel(); if (!e || !isFinite(v)) return; spec.set(e, clamp(v, spec.min, spec.max)); if (spec.id === "w" || spec.id === "h" || spec.id === "size") refresh(); later(); };
    rg.addEventListener("input", () => apply(Number(rg.value)));
    /* Clamp the typed number to the field's range. Above the maximum (or below a negative minimum) more digits only go
       further out, so correct it at once; a partial value such as "-" or "1" (for a minimum of 12) is fixed when the field is left. */
    const fix = () => { const e = sel(); if (e) nb.value = Math.round(spec.get(e)) || 0; };
    nb.addEventListener("input", () => {
      if (nb.value === "") return;
      const v = Number(nb.value); apply(v);
      if (isFinite(v) && (v > spec.max || (v < spec.min && v < 0))) fix();
    });
    nb.addEventListener("change", fix);
    nb.addEventListener("blur", () => syncPanel());
    rows[spec.id] = { w, rg, nb, spec };
    if (spec.only) { w.dataset.only = spec.only; shows.push([w, spec]); }
    return w;
  }
  function only(node, types, pred) { node.dataset.only = types; shows.push([node, { only: types, pred }]); return node; }
  function toggleBtn(label, on, fn) {
    const b = h("button", { type: "button", class: "bn-tog", "aria-pressed": "false", text: label });
    b.addEventListener("click", () => { const e = sel(); if (!e) return; fn(e); refresh(); commit(); }); return b;
  }
  function checkRow(label, key, fn) {
    const i = h("input", { type: "checkbox", name: "k-" + key }), l = h("label", { class: "bn-check" }, i, document.createTextNode(label));
    i.addEventListener("change", () => { const e = sel(); if (!e) return; e[key] = i.checked; if (fn) fn(e); refresh(); commit(); });
    return { l, i };
  }
  let ui = {};
  function buildPanel() {
    const body = $("bn-sel-body");
    ui.title = h("p", { class: "bn-sel-title", id: "bn-sel-title" });
    const act = h("div", { class: "bn-tools" });
    const b = (txt, fn, cls) => { const x = h("button", { type: "button", class: "bn-btn bn-ghost bn-sm" + (cls ? " " + cls : ""), text: txt }); x.addEventListener("click", fn); return x; };
    act.append(b("Duplicate", dup), b("Delete", del), b("Bring forward", () => layer(1)), b("Send back", () => layer(-1)), b("To front", () => layer(2)), b("To back", () => layer(-2)));
    body.append(ui.title, act);

    /* text */
    const ta = h("textarea", { id: "bn-text", name: "text", rows: "3", maxlength: "400", spellcheck: "false", autocomplete: "off", "aria-label": "Text" });
    ta.addEventListener("input", () => { const e = sel(); if (!e) return; e.text = ta.value; if (e.runs) delete e.runs; refresh(); later(); });
    ui.ta = ta;
    const fontBtn = h("button", { type: "button", class: "bn-fontbtn", "aria-expanded": "false", "aria-controls": "bn-fontlist" });
    const fontList = h("div", { id: "bn-fontlist", class: "bn-fontlist", hidden: "" });
    ui.fontBtn = fontBtn; ui.fontList = fontList;
    const fontWrap = h("div", { class: "bn-field bn-fontpick" }, h("span", { class: "bn-field-l", text: "Font" }), fontBtn, fontList);
    CATS.forEach(([cat, name]) => {
      fontList.append(h("p", { class: "bn-fontcat", text: name }));
      FONTS.filter((f) => f[1] === cat).forEach((f) => {
        const o = h("button", { type: "button", class: "bn-fontopt", "data-font": f[0], text: f[0] }); o.style.fontFamily = '"' + f[0] + '",' + SYS; fontList.append(o);
      });
    });
    const sysOpt = h("button", { type: "button", class: "bn-fontopt", "data-font": "System", text: "System default" }); fontList.prepend(sysOpt);
    fontBtn.addEventListener("click", () => { const o = fontList.hidden; fontList.hidden = !o; fontBtn.setAttribute("aria-expanded", String(o)); });
    fontList.addEventListener("click", (ev) => {
      const o = ev.target.closest(".bn-fontopt"); if (!o) return; const e = sel(); if (!e) return;
      e.font = o.dataset.font; fontList.hidden = true; fontBtn.setAttribute("aria-expanded", "false");
      loadFont(e).then(() => { refresh(); }); refresh(); commit();
    });
    document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && !fontList.hidden) { fontList.hidden = true; fontBtn.setAttribute("aria-expanded", "false"); fontBtn.focus(); } });
    ui.bold = toggleBtn("Bold", 0, (e) => { e.bold = !e.bold; loadFont(e).then(() => refresh()); });
    ui.italic = toggleBtn("Italic", 0, (e) => { e.italic = !e.italic; });
    ui.al = ["left", "center", "right"].map((a) => toggleBtn(a === "center" ? "Centre" : a[0].toUpperCase() + a.slice(1), 0, (e) => { e.align = a; }));
    ui.italic.setAttribute("aria-label", "Italic (slanted text)");
    const textSec = h("div", { class: "bn-sec" }, h("div", { class: "bn-field" }, h("label", { for: "bn-text", text: "Text" }), ta), fontWrap,
      colourCtl("color", "Text colour", (c) => { const e = sel(); if (e) { e.color = c; refresh(); later(); } }),
      h("div", { class: "bn-tools" }, ui.bold, ui.italic, ...ui.al));
    only(textSec, "text");
    body.append(textSec);

    /* shape */
    const nf = checkRow("No fill (outline only)", "nofill");
    const shapeSec = h("div", { class: "bn-sec" },
      colourCtl("fill", "Colour", (c) => { const e = sel(); if (e) { e.fill = c; e.nofill = false; refresh(); later(); } }),
      only(nf.l, "shape", (e) => e.kind !== "line"),
      only(colourCtl("stroke", "Border colour", (c) => { const e = sel(); if (e) { e.stroke = c; refresh(); later(); } }), "shape", (e) => e.kind !== "line"));
    ui.nofill = nf.i; only(shapeSec, "shape"); body.append(shapeSec);

    /* image */
    const imgSec = h("div", { class: "bn-sec" }, h("div", { class: "bn-tools" },
      b("Fill the banner", () => { const e = sel(); if (e) { fillBanner(e); state.els.splice(state.els.indexOf(e), 1); state.els.unshift(e); refresh(true); commit(); } }),
      b("Make round", () => { const e = sel(); if (e) { const s = Math.min(e.w, e.h); e.w = s; e.h = s; e.rad = 50; refresh(true); commit(); } }),
      b("Replace photo", () => openPicker("replace"))));
    only(imgSec, "image"); body.append(imgSec);

    /* size and angle */
    const sizeSec = h("div", { class: "bn-sec bn-size" });
    NUMS.filter((n) => !n.more && n.id !== "rad").forEach((n) => sizeSec.append(numRow(n)));
    const lk = checkRow("Keep proportions", "lock");
    ui.lock = lk.i; sizeSec.append(only(lk.l, "shape image"));
    sizeSec.append(h("p", { class: "bn-hint", id: "bn-size-hint", text: "Drag the corners to scale, the sides to stretch only the width or height, and the round handle to turn." }));
    body.append(h("p", { class: "bn-sec-t", text: "Size and angle" }), sizeSec);
    const radRow = numRow(NUMS.find((n) => n.id === "rad")); body.append(radRow);

    /* more */
    const more = h("details", { class: "bn-more" }, h("summary", { text: "More options" }));
    const mb = h("div", { class: "bn-sec" });
    NUMS.filter((n) => n.more).forEach((n) => mb.append(numRow(n)));
    const sh = checkRow("Shadow", "shadow"); ui.shadow = sh.i;
    mb.append(sh.l);
    mb.append(only(colourCtl("oc", "Outline colour", (c) => { const e = sel(); if (e) { e.oc = c; refresh(); later(); } }), "text"));
    more.append(mb); body.append(more);
  }
  function openFontClose() { ui.fontList.hidden = true; ui.fontBtn.setAttribute("aria-expanded", "false"); }
  function syncPanel() {
    const e = sel(), p = $("bn-sel"), hint = $("bn-sel-hint");
    p.hidden = !e; hint.hidden = !!e;
    if (!e) return;
    ui.title.textContent = "Selected: " + labelOf(e).replace(/^Text: .*/, "Text");
    shows.forEach(([n, s]) => { n.hidden = !(s.only.split(" ").includes(e.type) && (!s.pred || s.pred(e))); });
    NUMS.forEach((n) => {
      const r = rows[n.id]; if (!r) return;
      if (n.id === "h" && e.type === "shape" && e.kind === "line") r.w.querySelector("label").textContent = "Thickness"; else if (n.id === "h") r.w.querySelector("label").textContent = "Height";
      const v = Math.round(n.get(e)) || 0;
      r.rg.min = r.nb.min = n.min; r.rg.max = r.nb.max = n.max;
      if (document.activeElement !== r.nb) r.nb.value = v; r.rg.value = v;
    });
    if (e.type === "text") {
      if (document.activeElement !== ui.ta) ui.ta.value = e.text;
      ui.fontBtn.textContent = e.font === "System" ? "System default" : e.font; ui.fontBtn.style.fontFamily = family(e.font);
      ui.bold.setAttribute("aria-pressed", String(e.bold)); ui.italic.setAttribute("aria-pressed", String(e.italic));
      ["left", "center", "right"].forEach((a, i) => ui.al[i].setAttribute("aria-pressed", String(e.align === a)));
      colours.color.set(e.color); colours.oc.set(e.oc);
    }
    if (e.type === "shape") { colours.fill.set(e.fill); colours.stroke.set(e.stroke); ui.nofill.checked = e.nofill; }
    ui.lock.checked = e.lock; ui.shadow.checked = e.shadow;
  }
  function refresh(full) {
    ensureFonts(); render(); syncOverlay();
    syncLayers();
    $("bn-delete").disabled = !sel();
    if (full) syncPanel(); else syncPanelValues();
  }
  function syncPanelValues() { if (sel()) syncPanel(); }

  /* ---------- actions ---------- */
  function del() { const i = state.els.findIndex((e) => e.id === state.sel); if (i < 0) return; state.els.splice(i, 1); state.sel = null; refresh(true); commit(); say("Deleted."); }
  function dup() { const e = sel(); if (!e || state.els.length >= MAX_EL) return; const c = JSON.parse(JSON.stringify(e, (k, v) => (k[0] === "_" ? undefined : v))); c.id = state.seq++; c.cx = clamp(c.cx + 30, 0, W); c.cy = clamp(c.cy + 30, 0, H); state.els.push(c); state.sel = c.id; refresh(true); commit(); }
  function layer(d) {
    const i = state.els.findIndex((e) => e.id === state.sel); if (i < 0) return; const [e] = state.els.splice(i, 1);
    const j = d === 2 ? state.els.length : d === -2 ? 0 : clamp(i + d, 0, state.els.length);
    state.els.splice(j, 0, e); refresh(true); commit();
  }
  function fillBanner(e) {
    const s = imgs[e.src]; if (!s) return; const k = Math.max(W / s.width, H / s.height);
    e.w = s.width * k; e.h = s.height * k; e.cx = W / 2; e.cy = H / 2; e.rot = 0; e.rad = 0;
  }

  /* ---------- photos ---------- */
  const fileIn = $("bn-photo"); let pendingMode = "photo", fromBtn = false;
  function openPicker(mode) { pendingMode = mode; fromBtn = true; fileIn.click(); }
  fileIn.addEventListener("click", () => { if (fromBtn) fromBtn = false; else pendingMode = "photo"; });
  function decode(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const k = Math.min(1, MAX_IMG_SIDE / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c);
      };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error("decode")); };
      im.src = url;
    });
  }
  fileIn.addEventListener("change", async () => {
    const files = Array.from(fileIn.files || []), mode = pendingMode; pendingMode = "photo"; fileIn.value = "";
    for (const f of files.slice(0, 6)) {
      try {
        const c = await decode(f), id = "i" + imgSeq++; imgs[id] = c;
        if (mode === "replace" && sel() && sel().type === "image") { const e = sel(); e.src = id; e._pk = ""; const k = Math.min(1, 1); const a = c.width / c.height; e.h = e.w / a; refresh(true); commit(); say("Photo replaced."); continue; }
        const el = newImage(id, { name: f.name.replace(/\.[^.]+$/, "").slice(0, 40) || "Photo" });
        if (mode === "bg") { fillBanner(el); add(el, true); say("Photo set as background."); }
        else {
          const k = Math.min((W - 160) / c.width, (H - 100) / c.height, 1.2 * 340 / c.height); el.w = c.width * k; el.h = c.height * k;
          if (mode === "post") { el.rad = 4; el.shadow = true; }
          add(el); say("Photo added. Drag to move, pull the handles to resize.");
        }
      } catch (err) { say("Sorry, this browser cannot open " + f.name + ". Try a PNG, JPG or WebP."); }
    }
  });

  /* ---------- background ---------- */
  function syncBg() {
    const b = state.bg;
    document.querySelectorAll('[name="bgkind"]').forEach((r) => { r.checked = r.value === b.kind; });
    colours.bgc1.set(b.c1); colours.bgc2.set(b.c2); colours.bgpc.set(b.pc);
    colours.bgc2.el.hidden = b.kind === "solid"; $("bn-bg-angle").hidden = b.kind !== "linear";
    $("bn-pattern").value = b.pattern; colours.bgpc.el.hidden = b.pattern === "none";
    $("bn-bgc1-l").textContent = b.kind === "solid" ? "Background colour" : b.kind === "radial" ? "Centre colour" : "First colour";
  }
  function bgChanged() { syncBg(); render(); later(); }
  function buildBg() {
    const box = $("bn-bg-body");
    const seg = h("div", { class: "bn-seg", role: "radiogroup", "aria-label": "Background style" });
    [["solid", "Solid"], ["linear", "Gradient"], ["radial", "Glow"]].forEach(([v, t]) => {
      const i = h("input", { type: "radio", name: "bgkind", id: "bn-bgk-" + v, value: v }), l = h("label", { for: "bn-bgk-" + v, text: t });
      i.addEventListener("change", () => { state.bg.kind = v; bgChanged(); }); seg.append(i, l);
    });
    const c1 = colourCtl("bgc1", "First colour", (c) => { state.bg.c1 = c; bgChanged(); });
    const c2 = colourCtl("bgc2", "Second colour", (c) => { state.bg.c2 = c; bgChanged(); });
    c1.querySelector("span").id = "bn-bgc1-l";
    const ang = h("div", { class: "bn-num", id: "bn-bg-angle" });
    const ar = h("input", { type: "range", name: "bg-angle", min: "0", max: "360", step: "5", id: "bn-bg-angle-r", "aria-label": "Gradient angle" });
    ar.addEventListener("input", () => { state.bg.angle = Number(ar.value); bgChanged(); });
    ang.append(h("label", { for: "bn-bg-angle-r", text: "Gradient angle" }), ar);
    const pat = h("select", { id: "bn-pattern", name: "pattern" });
    [["none", "No pattern"], ["dots", "Dots"], ["stripes", "Stripes"], ["grid", "Grid"], ["checks", "Checks"]].forEach(([v, t]) => pat.append(h("option", { value: v, text: t })));
    pat.addEventListener("change", () => { state.bg.pattern = pat.value; bgChanged(); });
    const pc = colourCtl("bgpc", "Pattern colour", (c) => { state.bg.pc = c; bgChanged(); });
    const photoBtn = h("button", { type: "button", class: "bn-btn bn-ghost bn-sm", text: "Use my photo as background" });
    photoBtn.addEventListener("click", () => openPicker("bg"));
    box.append(seg, c1, c2, ang, h("div", { class: "bn-field" }, h("label", { for: "bn-pattern", text: "Pattern" }), pat), pc, photoBtn);
    ar.value = state.bg.angle;
  }

  /* ---------- templates ---------- */
  const GLOW = { kind: "radial", c1: "#5b1019", c2: "#0b0b0c", angle: 90, pattern: "none", pc: "#ffffff" };
  function statement(kicker, headline, extra) {
    const els = [];
    if (kicker) els.push(newText({ text: kicker, size: 30, color: "#ff3b4a", cx: 890, cy: 112, w: 900 }));
    els.push(newText({ text: headline, size: 62, cx: 890, cy: kicker ? 250 : 220, w: 900, italic: extra === "quote" }));
    return els;
  }
  const TEMPLATES = {
    creator() {
      return { bg: { kind: "solid", c1: "#080707", c2: "#080707", angle: 90, pattern: "none", pc: "#ffffff" }, els: [
        newImage("ex-500-bg", { cx: 750, cy: 250, w: 1500, h: 500, name: "Fireworks background" }),
        newShape("rect", { cx: 749.5, cy: 62, w: 254, h: 37, rad: 50, fill: "#3b1011", stroke: "#96302f", sw: 2 }),
        newShape("ellipse", { cx: 648.5, cy: 62, w: 9, h: 9, fill: "#f62837" }),
        newText({ text: "2026 GOAL REACHED", font: "Montserrat", size: 14, ls: 3.9, color: "#ff6b6b", align: "center", cx: 758.5, cy: 62.5, w: 300, stretch: 0.868 }),
        newText({ text: "500", font: "Poppins", size: 184, color: "#ffffff", grad: "#f6e7d2", align: "center", cx: 752, cy: 254, w: 520, stretch: 1.04, shadow: true, glow: "rgba(215,30,40,.32)", glowBlur: 26 }),
        newText({ text: "FOLLOWERS ON X", font: "Montserrat", size: 28, ls: 5.2, color: "#e64445", align: "center", cx: 747, cy: 343, w: 460 }),
        newText({ text: "@willemvroom · 436 → 500 in 6 days · willemvroom.com", font: "Inter", size: 20.5, color: "#f2f2f2", align: "center", cx: 750, cy: 449, w: 700, stretch: 0.935, runs: [
          { t: "@willemvroom", color: "#e23c3f" },
          { t: "  ·  ", color: "#8a8a8a", bold: false },
          { t: "436 → 500", bold: true },
          { t: " in 6 days", bold: false },
          { t: "  ·  ", color: "#8a8a8a", bold: false },
          { t: "willemvroom.com", bold: true }
        ] })
      ] };
    },
    bio() { return { bg: GLOW, els: statement("About me", "I build small AI tools from my iPhone, and I share what I learn.") }; },
    mission() { return { bg: GLOW, els: statement("My mission", "Help more people use AI to make useful things, honestly and in the open.") }; },
    quote() {
      const e = statement("", "\u201CStart with what you have, and share the work.\u201D", "quote");
      e.push(newText({ text: "\u2014 You", size: 32, color: "#ff3b4a", cx: 890, cy: 340, w: 900 })); return { bg: GLOW, els: e };
    },
    list() {
      return { bg: GLOW, els: [
        newText({ text: "What I build", size: 44, cx: 890, cy: 105, w: 900 }),
        newText({ text: "\u2022  Tax helper\n\u2022  Car import app\n\u2022  Banner maker\n\u2022  Breathing app", size: 38, bold: false, color: "#ececee", cx: 890, cy: 250, w: 900 })
      ] };
    },
    blank() { return { bg: { kind: "solid", c1: "#0b0b0c", c2: "#0b0b0c", angle: 90, pattern: "none", pc: "#ffffff" }, els: [] }; }
  };
  function applyTemplate(name) {
    if (name === "creator") loadBuiltins().then(() => refresh());
    if (name === "post") { state.bg = Object.assign({}, GLOW); state.els = []; state.sel = null; refresh(true); syncBg(); commit(); openPicker("post"); return; }
    const t = TEMPLATES[name](); state.bg = Object.assign({}, t.bg); state.els = t.els; state.sel = null;
    syncBg(); refresh(true); commit(); say("Template loaded. Click anything on the banner to change it.");
  }

  /* ---------- Create with AI (no API, no keys) ---------- */
  function aiPrompt() {
    const purpose = $("bn-ai-purpose").value, style = $("bn-ai-style").value, col = $("bn-ai-colours").value.trim(), theme = $("bn-ai-theme").value.trim();
    const lead = purpose === "photo"
      ? "Suggest how to restyle the photo I attach into a wide X (Twitter) header image, and then produce it."
      : purpose === "layout" ? "Create a base layout for a wide X (Twitter) header image: simple shapes, colour areas and empty zones that I can add text to."
      : "Create a background image for a wide X (Twitter) header.";
    return lead + " The image must be exactly 1500x500 pixels (3:1, wide landscape). Style: " + style + "."
      + (col ? " Main colours: " + col + "." : "") + (theme ? " Theme: " + theme + "." : "")
      + " Keep a large, calm, empty area for text, and keep the bottom-left corner quiet because the profile picture covers it. No text, no letters, no logos, no watermarks and no recognisable real people.";
  }
  function aiSync() {
    const p = aiPrompt(); if (document.activeElement !== $("bn-ai-prompt")) $("bn-ai-prompt").value = p; aiLinks();
  }
  function aiLinks() { const q = encodeURIComponent($("bn-ai-prompt").value); $("bn-ai-grok").href = "https://grok.com/?q=" + q; $("bn-ai-gpt").href = "https://chatgpt.com/?q=" + q; }

  /* ---------- download ---------- */
  async function download() {
    const fmt = $("bn-format").value, btn = $("bn-download"); btn.disabled = true;
    try {
      await Promise.all(state.els.filter((e) => e.type === "text").map(loadFont).concat(state.els.filter((e) => e.type === "text" && e.runs && e.font !== "System").map((e) => document.fonts.load("400 40px " + family(e.font), "A").catch(() => []))));
      render();
      const mime = fmt === "jpg" ? "image/jpeg" : "image/png";
      canvas.toBlob((blob) => {
        btn.disabled = false;
        if (!blob) { say("Sorry, your browser could not create the image."); return; }
        const url = URL.createObjectURL(blob), a = document.createElement("a");
        a.href = url; a.download = "x-banner." + (fmt === "jpg" ? "jpg" : "png"); document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        say("Your 1500 by 500 " + fmt.toUpperCase() + " is ready. On an iPhone it may open in a new view: press and hold, then Save to Photos.");
      }, mime, 0.93);
    } catch (err) { btn.disabled = false; say("Sorry, something went wrong while making the image."); }
  }

  function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function share() {
    const btn = $("bn-share"); btn.disabled = true;
    try {
      await Promise.all(state.els.filter((e) => e.type === "text").map(loadFont).concat(state.els.filter((e) => e.type === "text" && e.runs && e.font !== "System").map((e) => document.fonts.load("400 40px " + family(e.font), "A").catch(() => []))));
      render();
      const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
      if (!blob) { say("Sorry, your browser could not create the image."); return; }
      const file = typeof File === "function" ? new File([blob], "x-banner.png", { type: "image/png" }) : null;
      let can = false;
      try { can = !!(file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { can = false; }
      if (can) {
        try { await navigator.share({ files: [file], title: "My X banner" }); say("Shared."); return; }
        catch (err) {
          if (err && err.name === "AbortError") return;
        }
      }
      saveBlob(blob, "x-banner.png");
      say("Sharing is not available here, so your 1500 by 500 PNG was downloaded instead.");
    } catch (err) { say("Sorry, something went wrong while making the image."); }
    finally { btn.disabled = false; }
  }


  /* ---------- emoji picker (lazy-loaded full Unicode set) ---------- */
  const EMOJI_CATS_FALLBACK = [
    ["popular", "Popular", "⭐"], ["smileys", "Smileys", "😀"], ["people", "People", "👋"],
    ["nature", "Nature", "🌿"], ["food", "Food", "🍔"], ["travel", "Travel", "🚀"],
    ["activities", "Activities", "⚽"], ["objects", "Objects", "💡"], ["symbols", "Symbols", "❤️"],
    ["flags", "Flags", "🏁"]
  ];
  let emojiData = null, emojiLoad = null, emojiCat = "popular", emojiReady = false;
  const graphemeSeg = typeof Intl === "object" && Intl.Segmenter ? new Intl.Segmenter("en", { granularity: "grapheme" }) : null;
  function splitGraphemes(str) {
    const clean = (str || "").trim();
    if (!clean) return [];
    const raw = graphemeSeg ? Array.from(graphemeSeg.segment(clean), (s) => s.segment) : Array.from(clean);
    return raw.filter((g) => g.trim().length > 0);
  }
  function addEmojiItem(em, dx) {
    const e = add(newText({ text: em, font: "System", size: 130, w: 220, bold: false, cx: clamp(750 + (dx || 0), 120, W - 120) }));
    return e;
  }
  function initEmojiPicker() {
    const det = $("bn-emoji-details"), grid = $("bn-emoji-grid"), catsEl = $("bn-emoji-cats");
    const qEl = $("bn-emoji-q"), anyEl = $("bn-emoji-any"), addBtn = $("bn-emoji-add"), metaEl = $("bn-emoji-meta");
    if (!det || !grid || !catsEl) return;

    function loadEmojiData() {
      if (emojiData) return Promise.resolve(emojiData);
      if (emojiLoad) return emojiLoad;
      emojiLoad = fetch("/banner/emojis.json?v=20261221-emojis")
        .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then((d) => { emojiData = d; return d; })
        .catch(() => null);
      return emojiLoad;
    }

    function buildCatButtons() {
      if (catsEl.childElementCount) return;
      EMOJI_CATS_FALLBACK.forEach(([id, label, icon]) => {
        const b = h("button", { type: "button", class: "bn-ecat", "data-ecat": id, "aria-pressed": String(id === emojiCat), title: label });
        b.append(h("span", { "aria-hidden": "true", text: icon }), document.createTextNode(" " + label));
        b.addEventListener("click", () => {
          emojiCat = id;
          if (qEl.value) qEl.value = "";
          syncCatButtons();
          renderEmojis();
        });
        catsEl.append(b);
      });
    }

    function syncCatButtons() {
      const searching = qEl.value.trim().length > 0;
      catsEl.querySelectorAll(".bn-ecat").forEach((b) => {
        b.setAttribute("aria-pressed", String(!searching && b.dataset.ecat === emojiCat));
      });
    }

    function renderList(items, metaText) {
      const frag = document.createDocumentFragment();
      if (!items.length) {
        frag.append(h("p", { class: "bn-emoji-empty", text: "No matching emojis. Try another word or paste any emoji above." }));
      } else {
        for (let i = 0; i < items.length; i++) {
          const [ch, name] = items[i];
          const label = name ? "Add emoji " + name : "Add emoji " + ch;
          const b = h("button", { type: "button", class: "bn-emo", "aria-label": label, title: name || ch, text: ch });
          b.dataset.em = ch;
          frag.append(b);
        }
      }
      grid.replaceChildren(frag);
      grid.scrollTop = 0;
      if (metaEl) metaEl.textContent = metaText;
    }

    function renderEmojis() {
      const q = qEl.value.trim().toLowerCase();
      syncCatButtons();
      if (!q && emojiCat === "popular") {
        const list = EMOJIS.map((ch) => [ch, ""]);
        const extra = emojiData ? " · " + emojiData.e.length.toLocaleString("en-US") + " total" : "";
        renderList(list, list.length + " popular emojis" + extra);
        return;
      }
      if (!emojiData) {
        renderList([], "Loading all emojis…");
        loadEmojiData().then((d) => {
          if (!d) {
            renderList(EMOJIS.map((ch) => [ch, ""]), "Full list unavailable offline. Showing popular emojis; you can still type any emoji above.");
            return;
          }
          renderEmojis();
        });
        return;
      }
      if (q) {
        const terms = q.split(/\s+/).filter(Boolean);
        const catNames = emojiData.c.map((c) => c[1].toLowerCase());
        const exact = [], prefix = [], rest = [];
        for (let i = 0; i < emojiData.e.length; i++) {
          const row = emojiData.e[i];
          const name = row[1], hay = name + " " + catNames[row[2]];
          let ok = true;
          for (let t = 0; t < terms.length; t++) {
            if (hay.indexOf(terms[t]) === -1 && row[0] !== terms[t]) { ok = false; break; }
          }
          if (!ok) continue;
          const words = name.split(/[\s:,-]+/);
          if (name === q || words[0] === q) exact.push([row[0], name]);
          else if (words.some((w) => w.startsWith(terms[0]))) prefix.push([row[0], name]);
          else rest.push([row[0], name]);
        }
        const matches = exact.concat(prefix, rest);
        renderList(matches, matches.length + (matches.length === 1 ? " match" : " matches") + " for \u201C" + qEl.value.trim() + "\u201D");
        return;
      }
      const catIdx = emojiData.c.findIndex((c) => c[0] === emojiCat);
      if (catIdx < 0) { renderList(EMOJIS.map((ch) => [ch, ""]), EMOJIS.length + " popular emojis"); return; }
      const catLabel = emojiData.c[catIdx][1];
      const matches = [];
      for (let i = 0; i < emojiData.e.length; i++) {
        const row = emojiData.e[i];
        if (row[2] === catIdx) matches.push([row[0], row[1]]);
      }
      renderList(matches, matches.length + " emojis in " + catLabel);
    }

    grid.addEventListener("click", (ev) => {
      const btn = ev.target.closest(".bn-emo");
      if (!btn || !btn.dataset.em) return;
      const e = addEmojiItem(btn.dataset.em, 0);
      if (e) say("Emoji " + btn.dataset.em + " added.");
    });

    function submitCustomEmoji() {
      const parts = splitGraphemes(anyEl.value);
      if (!parts.length) { anyEl.focus(); return; }
      const toAdd = parts.slice(0, 8);
      let added = 0;
      const startX = toAdd.length > 1 ? -Math.min(300, (toAdd.length - 1) * 70) : 0;
      toAdd.forEach((g, idx) => {
        if (addEmojiItem(g, startX + idx * 140)) added++;
      });
      if (added) {
        anyEl.value = "";
        say(added === 1 ? "Emoji " + toAdd[0] + " added." : added + " emojis added.");
      }
    }

    addBtn.addEventListener("click", submitCustomEmoji);
    anyEl.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); submitCustomEmoji(); } });
    qEl.addEventListener("input", renderEmojis);

    det.addEventListener("toggle", () => {
      if (!det.open) return;
      if (!emojiReady) {
        emojiReady = true;
        buildCatButtons();
        renderEmojis();
        loadEmojiData().then((d) => { if (d && !qEl.value.trim() && emojiCat === "popular") renderEmojis(); });
      }
    });
  }

  /* ---------- init ---------- */
  function init() {
    state.bg = { kind: "solid", c1: "#0b0b0c", c2: "#0b0b0c", angle: 90, pattern: "none", pc: "#ffffff" };
    buildPanel(); buildBg();
    const mk = (fn) => () => { const e = fn(); if (e) { say(labelOf(e) + " added."); } };
    $("bn-add-text").addEventListener("click", mk(() => add(newText({ text: "Your text" }))));
    document.querySelectorAll("[data-shape]").forEach((b) => b.addEventListener("click", mk(() => add(newShape(b.dataset.shape)))));
    initEmojiPicker();
    $("bn-template").addEventListener("change", (ev) => { const v = ev.target.value; ev.target.value = ""; if (v) applyTemplate(v); });
    $("bn-undo").addEventListener("click", undo); $("bn-redo").addEventListener("click", redo);
    $("bn-delete").addEventListener("click", del);
    $("bn-download").addEventListener("click", download);
    $("bn-share").addEventListener("click", share);
    $("bn-format").addEventListener("change", () => { $("bn-download").textContent = "Download " + $("bn-format").value.toUpperCase(); });
    $("bn-zone-toggle").addEventListener("change", (ev) => { $("bn-zone").hidden = !ev.target.checked; });
    $("bn-photo-btn").addEventListener("click", () => { pendingMode = "photo"; });
    ["bn-ai-purpose", "bn-ai-style", "bn-ai-colours", "bn-ai-theme"].forEach((id) => $(id).addEventListener("input", aiSync));
    $("bn-ai-prompt").addEventListener("input", aiLinks);
    $("bn-ai-reset").addEventListener("click", () => { $("bn-ai-prompt").value = aiPrompt(); aiLinks(); });
    $("bn-ai-copy").addEventListener("click", async () => {
      const t = $("bn-ai-prompt").value;
      try { await navigator.clipboard.writeText(t); say("Prompt copied."); } catch (e) { $("bn-ai-prompt").select(); document.execCommand && document.execCommand("copy"); say("Prompt selected. Copy it now."); }
    });
    document.addEventListener("keydown", (ev) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "z" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { ev.preventDefault(); ev.shiftKey ? redo() : undo(); }
    });
    document.addEventListener("click", (ev) => { if (!ui.fontList.hidden && !ev.target.closest(".bn-fontpick")) openFontClose(); });
    aiSync();
    state.bg = { kind: "solid", c1: "#000000", c2: "#000000", angle: 90, pattern: "none", pc: "#ffffff" }; state.els = []; state.sel = null;
    syncBg(); refresh(true); last = snap(); syncHist();
    Promise.all([loadBuiltins()].concat(state.els.filter((e) => e.type === "text").map(loadFont))).then(() => { refresh(); last = snap(); });
    window.__bn = { get state() { return state; }, applyTemplate, imgs };
  }
  init();
})();
