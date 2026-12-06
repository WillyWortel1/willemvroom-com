/* Quote Card: your own text as a clean image. No X logo, no badge. Runs in the browser. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var q = $("st-quote"), nm = $("st-name"), hd = $("st-handle"), custom = $("st-custom"), fgPick = $("st-fg");
  var zone = $("st-zone"), zoneToggle = $("st-zone-toggle"), zoneLab = $("st-zone-lab"), contrastEl = $("st-contrast-h");
  var shiftX = $("st-shift-x"), shiftY = $("st-shift-y"), blockW = $("st-block-w"), typo = $("st-type");
  var shiftXOut = $("st-shift-x-out"), shiftYOut = $("st-shift-y-out"), blockWOut = $("st-block-w-out"), typoOut = $("st-type-out");
  var typoHint = $("st-type-h"), layoutPos = $("st-layout-pos");
  var FONTS = {
    sans: 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    serif: 'Georgia, "Times New Roman", Times, serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
    rounded: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif'
  };
  /* Existing Paper, Ink, Red, Ocean and Sunset keep the same colours. */
  var BGS = {
    paper: { fill: "#f6f3ec", fg: "#141414", mu: "#5b5b5b", ac: "#d62828" },
    snow: { fill: "#ffffff", fg: "#111111", mu: "#4b4b4b", ac: "#111111" },
    gold: { fill: "#f3e6c4", fg: "#1a1408", mu: "#5c4a28", ac: "#1a1408" },
    sand: { fill: "#e8dcc8", fg: "#2a2418", mu: "#5c5346", ac: "#2a2418" },
    blush: { fill: "#f3d5d8", fg: "#3a1518", mu: "#6b3a40", ac: "#3a1518" },
    sky: { grad: ["#7eb6d9", "#d8ecf8"], fg: "#102030", mu: "#2a3c4a", ac: "#102030" },
    ink: { fill: "#0f1115", fg: "#f5f5f5", mu: "#a1a1aa", ac: "#ff4d5a" },
    charcoal: { fill: "#1a1a1a", fg: "#f5f5f5", mu: "#a8a8a8", ac: "#f5f5f5" },
    slate: { fill: "#2f3a4a", fg: "#f4f6f8", mu: "#c5ccd4", ac: "#f4f6f8" },
    wine: { fill: "#5c1220", fg: "#ffffff", mu: "#f0c4cc", ac: "#ffffff" },
    red: { fill: "#c81e2b", fg: "#ffffff", mu: "#ffd6d9", ac: "#ffffff" },
    ocean: { grad: ["#0f3d5e", "#1f7a8c"], fg: "#ffffff", mu: "#cde7ee", ac: "#9be7ff" },
    forest: { grad: ["#0b3d2e", "#1a6b4a"], fg: "#ffffff", mu: "#c6ead9", ac: "#b8f0d4" },
    midnight: { grad: ["#0a1020", "#1e3a5f"], fg: "#ffffff", mu: "#c5d4e8", ac: "#9be7ff" },
    sunset: { grad: ["#ff7a59", "#7b2ff7"], fg: "#ffffff", mu: "#ffe3f0", ac: "#ffffff" },
    violet: { grad: ["#2d1b4e", "#6b3fa0"], fg: "#ffffff", mu: "#e0d0f5", ac: "#ffffff" }
  };
  /* Exact X header safe zone and profile-photo overlay from /banner/. */
  var SAFE = { left: 60, top: 70, right: 1440, bottom: 430 };
  var AVATAR = { cx: 207, cy: 500, r: 167 };
  var DEF = { q: q.value, n: nm.value, h: hd.value };
  var fgTouched = false, typoTouched = false, lastFill = custom.value;
  var COL_TOP = 90, BANNER_DEF = { x: 50, y: 50, w: 1200 };
  function val(name) { return document.querySelector('input[name="' + name + '"]:checked').value; }

  function chan(c) {
    c = c / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  function relLum(hex) {
    var n = parseInt(hex.slice(1), 16);
    return 0.2126 * chan(n >> 16) + 0.7152 * chan(n >> 8 & 255) + 0.0722 * chan(n & 255);
  }
  function contrastRatio(a, b) {
    var L1 = relLum(a), L2 = relLum(b), hi = Math.max(L1, L2), lo = Math.min(L1, L2);
    return (hi + 0.05) / (lo + 0.05);
  }
  function worstContrast(fg, bg) {
    var stops = bg.grad || [bg.fill], i, m = Infinity, c;
    for (i = 0; i < stops.length; i++) {
      c = contrastRatio(fg, stops[i]);
      if (c < m) m = c;
    }
    return m;
  }
  function bestFg(bg) {
    var stops = bg.grad || [bg.fill], i, black = 0, white = 0;
    for (i = 0; i < stops.length; i++) {
      black += contrastRatio("#111111", stops[i]);
      white += contrastRatio("#ffffff", stops[i]);
    }
    return black >= white ? "#111111" : "#ffffff";
  }
  function mutedFrom(fg, bg) {
    var n = parseInt(fg.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255;
    var t = 0.28, i, hex, rr, gg, bb, s, stops = bg.grad || [bg.fill];
    for (i = 0; i < 8; i++) {
      s = stops[0];
      rr = Math.round(r * (1 - t) + parseInt(s.slice(1, 3), 16) * t);
      gg = Math.round(g * (1 - t) + parseInt(s.slice(3, 5), 16) * t);
      bb = Math.round(b * (1 - t) + parseInt(s.slice(5, 7), 16) * t);
      hex = "#" + [rr, gg, bb].map(function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
      if (worstContrast(hex, bg) >= 4.5) return hex;
      t -= 0.04;
    }
    return fg;
  }
  function wrap(text, maxW) {
    var out = [];
    text.split(/\n/).forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean), line = "";
      if (!words.length) { out.push(""); return; }
      words.forEach(function (w) {
        var t = line ? line + " " + w : w;
        if (ctx.measureText(t).width <= maxW || !line) line = t; else { out.push(line); line = w; }
      });
      out.push(line);
    });
    return out;
  }

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function posLabel(v, low, mid, high) {
    v = +v;
    if (v <= 0) return low;
    if (v >= 100) return high;
    if (v === 50) return mid;
    return v + "%";
  }
  function avatarMaxBottom(left, width) {
    var x0 = Math.max(left, AVATAR.cx - AVATAR.r);
    var x1 = Math.min(left + width, AVATAR.cx + AVATAR.r);
    var maxB = SAFE.bottom;
    if (x0 <= x1) {
      var xNear = Math.max(x0, Math.min(AVATAR.cx, x1));
      var inside = AVATAR.r * AVATAR.r - (xNear - AVATAR.cx) * (xNear - AVATAR.cx);
      if (inside > 0) maxB = Math.min(maxB, Math.floor(AVATAR.cy - Math.sqrt(inside)) - 16);
    }
    return maxB;
  }
  function bannerBox() {
    var width = clamp(Math.round(+blockW.value), 400, SAFE.right - SAFE.left);
    var minLeft = SAFE.left, maxLeft = SAFE.right - width;
    var left = Math.round(minLeft + (maxLeft - minLeft) * (+shiftX.value / 100));
    return { left: left, width: width, minTop: COL_TOP, maxBottom: avatarMaxBottom(left, width) };
  }
  function typoMetrics(k, H, name, handle) {
    k = k || 1;
    var markSize = Math.max(16, Math.round(H * 0.14 * k));
    var ns = Math.max(12, Math.round(H * 0.056 * k));
    var hs = Math.max(10, Math.round(ns * 0.85));
    var barH = Math.max(3, Math.round(H * 0.008 * Math.min(1.25, Math.max(0.75, k))));
    var markPad = Math.round(markSize * 0.58);
    var gap = Math.max(10, Math.round(18 * k));
    var footH = barH + (name ? ns + 8 : 0) + (handle ? hs + 6 : 0);
    return { k: k, markSize: markSize, markPad: markPad, ns: ns, hs: hs, barH: barH, gap: gap, footH: footH };
  }
  function measureQuote(text, font, size, maxW, typ) {
    var lh = size * 1.28;
    ctx.font = "600 " + size + "px " + font;
    var lines = wrap(text, maxW);
    var quoteH = typ.markPad + lines.length * lh + Math.round(size * 0.25);
    return { lines: lines, lh: lh, quoteH: quoteH, blockH: quoteH + (typ.footH ? typ.gap + typ.footH : 0) };
  }
  function autoQuoteSize(text, font, maxW, availH, H, name, handle, startSize) {
    var typ = typoMetrics(1, H, name, handle), size = startSize, m;
    for (; size > 16; size -= 2) {
      m = measureQuote(text, font, size, maxW, typ);
      if (m.blockH <= availH) break;
    }
    return size;
  }
  function maxQuoteSize(text, font, maxW, availH, H, name, handle, autoSize) {
    var size = autoSize, typ, m;
    for (size = autoSize + 2; size <= Math.min(160, Math.floor(availH)); size += 2) {
      typ = typoMetrics(size / autoSize, H, name, handle);
      m = measureQuote(text, font, size, maxW, typ);
      if (m.blockH > availH) return size - 2;
    }
    return size - 2;
  }
  function pickTypeSize(autoSize, maxFit) {
    var requested = +typo.value, used = autoSize, warn = false;
    typo.min = "16"; typo.max = String(Math.max(16, maxFit));
    if (!typoTouched) {
      typo.value = String(autoSize);
      used = autoSize;
    } else {
      used = clamp(requested, 16, maxFit);
      typo.value = String(used);
      if (used < requested) warn = true;
    }
    typoOut.value = typoTouched ? used + " px" : "Auto";
    typo.setAttribute("aria-valuetext", typoOut.value);
    typoHint.hidden = !warn;
    typoHint.textContent = warn ? "The text size was reduced so it stays in the block." : "";
    typoHint.className = warn ? "st-hint st-flag" : "st-hint";
    return used;
  }
  function updatePosReadout() {
    shiftXOut.value = posLabel(shiftX.value, "Left", "Centre", "Right");
    shiftYOut.value = posLabel(shiftY.value, "Top", "Centre", "Bottom");
    blockWOut.value = blockW.value + " px";
    shiftX.setAttribute("aria-valuetext", shiftXOut.value);
    shiftY.setAttribute("aria-valuetext", shiftYOut.value);
    blockW.setAttribute("aria-valuetext", blockWOut.value);
  }
  function resetLayout() {
    shiftX.value = String(BANNER_DEF.x);
    shiftY.value = String(BANNER_DEF.y);
    blockW.value = String(BANNER_DEF.w);
    typoTouched = false;
    updatePosReadout();
    draw();
    S.say("Layout reset to the default position, width and text size.");
  }

  function theme() {
    var key = val("bg"), bg = BGS[key], warn = "";
    if (key === "custom") {
      var fill = custom.value, auto = bestFg({ fill: fill }), fg = fgPick.value || auto;
      var bgChanged = fill !== lastFill;
      lastFill = fill;
      if (!fgTouched) {
        fg = auto;
        if (fgPick.value !== fg) fgPick.value = fg;
      } else if (bgChanged && contrastRatio(fg, fill) < 4.5) {
        fg = auto;
        fgPick.value = fg;
        fgTouched = false;
        warn = "The text colour was changed so it stays readable on this background.";
      } else if (contrastRatio(fg, fill) < 4.5) {
        warn = "This text colour is hard to read on that background. Try a lighter or darker text colour.";
      }
      bg = { fill: fill, fg: fg, mu: mutedFrom(fg, { fill: fill }), ac: fg };
    }
    return { bg: bg, warn: warn };
  }

  function showContrast(msg) {
    contrastEl.hidden = !msg;
    contrastEl.textContent = msg || "";
    if (msg) contrastEl.className = "st-hint st-flag";
    else contrastEl.className = "st-hint";
  }

  function drawCard(W, H, wide, bg, font) {
    var pad = Math.round(W * .09), maxW = W - pad * 2;
    var footH = Math.round(H * (wide ? .2 : .16)), top = pad + Math.round(H * (wide ? .1 : .09)), avail = H - top - footH - pad * .6;
    var text = (q.value || " ").trim().slice(0, 400), name = nm.value.trim(), handle = hd.value.trim();
    var autoSize = Math.round(H * (wide ? .095 : .075)), lines, lh;
    for (; autoSize > 18; autoSize -= 2) {
      ctx.font = "600 " + autoSize + "px " + font; lh = autoSize * 1.3; lines = wrap(text, maxW);
      if (lines.length * lh <= avail) break;
    }
    var size = pickTypeSize(autoSize, autoSize), k = autoSize ? size / autoSize : 1;
    ctx.font = "600 " + size + "px " + font; lh = size * 1.3; lines = wrap(text, maxW);
    var mark = Math.round(H * (wide ? .2 : .16) * k);
    ctx.fillStyle = bg.ac; ctx.font = "700 " + mark + "px Georgia, serif"; ctx.textBaseline = "top";
    ctx.fillText("“", pad - 6, pad - H * .03);
    ctx.fillStyle = bg.fg; ctx.textBaseline = "alphabetic";
    ctx.font = "600 " + size + "px " + font;
    var y = top + size; lines.forEach(function (l) { ctx.fillText(l, pad, y); y += lh; });
    var fy = H - pad - Math.round(H * .02);
    ctx.fillStyle = bg.ac; ctx.fillRect(pad, fy - Math.round(H * (wide ? .14 : .11)), Math.round(W * .06), Math.max(4, Math.round(H * .006)));
    var ns = Math.round(H * (wide ? .05 : .036) * k);
    ctx.font = "700 " + ns + "px " + font; ctx.fillStyle = bg.fg;
    if (name) ctx.fillText(name.slice(0, 50), pad, fy - (handle ? ns * 1.15 : 0));
    ctx.font = "400 " + Math.round(ns * .85) + "px " + font; ctx.fillStyle = bg.mu;
    if (handle) ctx.fillText(handle.slice(0, 40), pad, fy);
    return text;
  }

  function drawBanner(bg, font) {
    var W = 1500, H = 500;
    var text = (q.value || " ").trim().slice(0, 400), name = nm.value.trim(), handle = hd.value.trim();
    var box = bannerBox(), avail = Math.max(24, box.maxBottom - box.minTop);
    var autoSize = autoQuoteSize(text, font, box.width, avail, H, name, handle, Math.round(H * 0.12));
    var maxFit = maxQuoteSize(text, font, box.width, avail, H, name, handle, autoSize);
    var size = pickTypeSize(autoSize, maxFit);
    var typ = typoMetrics(autoSize ? size / autoSize : 1, H, name, handle);
    var m = measureQuote(text, font, size, box.width, typ);
    var maxTop = Math.max(box.minTop, box.maxBottom - m.blockH);
    var blockTop = Math.round(box.minTop + (maxTop - box.minTop) * (+shiftY.value / 100));
    ctx.fillStyle = bg.ac; ctx.font = "700 " + typ.markSize + "px Georgia, serif"; ctx.textBaseline = "top";
    ctx.fillText("“", box.left, blockTop);
    ctx.fillStyle = bg.fg; ctx.textBaseline = "alphabetic";
    ctx.font = "600 " + size + "px " + font;
    var y = blockTop + typ.markPad + size;
    m.lines.forEach(function (l) { ctx.fillText(l, box.left, y); y += m.lh; });
    if (typ.footH) {
      var footBottom = blockTop + m.blockH;
      ctx.textBaseline = "bottom";
      if (handle) {
        ctx.font = "400 " + typ.hs + "px " + font; ctx.fillStyle = bg.mu;
        ctx.fillText(handle.slice(0, 40), box.left, footBottom);
      }
      if (name) {
        ctx.font = "700 " + typ.ns + "px " + font; ctx.fillStyle = bg.fg;
        ctx.fillText(name.slice(0, 50), box.left, footBottom - (handle ? typ.hs + 6 : 0));
      }
      var barBottom = footBottom - (handle ? typ.hs + 6 : 0) - (name ? typ.ns + 8 : 0);
      ctx.fillStyle = bg.ac;
      ctx.fillRect(box.left, barBottom - typ.barH, Math.round(W * 0.05 * Math.min(1.15, typ.k)), typ.barH);
    }
    return text;
  }

  function draw() {
    var sizeKey = val("size"), banner = sizeKey === "banner", wide = sizeKey === "wide";
    var W = banner ? 1500 : wide ? 1200 : 1080, H = banner ? 500 : wide ? 675 : 1080;
    canvas.width = W; canvas.height = H;
    var themed = theme(), bg = themed.bg, font = FONTS[val("font")];
    if (bg.grad) { var g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, bg.grad[0]); g.addColorStop(1, bg.grad[1]); ctx.fillStyle = g; }
    else ctx.fillStyle = bg.fill;
    ctx.fillRect(0, 0, W, H);
    var text = banner ? drawBanner(bg, font) : drawCard(W, H, wide, bg, font);
    var name = nm.value.trim(), handle = hd.value.trim();
    canvas.setAttribute("aria-label", "Preview of your quote card, " + W + " by " + H + " pixels: “" + text.slice(0, 120) + "”" + (name ? " — " + name : "") + (handle ? " " + handle : ""));
    $("st-custom-f").hidden = val("bg") !== "custom";
    zoneLab.hidden = !banner;
    layoutPos.hidden = !banner;
    if (!banner) zone.hidden = true;
    else zone.hidden = !zoneToggle.checked;
    updatePosReadout();
    showContrast(themed.warn);
  }

  var t = 0;
  function later() { clearTimeout(t); t = setTimeout(draw, 60); }
  [q, nm, hd].forEach(function (el) { el.addEventListener("input", later); });
  custom.addEventListener("input", function () { draw(); });
  fgPick.addEventListener("input", function () { fgTouched = true; draw(); });
  typo.addEventListener("input", function () { typoTouched = true; draw(); });
  [shiftX, shiftY, blockW].forEach(function (el) { el.addEventListener("input", function () { updatePosReadout(); draw(); }); });
  $("st-layout-reset").addEventListener("click", resetLayout);
  zoneToggle.addEventListener("change", function () {
    zone.hidden = !zoneToggle.checked;
    S.say(zoneToggle.checked ? "Safe zone shown on the preview, not in the download." : "Safe zone hidden.");
  });
  document.querySelectorAll('input[name="font"],input[name="bg"],input[name="size"]').forEach(function (r) {
    r.addEventListener("change", function () { draw(); S.say(r.nextElementSibling.textContent + " selected."); });
  });
  $("st-example").addEventListener("click", function () {
    q.value = DEF.q; nm.value = DEF.n; hd.value = DEF.h; draw(); S.say("Example text restored.");
  });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      draw();
      return S.toBlob(canvas, "image/png").then(function (b) {
        return { blob: b, name: "quote-card-" + canvas.width + "x" + canvas.height + ".png" };
      });
    }
  });
  $("st-download").disabled = false; $("st-share").disabled = false;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  draw();
})();
