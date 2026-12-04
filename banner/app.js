(() => {
  "use strict";
  const W = 1500, H = 500;
  const FONT = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
  const THEMES = {
    red:    { accent: "#dc1f2e", bright: "#ff3b4a", glow: "255,42,58" },
    blue:   { accent: "#2563eb", bright: "#60a5fa", glow: "59,130,246" },
    green:  { accent: "#15803d", bright: "#4ade80", glow: "34,197,94" },
    purple: { accent: "#9333ea", bright: "#c084fc", glow: "168,85,247" },
    orange: { accent: "#ea580c", bright: "#fb923c", glow: "249,115,22" }
  };
  const EXAMPLE = {
    followers: "400", change: "+50", period: "today",
    hook: "How did you do that?",
    who: "*Gen X* solo builder with AI, mostly from my iPhone",
    tagline: "Daily tools · AI bots · Building solo",
    theme: "red",
    showHook: true, showFollowers: true, showChange: true, showWho: true, showTagline: true
  };

  const $ = (id) => document.getElementById(id);
  const canvas = $("bn-canvas");
  const ctx = canvas.getContext("2d");
  const form = $("bn-form");
  const status = $("bn-status");
  const zone = $("bn-zone");
  const hasLetterSpacing = "letterSpacing" in ctx;

  function read() {
    const v = (id) => $(id).value.trim();
    const c = (id) => $(id).checked;
    const theme = (form.elements.theme && form.elements.theme.value) || "red";
    return {
      followers: v("bn-followers"), change: v("bn-change"), period: v("bn-period"),
      hook: v("bn-hook"), who: v("bn-who"), tagline: v("bn-tagline"),
      theme: THEMES[theme] ? theme : "red",
      showHook: c("bn-show-hook"), showFollowers: c("bn-show-followers"), showChange: c("bn-show-change"),
      showWho: c("bn-show-who"), showTagline: c("bn-show-tagline")
    };
  }

  function write(s) {
    $("bn-followers").value = s.followers; $("bn-change").value = s.change; $("bn-period").value = s.period;
    $("bn-hook").value = s.hook; $("bn-who").value = s.who; $("bn-tagline").value = s.tagline;
    form.elements.theme.value = s.theme;
    $("bn-show-hook").checked = s.showHook; $("bn-show-followers").checked = s.showFollowers;
    $("bn-show-change").checked = s.showChange; $("bn-show-who").checked = s.showWho;
    $("bn-show-tagline").checked = s.showTagline;
  }

  function fmtFollowers(t) {
    return /^\d{4,}$/.test(t) ? Number(t).toLocaleString("en-US") : t;
  }
  function fmtChange(t) {
    let x = t.replace(/[-–]/g, "\u2212");
    if (/^\d/.test(x) && !/^0+([.,]0+)?$/.test(x)) x = "+" + x;
    return x;
  }
  const isNegative = (t) => t.startsWith("\u2212");

  function font(weight, size) { ctx.font = weight + " " + size + "px " + FONT; }
  function width(text) { return ctx.measureText(text).width; }
  function spaced(text, spacing) {
    let w = 0;
    for (const ch of text) w += width(ch) + spacing;
    return w - spacing;
  }
  function drawSpaced(text, x, y, spacing) {
    for (const ch of text) { ctx.fillText(ch, x, y); x += width(ch) + spacing; }
  }
  function parseBold(text) {
    return text.split(/(\*[^*]+\*)/).filter(Boolean).map((p) =>
      p.length > 2 && p[0] === "*" && p.at(-1) === "*" ? { t: p.slice(1, -1), b: true } : { t: p.replace(/\*/g, ""), b: false });
  }

  function wrapHook(text) {
    for (let size = 40; size >= 20; size -= 2) {
      font(800, size);
      const words = text.split(/\s+/).filter(Boolean);
      const lines = [];
      let line = "";
      for (const w of words) {
        const next = line ? line + " " + w : w;
        if (line && width(next) > 190) { lines.push(line); line = w; } else line = next;
      }
      if (line) lines.push(line);
      const maxW = Math.max(...lines.map(width));
      if (lines.length <= 3 && maxW <= 200) return { lines, size, maxW };
    }
    font(800, 20);
    const lines = [text.slice(0, 22) + "…"];
    return { lines, size: 20, maxW: width(lines[0]) };
  }

  function drawBackground(th) {
    ctx.fillStyle = "#0b0b0c";
    ctx.fillRect(0, 0, W, H);
    let g = ctx.createRadialGradient(1010, 250, 0, 1010, 250, 640);
    g.addColorStop(0, "rgba(" + th.glow + ",.26)");
    g.addColorStop(0.55, "rgba(" + th.glow + ",.08)");
    g.addColorStop(1, "rgba(" + th.glow + ",0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createRadialGradient(270, 250, 0, 270, 250, 330);
    g.addColorStop(0, "rgba(" + th.glow + ",.10)");
    g.addColorStop(1, "rgba(" + th.glow + ",0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, "rgba(" + th.glow + ",0)");
    g.addColorStop(0.5, th.bright);
    g.addColorStop(1, "rgba(" + th.glow + ",0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 5);
    g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, "rgba(0,0,0,.55)"); g.addColorStop(0.12, "rgba(0,0,0,0)");
    g.addColorStop(0.88, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.55)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  function drawBubble(th, hook, cx, cy) {
    const rx = hook.maxW / 2 + 26, ry = hook.lines.length * hook.size * 1.12 / 2 + 24;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(-0.09);
    ctx.shadowColor = "rgba(" + th.glow + ",.65)"; ctx.shadowBlur = 44;
    const g = ctx.createLinearGradient(0, -ry, 0, ry);
    g.addColorStop(0, th.bright); g.addColorStop(1, th.accent);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(rx * 0.30, ry * 0.86);
    ctx.quadraticCurveTo(rx * 0.62, ry * 1.12, rx * 0.98, ry * 1.20);
    ctx.quadraticCurveTo(rx * 0.80, ry * 0.92, rx * 0.74, ry * 0.58);
    ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    font(800, hook.size);
    const lh = hook.size * 1.12;
    const top = -((hook.lines.length - 1) * lh) / 2;
    hook.lines.forEach((l, i) => ctx.fillText(l, 0, top + i * lh + hook.size * 0.34));
    ctx.restore();
    return rx;
  }

  function drawPill(th, text, neg, x, y, sc) {
    const h = 56 * sc, fs = 30 * sc, pad = 26 * sc;
    font(700, fs);
    const w = width(text) + pad * 2;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2);
    ctx.fillStyle = neg ? "rgba(255,255,255,.08)" : "rgba(" + th.glow + ",.20)"; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = neg ? "rgba(255,255,255,.35)" : "rgba(" + th.glow + ",.65)"; ctx.stroke();
    ctx.fillStyle = neg ? "#d4d4d8" : th.bright; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillText(text, x + pad, y + h / 2 + fs * 0.35);
    ctx.restore();
    return w;
  }

  function render() {
    const s = read();
    const th = THEMES[s.theme];
    const followers = fmtFollowers(s.followers);
    const change = fmtChange(s.change);
    const pillText = (change + " " + s.period).trim();
    const hasNum = s.showFollowers && followers !== "";
    const hasPill = s.showChange && change !== "";
    const hasWho = s.showWho && s.who !== "";
    const hasTag = s.showTagline && s.tagline !== "";
    const hasHook = s.showHook && s.hook !== "";

    drawBackground(th);
    ctx.textBaseline = "alphabetic";

    const X0 = 472, RIGHT = 1440, MAXW = RIGHT - X0;
    let numSize = 180, numW = 0, numAsc = 0, sc = 1, sideW = 0;
    const measureSide = (k) => {
      let w = 0;
      if (hasNum) { font(600, 48 * k); w = Math.max(w, width("followers")); }
      if (hasPill) { font(700, 30 * k); w = Math.max(w, width(pillText) + 52 * k); }
      return w;
    };
    if (hasNum) {
      for (numSize = 180; numSize >= 56; numSize -= 4) {
        font(900, numSize);
        if (hasLetterSpacing) ctx.letterSpacing = (-numSize * 0.03) + "px";
        numW = width(followers);
        numAsc = Math.max(ctx.measureText(followers).actualBoundingBoxAscent || 0, numSize * 0.66);
        if (hasLetterSpacing) ctx.letterSpacing = "0px";
        sc = Math.min(1, Math.max(0.45, numSize / 180));
        sideW = measureSide(sc);
        if (numW + (sideW ? 46 * sc + sideW : 0) <= MAXW) break;
      }
    } else if (hasPill) {
      sc = 1; sideW = measureSide(1);
    }

    const row1H = hasNum ? numAsc : (hasPill ? 56 : 0);
    const whoH = 26, tagH = 16;
    const items = [];
    if (row1H) items.push(["row", row1H]);
    if (hasWho) items.push(["who", whoH]);
    if (hasTag) items.push(["tag", tagH]);
    let total = 0;
    items.forEach(([k, h], i) => { total += h; if (i) total += (items[i - 1][0] === "row" ? 38 : 24); });
    const top = Math.min(Math.max(295 - total / 2, 86), 430 - total);
    const blockTop = top;

    let rowCenter = null;
    let y = blockTop;
    items.forEach(([k, h], i) => {
      if (i) y += (items[i - 1][0] === "row" ? 38 : 24);
      const top_ = y, bottom = y + h;
      if (k === "row") {
        rowCenter = top_ + h / 2;
        if (hasNum) {
          ctx.save();
          font(900, numSize);
          if (hasLetterSpacing) ctx.letterSpacing = (-numSize * 0.03) + "px";
          ctx.fillStyle = "#fff"; ctx.textAlign = "left";
          ctx.shadowColor = "rgba(" + th.glow + ",.55)"; ctx.shadowBlur = 36;
          ctx.fillText(followers, X0, bottom);
          ctx.restore();
          const sx = X0 + numW + 46 * sc;
          ctx.save();
          font(600, 48 * sc); ctx.fillStyle = "#ececee"; ctx.textAlign = "left";
          let labelBase = bottom;
          if (hasPill) {
            const ph = 56 * sc, pTop = bottom - 6 * sc - ph;
            drawPill(th, pillText, isNegative(change), sx, pTop, sc);
            labelBase = pTop - 18 * sc;
          }
          font(600, 48 * sc); ctx.fillStyle = "#ececee";
          ctx.fillText("followers", sx, labelBase);
          ctx.restore();
        } else {
          drawPill(th, pillText, isNegative(change), X0, top_, 1);
        }
      } else if (k === "who") {
        let size = 29, parts = parseBold(s.who), total_ = 0;
        const measure = () => { total_ = 0; parts.forEach((p) => { font(p.b ? 700 : 400, size); total_ += width(p.t); }); return total_; };
        while (measure() > MAXW && size > 16) size -= 1;
        let x = X0;
        ctx.save(); ctx.textAlign = "left";
        parts.forEach((p) => {
          font(p.b ? 700 : 400, size);
          ctx.fillStyle = p.b ? "#fff" : "#e2e2e5";
          ctx.fillText(p.t, x, bottom); x += width(p.t);
        });
        ctx.restore();
      } else if (k === "tag") {
        const text = s.tagline.toUpperCase();
        let size = 22, sp = 2.6;
        font(600, size);
        while (spaced(text, sp) > MAXW && size > 12) { size -= 1; font(600, size); sp = Math.max(1, sp - 0.1); }
        ctx.save(); ctx.fillStyle = "#9b9ba3"; ctx.textAlign = "left";
        drawSpaced(text, X0, bottom, sp);
        ctx.restore();
      }
      y += h;
    });

    if (hasHook) {
      const hook = wrapHook(s.hook);
      const center = rowCenter !== null ? rowCenter : (items.length ? blockTop + total / 2 : 250);
      const rx0 = hook.maxW / 2 + 26;
      const cx = Math.max(268, 96 + rx0);
      drawBubble(th, hook, Math.min(cx, X0 - 44 - rx0), center);
    }

    const bits = [];
    if (hasNum) bits.push(followers + " followers");
    if (hasPill) bits.push(pillText);
    if (hasWho) bits.push(s.who.replace(/\*/g, ""));
    if (hasTag) bits.push(s.tagline);
    if (hasHook) bits.push("hook: " + s.hook);
    canvas.setAttribute("aria-label", "Banner preview, 1500 by 500 pixels. " + (bits.join(". ") || "Empty banner."));
  }

  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; render(); });
  }

  form.addEventListener("input", schedule);
  form.addEventListener("submit", (e) => e.preventDefault());

  $("bn-example").addEventListener("click", () => { write(EXAMPLE); render(); say("Loaded Willem’s example."); });
  $("bn-clear").addEventListener("click", () => {
    write({ ...EXAMPLE, followers: "", change: "", hook: "", who: "", tagline: "" });
    render(); $("bn-followers").focus(); say("Cleared. Type your own values.");
  });

  $("bn-zone-toggle").addEventListener("change", (e) => { zone.toggleAttribute("hidden", !e.target.checked); });

  function say(msg) { status.textContent = ""; requestAnimationFrame(() => { status.textContent = msg; }); }

  $("bn-download").addEventListener("click", () => {
    render();
    canvas.toBlob((blob) => {
      if (!blob) { say("Sorry, your browser could not create the PNG."); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "x-banner.png";
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      say("Downloaded x-banner.png, " + W + " by " + H + " pixels.");
    }, "image/png");
  });

  write(EXAMPLE);
  render();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(render);
  window.__bannerRender = render;
})();
