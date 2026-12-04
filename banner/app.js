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
    showHook: true, showFollowers: true, showChange: true, showWho: true, showTagline: true,
    corner: "none", cornerText: ""
  };

  const $ = (id) => document.getElementById(id);
  const canvas = $("bn-canvas");
  const ctx = canvas.getContext("2d");
  const form = $("bn-form");
  const status = $("bn-status");
  const zone = $("bn-zone");
  const hasLetterSpacing = "letterSpacing" in ctx;
  let photo = null;

  function read() {
    const v = (id) => $(id).value.trim();
    const c = (id) => $(id).checked;
    const theme = (form.elements.theme && form.elements.theme.value) || "red";
    return {
      followers: v("bn-followers"), change: v("bn-change"), period: v("bn-period"),
      hook: v("bn-hook"), who: v("bn-who"), tagline: v("bn-tagline"),
      theme: THEMES[theme] ? theme : "red",
      showHook: c("bn-show-hook"), showFollowers: c("bn-show-followers"), showChange: c("bn-show-change"),
      showWho: c("bn-show-who"), showTagline: c("bn-show-tagline"),
      corner: (form.elements.corner && form.elements.corner.value) || "none",
      cornerText: $("bn-corner").value.trim()
    };
  }

  function write(s) {
    $("bn-followers").value = s.followers; $("bn-change").value = s.change; $("bn-period").value = s.period;
    $("bn-hook").value = s.hook; $("bn-who").value = s.who; $("bn-tagline").value = s.tagline;
    form.elements.theme.value = s.theme;
    $("bn-show-hook").checked = s.showHook; $("bn-show-followers").checked = s.showFollowers;
    $("bn-show-change").checked = s.showChange; $("bn-show-who").checked = s.showWho;
    $("bn-show-tagline").checked = s.showTagline;
    form.elements.corner.value = s.corner || "none";
    $("bn-corner").value = s.cornerText || "";
    syncCornerField();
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

  const SAFE = { left: 60, top: 70, right: 1440, bottom: 430 };

  function sanitizeHandle(raw) {
    let t = String(raw || "").trim();
    t = t.replace(/^https?:\/\//i, "");
    t = t.replace(/^(www\.)?(x|twitter)\.com\//i, "");
    t = t.split("/")[0];
    t = t.replace(/^@+/, "");
    t = t.replace(/[^A-Za-z0-9_]/g, "").slice(0, 15);
    return t ? "@" + t : "";
  }

  function sanitizeWebsite(raw) {
    let t = String(raw || "").trim();
    t = t.replace(/^https?:\/\//i, "");
    t = t.replace(/^\/\//, "");
    t = t.replace(/^www\./i, "");
    t = t.replace(/[?#].*$/, "");
    t = t.replace(/\/+$/, "");
    t = t.replace(/\s+/g, "");
    return t;
  }

  function formatCorner(s) {
    if (s.corner === "handle") return sanitizeHandle(s.cornerText);
    if (s.corner === "website") return sanitizeWebsite(s.cornerText);
    return "";
  }

  function measureCorner(text) {
    if (!text) return null;
    let size = 22;
    font(600, size);
    const maxW = 480;
    while (width(text) > maxW && size > 14) { size -= 1; font(600, size); }
    let draw = text;
    if (width(draw) > maxW) {
      while (draw.length > 1 && width(draw + "\u2026") > maxW) draw = draw.slice(0, -1);
      draw += "\u2026";
    }
    font(600, size);
    const w = width(draw);
    const m = ctx.measureText(draw);
    const ascent = m.actualBoundingBoxAscent || size * 0.8;
    const descent = m.actualBoundingBoxDescent || size * 0.2;
    const baseline = SAFE.bottom - 4 - descent;
    return { text: draw, size, x: SAFE.right, baseline, left: SAFE.right - w, right: SAFE.right, top: baseline - ascent, bottom: baseline + descent, w };
  }

  function drawCorner(th, box) {
    ctx.save();
    font(600, box.size);
    // Theme bright accent (same colour family as the chosen theme) so small type stays readable on the dark banner.
    ctx.fillStyle = th.bright;
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    ctx.shadowColor = "rgba(0,0,0,.7)";
    ctx.shadowBlur = 8;
    ctx.fillText(box.text, box.x, box.baseline);
    ctx.restore();
  }

  function layoutPhoto(want, corner) {
    const gap = 16;
    const availTop = SAFE.top;
    const availBottom = corner ? Math.min(SAFE.bottom, corner.top - gap) : SAFE.bottom;
    const availH = Math.max(80, availBottom - availTop);
    const size = Math.min(want, availH);
    const left = SAFE.right - size;
    const top = availTop + (availH - size) / 2;
    return { left, top, size, right: SAFE.right, bottom: top + size };
  }

  function drawPhoto(th, img, box, shape) {
    const { left, top, size } = box;
    const radius = shape === "circle" ? size / 2 : Math.max(18, size * 0.18);
    const cx = left + size / 2, cy = top + size / 2;
    ctx.save();
    ctx.shadowColor = "rgba(" + th.glow + ",.6)";
    ctx.shadowBlur = 32;
    ctx.beginPath();
    if (shape === "circle") ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
    else ctx.roundRect(left, top, size, size, radius);
    ctx.fillStyle = "#111";
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    if (shape === "circle") ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
    else ctx.roundRect(left, top, size, size, radius);
    ctx.clip();
    const iw = img.width, ih = img.height;
    const scale = Math.max(size / iw, size / ih);
    const dw = iw * scale, dh = ih * scale;
    ctx.drawImage(img, left + (size - dw) / 2, top + (size - dh) / 2, dw, dh);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    if (shape === "circle") ctx.arc(cx, cy, size / 2 - 1.5, 0, Math.PI * 2);
    else ctx.roundRect(left + 1.5, top + 1.5, size - 3, size - 3, Math.max(0, radius - 1.5));
    ctx.strokeStyle = th.bright;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  function rowMaxW(top, bottom, corner, base) {
    if (!corner) return base;
    if (bottom < corner.top - 12 || top > corner.bottom + 12) return base;
    return Math.max(80, corner.left - 28 - 472);
  }

  function syncCornerField(opts) {
    const kind = (form.elements.corner && form.elements.corner.value) || "none";
    const field = $("bn-corner-field");
    const input = $("bn-corner");
    const hint = $("bn-corner-h");
    const lab = $("bn-corner-lab");
    const show = kind !== "none";
    const wasHidden = field.hidden;
    field.hidden = !show;
    input.disabled = !show;
    if (kind === "handle") {
      lab.textContent = "X handle";
      input.placeholder = "@willemvroom";
      input.setAttribute("inputmode", "text");
      hint.textContent = "An @ is added for you.";
    } else if (kind === "website") {
      lab.textContent = "Website";
      input.placeholder = "willemvroom.com";
      input.setAttribute("inputmode", "url");
      hint.textContent = "https:// and www. are removed for you.";
    }
    if (opts && opts.focus && show && wasHidden) input.focus();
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
    const cornerText = formatCorner(s);
    font(600, 22);
    const corner = measureCorner(cornerText);
    const shape = (form.elements["photo-shape"] && form.elements["photo-shape"].value) || "rounded";
    const want = Math.max(140, Math.min(280, Number($("bn-photo-size").value) || 200));
    const pBox = photo ? layoutPhoto(want, corner) : null;

    drawBackground(th);
    ctx.textBaseline = "alphabetic";

    const X0 = 472, RIGHT = pBox ? pBox.left - 36 : 1440, MAXW = Math.max(200, RIGHT - X0);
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
        const whoMax = rowMaxW(top_, bottom, corner, MAXW);
        while (measure() > whoMax && size > 16) size -= 1;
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
        const tagMax = rowMaxW(top_, bottom, corner, MAXW);
        while (spaced(text, sp) > tagMax && size > 12) { size -= 1; font(600, size); sp = Math.max(1, sp - 0.1); }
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

    if (pBox) drawPhoto(th, photo.bitmap, pBox, shape);
    if (corner) drawCorner(th, corner);

    const bits = [];
    if (hasNum) bits.push(followers + " followers");
    if (hasPill) bits.push(pillText);
    if (hasWho) bits.push(s.who.replace(/\*/g, ""));
    if (hasTag) bits.push(s.tagline);
    if (hasHook) bits.push("hook: " + s.hook);
    if (corner) bits.push(corner.text);
    if (pBox) bits.push("photo on the right");
    canvas.setAttribute("aria-label", "Banner preview, 1500 by 500 pixels. " + (bits.join(". ") || "Empty banner."));
  }

  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; render(); });
  }

  form.addEventListener("input", schedule);
  form.addEventListener("change", (e) => {
    if (e.target && e.target.name === "corner") syncCornerField({ focus: true });
  });
  form.addEventListener("submit", (e) => e.preventDefault());

  $("bn-example").addEventListener("click", () => {
    clearPhoto(); resetPhotoControls(); write(EXAMPLE); render(); say("Loaded Willem’s example.");
  });
  $("bn-clear").addEventListener("click", () => {
    clearPhoto(); resetPhotoControls();
    write({ ...EXAMPLE, followers: "", change: "", hook: "", who: "", tagline: "", corner: "none", cornerText: "" });
    render(); $("bn-followers").focus(); say("Cleared. Type your own values.");
  });

  $("bn-zone-toggle").addEventListener("change", (e) => { zone.toggleAttribute("hidden", !e.target.checked); });

  function say(msg) { status.textContent = ""; requestAnimationFrame(() => { status.textContent = msg; }); }

  function resetPhotoControls() {
    form.elements["photo-shape"].value = "rounded";
    $("bn-photo-size").value = "200";
  }

  function clearPhoto(msg) {
    if (photo && photo.bitmap && typeof photo.bitmap.close === "function") {
      try { photo.bitmap.close(); } catch (e) {}
    }
    photo = null;
    $("bn-photo").value = "";
    $("bn-photo-opts").hidden = true;
    $("bn-photo-remove").hidden = true;
    $("bn-photo-name").hidden = true;
    $("bn-photo-name").textContent = "";
    if (msg) say(msg);
  }

  function decodeWithReader(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("read"));
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("decode"));
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function loadPhoto(file) {
    if (!file) return;
    const name = file.name || "photo";
    const type = (file.type || "").toLowerCase();
    const heic = type.includes("heic") || type.includes("heif") || /\.hei[cf]$/i.test(name);
    if (file.size > 20 * 1024 * 1024) { say("That file is too large. Try a smaller photo."); return; }
    try {
      let bmp = null;
      if (typeof createImageBitmap === "function") {
        try { bmp = await createImageBitmap(file); } catch (e) { bmp = null; }
      }
      if (!bmp) bmp = await decodeWithReader(file);
      if (photo && photo.bitmap && typeof photo.bitmap.close === "function") {
        try { photo.bitmap.close(); } catch (e) {}
      }
      photo = { bitmap: bmp, name };
      $("bn-photo-opts").hidden = false;
      $("bn-photo-remove").hidden = false;
      $("bn-photo-name").hidden = false;
      $("bn-photo-name").textContent = "Using “" + name + "”.";
      render();
      say("Photo added. It stays in your browser.");
    } catch (err) {
      say(heic
        ? "This browser could not read the HEIC photo. Try a PNG, JPG or WebP."
        : "That file could not be read. Try a PNG, JPG or WebP.");
    }
  }

  $("bn-photo").addEventListener("change", (e) => { loadPhoto(e.target.files && e.target.files[0]); });
  $("bn-photo-remove").addEventListener("click", () => { clearPhoto("Photo removed."); render(); });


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
