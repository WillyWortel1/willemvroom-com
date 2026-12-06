/* Quote Card: your own text as a clean image. No X logo, no badge. Runs in the browser. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var q = $("st-quote"), nm = $("st-name"), hd = $("st-handle"), custom = $("st-custom"), fgPick = $("st-fg");
  var zone = $("st-zone"), zoneToggle = $("st-zone-toggle"), zoneLab = $("st-zone-lab"), contrastEl = $("st-contrast-h");
  var shiftX = $("st-shift-x"), shiftY = $("st-shift-y"), blockW = $("st-block-w"), typo = $("st-type"), weightEl = $("st-weight");
  var shiftXOut = $("st-shift-x-out"), shiftYOut = $("st-shift-y-out"), blockWOut = $("st-block-w-out"), typoOut = $("st-type-out"), weightOut = $("st-weight-out");
  var typoHint = $("st-type-h"), layoutPos = $("st-layout-pos"), dragLive = $("st-drag-live");
  var FONTS = {
    sans: 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    serif: 'Georgia, "Times New Roman", Times, serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
    rounded: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif'
  };
  var FONT_WEIGHTS = {
    sans: [300, 400, 500, 600, 700, 800, 900],
    serif: [400, 700],
    mono: [400, 700],
    rounded: [400, 700]
  };
  var WEIGHT_NAMES = { 300: "Light", 400: "Regular", 500: "Medium", 600: "Semibold", 700: "Bold", 800: "Extrabold", 900: "Black" };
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
  var CLASSIC_BOTTOM = AVATAR.cy - AVATAR.r - 16;
  var DEF = { q: q.value, n: nm.value, h: hd.value };
  var fgTouched = false, typoTouched = false, xTouched = false, yTouched = false, wTouched = false, lastFill = custom.value;
  var COL_TOP = 90, BANNER_DEF = { x: 50, y: 50, w: 1200 };
  var preferredW = 0, frozenTop = null, lastBlock = null, lastLayout = null, lastBanner = false, drag = null;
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
  function snapWeight(fontKey, requested) {
    var avail = FONT_WEIGHTS[fontKey] || [400, 700], best = avail[0], d = 999, i, dd;
    for (i = 0; i < avail.length; i++) {
      dd = Math.abs(avail[i] - requested);
      if (dd < d) { d = dd; best = avail[i]; }
    }
    return best;
  }
  function updateWeightReadout(fontKey) {
    var used = snapWeight(fontKey, +weightEl.value);
    var label = WEIGHT_NAMES[used] || String(used);
    if (used !== +weightEl.value) label += " (" + used + ")";
    weightOut.value = label;
    weightEl.setAttribute("aria-valuetext", label);
    return used;
  }
  function sizeLayout(W, H, banner) {
    if (banner) {
      return {
        banner: true, W: W, H: H,
        minLeft: SAFE.left, maxRight: SAFE.right,
        minTop: COL_TOP, maxBottom: SAFE.bottom,
        minW: 400, maxW: SAFE.right - SAFE.left,
        defW: BANNER_DEF.w, defX: BANNER_DEF.x,
        startSize: Math.round(H * 0.12),
        autoAvail: CLASSIC_BOTTOM - COL_TOP
      };
    }
    var pad = Math.round(W * 0.09), wide = W > H;
    var quoteTop = pad + Math.round(H * (wide ? 0.1 : 0.09));
    var footH = Math.round(H * (wide ? 0.2 : 0.16));
    return {
      banner: false, W: W, H: H, wide: wide, pad: pad,
      minLeft: pad, maxRight: W - pad,
      minTop: pad, maxBottom: H - pad,
      classicQuoteTop: quoteTop,
      minW: 280, maxW: W - 2 * pad,
      defW: W - 2 * pad, defX: 0,
      startSize: Math.round(H * (wide ? 0.095 : 0.075)),
      autoAvail: H - quoteTop - footH - pad * 0.6
    };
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
  function avatarClearLeft(top, height) {
    var y0 = Math.max(top, AVATAR.cy - AVATAR.r);
    var y1 = Math.min(top + height, AVATAR.cy + AVATAR.r);
    if (y0 > y1) return -Infinity;
    var yNear = Math.max(y0, Math.min(AVATAR.cy, y1));
    var inside = AVATAR.r * AVATAR.r - (yNear - AVATAR.cy) * (yNear - AVATAR.cy);
    if (inside <= 0) return -Infinity;
    return Math.ceil(AVATAR.cx + Math.sqrt(inside) + 16);
  }
  function classicTop(layout, blockH) {
    if (layout.banner) {
      var maxTop = Math.max(layout.minTop, CLASSIC_BOTTOM - blockH);
      return Math.round(layout.minTop + (maxTop - layout.minTop) * 0.5);
    }
    var top = layout.classicQuoteTop;
    if (top + blockH > layout.maxBottom) top = Math.max(layout.minTop, layout.maxBottom - blockH);
    return top;
  }
  function yFromSlider(minTop, maxTop, classic) {
    var v = +shiftY.value;
    classic = clamp(classic, minTop, maxTop);
    if (v === 50) return Math.round(classic);
    if (v < 50) return Math.round(minTop + (classic - minTop) * (v / 50));
    return Math.round(classic + (maxTop - classic) * ((v - 50) / 50));
  }
  function sliderFromY(top, minTop, maxTop, classic) {
    classic = clamp(classic, minTop, maxTop);
    if (top <= classic) return Math.round(50 * (top - minTop) / Math.max(1, classic - minTop));
    return Math.round(50 + 50 * (top - classic) / Math.max(1, maxTop - classic));
  }
  function userWidth(layout) {
    return preferredW ? clamp(preferredW, layout.minW, layout.maxW) : layout.defW;
  }
  /* Leave a little sideways room when the avatar forces the block into the remaining space,
     so the Horizontal slider is not pinned at one end. Matches the default banner travel. */
  var MIN_X_TRAVEL = 180;
  function fitAvoidWidth(layout, wantedW, wantedLeft, top, blockH) {
    var width = clamp(Math.round(wantedW), layout.minW, layout.maxW);
    if (!layout.banner) return width;
    var need = avatarClearLeft(top, blockH);
    if (!(need > layout.minLeft)) return width;
    var room = layout.maxRight - need;
    if (room < layout.minW) return width;
    width = Math.min(width, room);
    if (room - width === 0 && room > layout.minW) {
      var travel = Math.min(MIN_X_TRAVEL, room - layout.minW);
      /* Snap to the width slider step so syncing the readout cannot change the value. */
      width = Math.max(layout.minW, Math.floor((room - travel) / 10) * 10);
    }
    return width;
  }
  function xRange(layout, width, top, blockH) {
    var minL = layout.minLeft, maxL = layout.maxRight - width;
    if (layout.banner) {
      var need = avatarClearLeft(top, blockH);
      if (need > minL && layout.maxRight - need >= layout.minW) minL = Math.max(minL, need);
    }
    if (maxL < minL) maxL = minL;
    return { minL: minL, maxL: maxL };
  }
  function sliderX(layout, width, top, blockH, xVal) {
    var range = xRange(layout, width, top, blockH), span = range.maxL - range.minL;
    if (span <= 0) return range.minL;
    return Math.round(range.minL + span * (clamp(xVal, 0, 100) / 100));
  }
  function placeBlock(layout, wantedLeft, wantedTop, wantedW, blockH) {
    var maxTop = Math.max(layout.minTop, layout.maxBottom - blockH);
    var top = clamp(Math.round(wantedTop), layout.minTop, maxTop);
    var width = fitAvoidWidth(layout, wantedW, wantedLeft, top, blockH);
    if (layout.banner) {
      var need = avatarClearLeft(top, blockH);
      if (need > layout.minLeft && layout.maxRight - need < layout.minW) {
        var rawLeft = clamp(Math.round(wantedLeft), layout.minLeft, layout.maxRight - width);
        var maxB = avatarMaxBottom(rawLeft, width);
        top = clamp(top, layout.minTop, Math.max(layout.minTop, maxB - blockH));
        width = fitAvoidWidth(layout, wantedW, wantedLeft, top, blockH);
      }
    }
    var range = xRange(layout, width, top, blockH);
    var left = clamp(Math.round(wantedLeft), range.minL, range.maxL);
    return { left: left, top: top, width: width };
  }
  function wantedFromSliders(layout, blockH) {
    var width = userWidth(layout);
    var xVal = xTouched ? +shiftX.value : layout.defX;
    var intendedLeft = Math.round(layout.minLeft + (layout.maxRight - width - layout.minLeft) * (xVal / 100));
    var maxTop = Math.max(layout.minTop, layout.maxBottom - blockH);
    var classic = classicTop(layout, blockH);
    var top;
    if (!yTouched) {
      if (typoTouched && frozenTop != null) {
        top = frozenTop;
        if (top + blockH > layout.maxBottom) top = Math.max(layout.minTop, layout.maxBottom - blockH);
      } else {
        top = classic;
        frozenTop = top;
      }
    } else if (layout.banner) {
      top = yFromSlider(layout.minTop, maxTop, classic);
    } else {
      top = Math.round(layout.minTop + (maxTop - layout.minTop) * (+shiftY.value / 100));
    }
    var box = placeBlock(layout, intendedLeft, top, width, blockH);
    box.left = sliderX(layout, box.width, box.top, blockH, xVal);
    return box;
  }
  function syncFromBox(box, layout, blockH) {
    var range = xRange(layout, box.width, box.top, blockH);
    var span = range.maxL - range.minL;
    if (span > 0) shiftX.value = String(Math.round(100 * (box.left - range.minL) / span));
    var maxTop = Math.max(layout.minTop, layout.maxBottom - blockH);
    if (layout.banner) shiftY.value = String(sliderFromY(box.top, layout.minTop, maxTop, classicTop(layout, blockH)));
    else shiftY.value = String(Math.round(100 * (box.top - layout.minTop) / Math.max(1, maxTop - layout.minTop)));
    blockW.min = String(layout.minW);
    blockW.max = String(layout.maxW);
    blockW.value = String(box.width);
  }
  function typoMetrics(k, H, name, handle, card) {
    k = k || 1;
    var markSize, ns, hs, barH, markPad, gap, footH;
    if (card) {
      markSize = Math.round(H * (card.wide ? 0.2 : 0.16) * k);
      ns = Math.max(12, Math.round(H * (card.wide ? 0.05 : 0.036) * k));
      hs = Math.max(10, Math.round(ns * 0.85));
      barH = Math.max(4, Math.round(H * 0.006));
      markPad = 0;
      gap = Math.max(14, Math.round(H * 0.025 * Math.min(1.25, Math.max(0.75, k))));
    } else {
      markSize = Math.max(16, Math.round(H * 0.14 * k));
      ns = Math.max(12, Math.round(H * 0.056 * k));
      hs = Math.max(10, Math.round(ns * 0.85));
      barH = Math.max(3, Math.round(H * 0.008 * Math.min(1.25, Math.max(0.75, k))));
      markPad = Math.round(markSize * 0.58);
      gap = Math.max(10, Math.round(18 * k));
    }
    footH = barH + (name ? ns + 8 : 0) + (handle ? hs + 6 : 0);
    return { k: k, markSize: markSize, markPad: markPad, ns: ns, hs: hs, barH: barH, gap: gap, footH: footH };
  }
  function measureQuote(text, font, size, maxW, typ, qw, lineH) {
    var lh = size * (lineH || 1.28);
    ctx.font = qw + " " + size + "px " + font;
    var lines = wrap(text, maxW);
    var quoteH = typ.markPad + lines.length * lh + Math.round(size * 0.25);
    return { lines: lines, lh: lh, quoteH: quoteH, blockH: quoteH + (typ.footH ? typ.gap + typ.footH : 0) };
  }
  function autoQuoteSize(text, font, maxW, availH, H, name, handle, startSize, qw, card) {
    var typ = typoMetrics(1, H, name, handle, card), size = startSize, m;
    for (; size > 16; size -= 2) {
      m = measureQuote(text, font, size, maxW, typ, qw, card ? 1.3 : 1.28);
      if (m.blockH <= availH) break;
    }
    return size;
  }
  function maxQuoteSize(text, font, maxW, availH, H, name, handle, autoSize, qw, card) {
    var size = autoSize, typ, m, cap = Math.min(200, Math.max(autoSize, Math.floor(availH)));
    for (size = autoSize + 2; size <= cap; size += 2) {
      typ = typoMetrics(size / autoSize, H, name, handle, card);
      m = measureQuote(text, font, size, maxW, typ, qw, card ? 1.3 : 1.28);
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
  function updatePosReadout(layout) {
    shiftXOut.value = posLabel(shiftX.value, "Left", "Centre", "Right");
    if (layout && !layout.banner) {
      shiftYOut.value = !yTouched ? "Default" : posLabel(shiftY.value, "Top", "Centre", "Bottom");
    } else {
      shiftYOut.value = posLabel(shiftY.value, "Top", "Centre", "Bottom");
    }
    blockWOut.value = blockW.value + " px";
    shiftX.setAttribute("aria-valuetext", shiftXOut.value);
    shiftY.setAttribute("aria-valuetext", shiftYOut.value);
    blockW.setAttribute("aria-valuetext", blockWOut.value);
  }
  function applySliderBounds(layout) {
    blockW.min = String(layout.minW);
    blockW.max = String(layout.maxW);
    if (!wTouched) {
      preferredW = layout.defW;
      blockW.value = String(layout.defW);
    } else {
      blockW.value = String(clamp(+blockW.value, layout.minW, layout.maxW));
    }
    if (!xTouched) shiftX.value = String(layout.defX);
    if (!yTouched) shiftY.value = layout.banner ? "50" : "0";
  }
  function resetLayout() {
    typoTouched = xTouched = yTouched = wTouched = false;
    frozenTop = null;
    preferredW = 0;
    weightEl.value = "600";
    updatePosReadout();
    draw();
    S.say("Layout reset to the default position, width, text size and weight.");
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

  function paintBlock(bg, font, typ, m, size, qw, nw, hw, box, W, card) {
    var left = box.left, blockTop = box.top;
    if (card) {
      ctx.fillStyle = bg.ac; ctx.font = "700 " + typ.markSize + "px Georgia, serif"; ctx.textBaseline = "top";
      ctx.fillText("“", left - 6, Math.max(0, blockTop - card.H * (card.wide ? 0.13 : 0.12)));
      ctx.fillStyle = bg.fg; ctx.textBaseline = "alphabetic";
      ctx.font = qw + " " + size + "px " + font;
      var y = blockTop + size;
      m.lines.forEach(function (l) { ctx.fillText(l, left, y); y += m.lh; });
    } else {
      ctx.fillStyle = bg.ac; ctx.font = "700 " + typ.markSize + "px Georgia, serif"; ctx.textBaseline = "top";
      ctx.fillText("“", left, blockTop);
      ctx.fillStyle = bg.fg; ctx.textBaseline = "alphabetic";
      ctx.font = qw + " " + size + "px " + font;
      y = blockTop + typ.markPad + size;
      m.lines.forEach(function (l) { ctx.fillText(l, left, y); y += m.lh; });
    }
    if (typ.footH) {
      var footBottom = blockTop + m.blockH, name = nm.value.trim(), handle = hd.value.trim();
      ctx.textBaseline = "bottom";
      if (handle) {
        ctx.font = hw + " " + typ.hs + "px " + font; ctx.fillStyle = bg.mu;
        ctx.fillText(handle.slice(0, 40), left, footBottom);
      }
      if (name) {
        ctx.font = nw + " " + typ.ns + "px " + font; ctx.fillStyle = bg.fg;
        ctx.fillText(name.slice(0, 50), left, footBottom - (handle ? typ.hs + 6 : 0));
      }
      var barBottom = footBottom - (handle ? typ.hs + 6 : 0) - (name ? typ.ns + 8 : 0);
      ctx.fillStyle = bg.ac;
      ctx.fillRect(left, barBottom - typ.barH, Math.round(W * (card ? 0.06 : 0.05) * Math.min(1.15, typ.k)), typ.barH);
    }
  }

  function drawLayout(W, H, layout, bg, font, fontKey) {
    var text = (q.value || " ").trim().slice(0, 400), name = nm.value.trim(), handle = hd.value.trim();
    var qw = snapWeight(fontKey, +weightEl.value);
    var nw = snapWeight(fontKey, Math.max(qw, 700));
    var hw = snapWeight(fontKey, Math.min(qw, 400));
    updateWeightReadout(fontKey);
    applySliderBounds(layout);
    var width = userWidth(layout);
    var card = layout.banner ? null : layout;
    var autoSize, maxFit, typ, m, size, box, fullAvail;
    if (layout.banner) {
      autoSize = autoQuoteSize(text, font, width, layout.autoAvail, H, name, handle, layout.startSize, qw, null);
      fullAvail = layout.maxBottom - layout.minTop;
      maxFit = maxQuoteSize(text, font, width, fullAvail, H, name, handle, autoSize, qw, null);
      size = pickTypeSize(autoSize, maxFit);
      typ = typoMetrics(autoSize ? size / autoSize : 1, H, name, handle, null);
      m = measureQuote(text, font, size, width, typ, qw, 1.28);
    } else {
      autoSize = layout.startSize;
      typ = typoMetrics(1, H, name, handle, card);
      for (; autoSize > 18; autoSize -= 2) {
        m = measureQuote(text, font, autoSize, width, typ, qw, 1.3);
        if (m.lines.length * m.lh <= layout.autoAvail) break;
      }
      fullAvail = layout.maxBottom - layout.minTop;
      maxFit = maxQuoteSize(text, font, width, fullAvail, H, name, handle, autoSize, qw, card);
      size = pickTypeSize(autoSize, maxFit);
      typ = typoMetrics(autoSize ? size / autoSize : 1, H, name, handle, card);
      m = measureQuote(text, font, size, width, typ, qw, 1.3);
    }
    box = wantedFromSliders(layout, m.blockH);
    if (box.width !== width) {
      if (layout.banner) {
        typ = typoMetrics(autoSize ? size / autoSize : 1, H, name, handle, null);
        m = measureQuote(text, font, size, box.width, typ, qw, 1.28);
      } else {
        typ = typoMetrics(autoSize ? size / autoSize : 1, H, name, handle, card);
        m = measureQuote(text, font, size, box.width, typ, qw, 1.3);
      }
      box = wantedFromSliders(layout, m.blockH);
    }
    syncFromBox(box, layout, m.blockH);
    paintBlock(bg, font, typ, m, size, qw, nw, hw, box, W, card);
    lastBlock = { left: box.left, top: box.top, width: box.width, height: m.blockH };
    lastLayout = layout;
    lastBanner = !!layout.banner;
    return text;
  }

  function draw() {
    var sizeKey = val("size"), banner = sizeKey === "banner", wide = sizeKey === "wide";
    var W = banner ? 1500 : wide ? 1200 : 1080, H = banner ? 500 : wide ? 675 : 1080;
    canvas.width = W; canvas.height = H;
    var themed = theme(), bg = themed.bg, fontKey = val("font"), font = FONTS[fontKey];
    if (bg.grad) { var g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, bg.grad[0]); g.addColorStop(1, bg.grad[1]); ctx.fillStyle = g; }
    else ctx.fillStyle = bg.fill;
    ctx.fillRect(0, 0, W, H);
    var layout = sizeLayout(W, H, banner);
    var text = drawLayout(W, H, layout, bg, font, fontKey);
    var name = nm.value.trim(), handle = hd.value.trim();
    canvas.setAttribute("aria-label", "Preview of your quote card, " + W + " by " + H + " pixels: “" + text.slice(0, 120) + "”" + (name ? " — " + name : "") + (handle ? " " + handle : ""));
    $("st-custom-f").hidden = val("bg") !== "custom";
    zoneLab.hidden = !banner;
    layoutPos.hidden = false;
    if (!banner) zone.hidden = true;
    else zone.hidden = !zoneToggle.checked;
    updatePosReadout(layout);
    showContrast(themed.warn);
  }

  function canvasPoint(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  }
  function hitBlock(pt) {
    if (!lastBlock) return false;
    var pad = 32;
    return pt.x >= lastBlock.left - pad && pt.x <= lastBlock.left + lastBlock.width + pad &&
      pt.y >= lastBlock.top - pad && pt.y <= lastBlock.top + lastBlock.height + pad;
  }
  function applyWanted(left, top) {
    if (!lastBlock || !lastLayout) return;
    xTouched = true; yTouched = true;
    var box = placeBlock(lastLayout, left, top, userWidth(lastLayout), lastBlock.height);
    syncFromBox(box, lastLayout, lastBlock.height);
    draw();
  }
  function endDrag(e) {
    if (!drag) return;
    if (e && e.pointerId != null && drag.id !== e.pointerId) return;
    drag = null;
    canvas.classList.remove("is-dragging");
    if (dragLive) dragLive.textContent = "Text moved.";
  }

  canvas.addEventListener("pointerdown", function (e) {
    if (e.button !== 0) return;
    var pt = canvasPoint(e);
    if (!hitBlock(pt)) return;
    e.preventDefault();
    try { canvas.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("is-dragging");
    canvas.classList.remove("is-grab");
    drag = { id: e.pointerId, ox: pt.x - lastBlock.left, oy: pt.y - lastBlock.top };
  });
  canvas.addEventListener("pointermove", function (e) {
    if (drag && e.pointerId === drag.id) {
      e.preventDefault();
      var pt = canvasPoint(e);
      applyWanted(pt.x - drag.ox, pt.y - drag.oy);
      return;
    }
    if (hitBlock(canvasPoint(e))) canvas.classList.add("is-grab");
    else canvas.classList.remove("is-grab");
  });
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("lostpointercapture", endDrag);
  canvas.addEventListener("keydown", function (e) {
    var step = e.shiftKey ? 40 : 16, dx = 0, dy = 0;
    if (e.key === "ArrowLeft") dx = -step;
    else if (e.key === "ArrowRight") dx = step;
    else if (e.key === "ArrowUp") dy = -step;
    else if (e.key === "ArrowDown") dy = step;
    else return;
    if (!lastBlock) return;
    e.preventDefault();
    applyWanted(lastBlock.left + dx, lastBlock.top + dy);
    if (dragLive) dragLive.textContent = "Text moved.";
  });

  var t = 0;
  function later() { clearTimeout(t); t = setTimeout(draw, 60); }
  [q, nm, hd].forEach(function (el) { el.addEventListener("input", later); });
  custom.addEventListener("input", function () { draw(); });
  fgPick.addEventListener("input", function () { fgTouched = true; draw(); });
  typo.addEventListener("input", function () { typoTouched = true; draw(); });
  weightEl.addEventListener("input", function () { draw(); });
  shiftX.addEventListener("input", function () { xTouched = true; updatePosReadout(lastLayout); draw(); });
  shiftY.addEventListener("input", function () { yTouched = true; updatePosReadout(lastLayout); draw(); });
  blockW.addEventListener("input", function () { wTouched = true; preferredW = +blockW.value; updatePosReadout(lastLayout); draw(); });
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
