/* Meme Maker: classic outlined text, labelled comparisons, grids, tier list, comic strip and yes/no frames on your own images.
   Runs in the browser; nothing is uploaded. No meme template images are bundled. The text font is Anton (SIL OFL, self-hosted). */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var scratch = document.createElement("canvas").getContext("2d");
  var FONT = '"Anton Meme", Impact, Haettenschweiler, "Arial Narrow Bold", "Arial Black", sans-serif';
  var SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  var STORE_MAX = 2000, MAX_CHIPS = 60;
  var COLORS = { white: ["#ffffff", "#000000"], yellow: ["#ffe600", "#000000"], black: ["#111111", "#ffffff"], red: ["#ff3b30", "#000000"] };
  var TIER_COLORS = ["#ff7f7f", "#ffbf7f", "#ffdf7f", "#bfff7f", "#7fffff", "#7fbfff"];
  var HOOKS = ["Me when…", "POV:", "My honest reaction"];
  var PRESETS = {
    2: [["How it started", "How it's going"], ["Expectation", "Reality"], ["My POV", "Your POV"]],
    3: [["My POV", "Your POV", "The result"]]
  };

  function grid(cols, rows, cw, ch, gap, margin) {
    var out = [], g = gap || 0, m = margin || 0;
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) out.push([m + c * (cw + g), m + r * (ch + g), cw, ch]);
    return out;
  }
  var LAYOUTS = {
    single: { name: "Single image", n: 1, labels: false, desc: "One image with outlined text on top and bottom. Add extra text boxes or a caption bar." },
    side: { name: "Two panels side by side", n: 2, labels: true, W: 1600, H: 800, slots: grid(2, 1, 800, 800), desc: "Two images next to each other, with an editable label above each. Good for before and after." },
    stacked: { name: "Two panels stacked", n: 2, labels: true, W: 1000, H: 1500, slots: grid(1, 2, 1000, 750), desc: "Two images on top of each other, with an optional label above each." },
    three: { name: "Three panels in a row", n: 3, labels: true, W: 1800, H: 600, slots: grid(3, 1, 600, 600), desc: "Three images in a row with editable labels." },
    three21: { name: "Three panels (2 + 1)", n: 3, labels: true, W: 1200, H: 1200, slots: [[0, 0, 600, 600], [600, 0, 600, 600], [0, 600, 1200, 600]], desc: "Two images on top and one wide image below, with editable labels." },
    grid22: { name: "Grid 2 × 2", n: 4, labels: true, W: 1200, H: 1200, slots: grid(2, 2, 600, 600), desc: "Four images. Crop each one, and put outlined text on each panel, for example a year." },
    grid23: { name: "Grid 2 × 3 (2 columns, 3 rows)", n: 6, labels: true, W: 1200, H: 1800, slots: grid(2, 3, 600, 600), desc: "Six images in 2 columns and 3 rows, with a crop and outlined text for each." },
    grid32: { name: "Grid 3 × 2 (3 columns, 2 rows)", n: 6, labels: true, W: 1800, H: 1200, slots: grid(3, 2, 600, 600), desc: "Six images in 3 columns and 2 rows, with a crop and outlined text for each." },
    comic22: { name: "Comic frame 2 × 2", n: 4, labels: false, comic: true, W: 1324, H: 1324, slots: grid(2, 2, 620, 620, 28, 28), desc: "An empty four panel comic page. Add your own pictures, then text on each panel. Speech bubbles are in the Funny tool." },
    comic4: { name: "Comic strip (4 rows)", n: 4, labels: false, comic: true, W: 1056, H: 1660, slots: grid(1, 4, 1000, 380, 28, 28), desc: "An empty four row comic strip. Add your own pictures, then text on each panel. Speech bubbles are in the Funny tool." },
    choice: { name: "Yes / no choice (2 rows)", n: 2, labels: false, choice: true, W: 1200, H: 1000, slots: [[403, 3, 794, 494], [403, 503, 794, 494]], tiles: [[3, 3, 394, 494], [3, 503, 394, 494]], desc: "Two rows with a label tile on the left and your own image on the right. Edit the labels (no and yes by default)." },
    tier: { name: "Tier list (S to E)", n: 0, labels: false, tier: true, W: 1400, desc: "An empty tier list with rows S to E. Add your own photos or text chips, then drag them into rows." }
  };
  var ORDER = ["single", "side", "stacked", "three", "three21", "grid22", "grid23", "grid32", "comic22", "comic4", "choice", "tier"];

  var imgs = {}, nextImg = 1, nextId = 1, gen = 0, hist = [], prevJson = "", lastText = 0, lastGeo = null, lastTier = null;
  var st = null, selShown = false;

  function freshState() {
    var cells = []; for (var i = 0; i < 6; i++) cells.push({ img: null, name: "", zoom: 100, px: 50, py: 50, label: "", tile: i === 0 ? "no" : i === 1 ? "yes" : "", text: "" });
    return {
      layout: "side", labelsOn: false, caps: true, cells: cells, selCell: 0, bar: { on: false, text: "", size: 4.6 },
      boxes: [newBox("Top text", "top", .03), newBox("Bottom text", "bottom", .97)], selBox: null,
      tierLabels: ["S", "A", "B", "C", "D", "E"], chips: []
    };
  }
  function newBox(name, anchor, fy) { return { id: nextId++, name: name, text: "", size: 9, align: "center", color: "white", fx: .5, fy: fy, anchor: anchor, caps: true }; }
  function box(id) { for (var i = 0; i < st.boxes.length; i++) if (st.boxes[i].id === id) return st.boxes[i]; return null; }
  function chip(id) { for (var i = 0; i < st.chips.length; i++) if (st.chips[i].id === id) return st.chips[i]; return null; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function L() { return LAYOUTS[st.layout]; }

  /* ---------- undo ---------- */
  function commit() { prevJson = JSON.stringify(st); }
  function pushUndo() { hist.push(prevJson); if (hist.length > 60) hist.shift(); }
  function textUndo() { var now = Date.now(); if (now - lastText > 1200) pushUndo(); lastText = now; }

  /* ---------- text helpers ---------- */
  function wrap(text, fs, font, maxW) {
    scratch.font = font.replace("%", fs);
    var out = [];
    String(text).split("\n").forEach(function (p) {
      var cur = "";
      p.split(/\s+/).forEach(function (w) {
        if (!w) return;
        var t = cur ? cur + " " + w : w;
        if (scratch.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t;
      });
      out.push(cur);
    });
    return out;
  }
  function impactFont(fs) { return fs + "px " + FONT; }
  function boxMetrics(b, W, H) {
    var fs = Math.max(12, W * b.size / 100), txt = b.caps ? b.text.toUpperCase() : b.text;
    if (!b.text.trim()) return null;
    var lines = wrap(txt, fs, "%px " + FONT, W * 0.92), lh = fs * 1.08;
    scratch.font = impactFont(fs);
    var w = 0; lines.forEach(function (l) { w = Math.max(w, scratch.measureText(l).width); });
    var h = lines.length * lh, cx = b.fx * W, y = b.fy * H, top = b.anchor === "top" ? y : b.anchor === "bottom" ? y - h : y - h / 2;
    return { fs: fs, lines: lines, lh: lh, w: w, h: h, cx: cx, top: top, pad: fs * 0.1 };
  }
  function drawImpact(c, lines, fs, lh, cx, top, w, align, color) {
    var col = COLORS[color] || COLORS.white;
    c.save(); c.font = impactFont(fs); c.textBaseline = "middle"; c.lineJoin = "round"; c.miterLimit = 2;
    c.lineWidth = Math.max(2, fs * 0.17); c.strokeStyle = col[1]; c.fillStyle = col[0];
    c.textAlign = align === "left" ? "left" : align === "right" ? "right" : "center";
    var x = align === "left" ? cx - w / 2 : align === "right" ? cx + w / 2 : cx;
    lines.forEach(function (l, i) { var y = top + (i + .5) * lh; c.strokeText(l, x, y); c.fillText(l, x, y); });
    c.restore();
  }

  /* ---------- geometry ---------- */
  function geo() {
    var l = L(), W, H, slots = l.slots || [], i;
    if (l.tier) {
      W = l.W; var cols = Math.floor((W - 160 - 10) / 150), y = 0, rows = [];
      for (i = 0; i < 6; i++) {
        var ids = st.chips.filter(function (c) { return c.row === i; }), lines = Math.max(1, Math.ceil(ids.length / cols)), rh = Math.max(150, lines * 150 + 10);
        rows.push({ y: y, h: rh, chips: ids.map(function (c, k) { return { id: c.id, x: 170 + (k % cols) * 150, y: y + 5 + Math.floor(k / cols) * 150, s: 140 }; }) });
        y += rh;
      }
      H = y; slots = [];
      lastTier = { rows: rows, W: W, H: H };
    } else if (st.layout === "single") {
      var im = imgs[st.cells[0].img];
      if (im) { var k = Math.min(1, STORE_MAX / Math.max(im.width, im.height)); W = Math.round(im.width * k); H = Math.round(im.height * k); } else { W = 1200; H = 800; }
      slots = [[0, 0, W, H]];
    } else { W = l.W; H = l.H; }
    var cells = slots.map(function (s, i) {
      var lab = st.labelsOn && l.labels ? Math.max(40, Math.round(s[2] * 0.11)) : 0;
      return { i: i, x: s[0], y: s[1], w: s[2], h: s[3], lab: lab, ix: s[0], iy: s[1] + lab, iw: s[2], ih: s[3] - lab };
    });
    var barH = 0, bar = null;
    if (st.bar.on) {
      var fs = W * st.bar.size / 100, lines2 = wrap(st.bar.text || " ", fs, "700 %px " + SANS, W * 0.92), lh = fs * 1.2, pad = fs * 0.6;
      barH = Math.round(lines2.length * lh + pad * 2); bar = { fs: fs, lines: lines2, lh: lh, pad: pad };
    }
    lastGeo = { W: W, H: H, barH: barH, bar: bar, cells: cells, tiles: l.tiles || [] };
    return lastGeo;
  }

  /* ---------- drawing ---------- */
  function drawCover(c, im, cd, x, y, w, h) {
    var sc = Math.max(w / im.width, h / im.height) * cd.zoom / 100, dw = im.width * sc, dh = im.height * sc;
    c.drawImage(im, x + (w - dw) * cd.px / 100, y + (h - dh) * cd.py / 100, dw, dh);
  }
  function cellRange(cell, cd) {
    var im = imgs[cd.img]; if (!im) return null;
    var sc = Math.max(cell.iw / im.width, cell.ih / im.height) * cd.zoom / 100;
    return { x: cell.iw - im.width * sc, y: cell.ih - im.height * sc };
  }

  function render(c, g, ex) {
    var l = L(), W = g.W, H = g.H, i;
    c.fillStyle = l.tier ? "#111111" : "#ffffff"; c.fillRect(0, 0, W, g.barH + H);
    if (g.bar) {
      c.fillStyle = "#fff"; c.fillRect(0, 0, W, g.barH);
      c.fillStyle = "#000"; c.font = "700 " + g.bar.fs + "px " + SANS; c.textBaseline = "middle"; c.textAlign = "left";
      g.bar.lines.forEach(function (t, k) { c.fillText(t, W * 0.04, g.bar.pad + (k + .5) * g.bar.lh); });
    }
    c.save(); c.translate(0, g.barH);
    if (l.tier) renderTier(c, g, ex);
    g.tiles.forEach(function (t, k) {
      c.fillStyle = k === 0 ? "#d62828" : "#2a9d4a"; c.fillRect(t[0], t[1], t[2], t[3]);
      var txt = (st.cells[k].tile || "").trim(); if (!txt) return;
      var fs = 150, tl; do { tl = wrap(st.caps ? txt.toUpperCase() : txt, fs, "%px " + FONT, t[2] * 0.88); fs -= 6; } while (fs > 30 && tl.length * fs * 1.08 > t[3] * 0.8);
      fs += 6; var lh = fs * 1.08;
      c.save(); c.font = impactFont(fs); c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle";
      tl.forEach(function (s, q) { c.fillText(s, t[0] + t[2] / 2, t[1] + t[3] / 2 + (q - (tl.length - 1) / 2) * lh); }); c.restore();
    });
    g.cells.forEach(function (cell) {
      var cd = st.cells[cell.i], im = imgs[cd.img];
      c.save(); c.beginPath(); c.rect(cell.ix, cell.iy, cell.iw, cell.ih); c.clip();
      if (im) drawCover(c, im, cd, cell.ix, cell.iy, cell.iw, cell.ih);
      else {
        c.fillStyle = l.comic ? "#ffffff" : "#e3e3e8"; c.fillRect(cell.ix, cell.iy, cell.iw, cell.ih);
        if (!ex) { c.fillStyle = "#9a9aa3"; c.font = "600 " + Math.round(Math.min(cell.iw, cell.ih) * 0.07) + "px " + SANS; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("Panel " + (cell.i + 1) + ": add an image", cell.ix + cell.iw / 2, cell.iy + cell.ih / 2); }
      }
      c.restore();
      if (l.comic) { c.strokeStyle = "#000"; c.lineWidth = 8; c.strokeRect(cell.ix, cell.iy, cell.iw, cell.ih); }
      if (cell.lab) {
        c.fillStyle = "#fff"; c.fillRect(cell.x, cell.y, cell.w, cell.lab);
        var t = (cd.label || "").trim();
        if (t) {
          var fs = cell.lab * 0.56; c.font = "700 " + fs + "px " + SANS;
          var w = c.measureText(t).width, mw = cell.w * 0.94; if (w > mw) { fs = fs * mw / w; c.font = "700 " + fs + "px " + SANS; }
          c.fillStyle = "#000"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(t, cell.x + cell.w / 2, cell.y + cell.lab / 2 + fs * 0.04);
        }
      }
      if (cd.text.trim()) {
        var fs2 = Math.max(14, cell.iw * 0.1), lines = wrap(st.caps ? cd.text.toUpperCase() : cd.text, fs2, "%px " + FONT, cell.iw * 0.92), lh2 = fs2 * 1.08;
        scratch.font = impactFont(fs2); var bw = 0; lines.forEach(function (s) { bw = Math.max(bw, scratch.measureText(s).width); });
        drawImpact(c, lines, fs2, lh2, cell.ix + cell.iw / 2, cell.iy + cell.ih - lines.length * lh2 - fs2 * 0.25, bw, "center", "white");
      }
    });
    st.boxes.forEach(function (b) { var m = boxMetrics(b, W, H); if (m) drawImpact(c, m.lines, m.fs, m.lh, m.cx, m.top, m.w, b.align, b.color); });
    if (!ex) {
      var u = canvas.width / Math.max(1, canvas.getBoundingClientRect().width);
      c.save(); c.strokeStyle = "#ff2a3a"; c.lineWidth = 2.5 * u; c.setLineDash([8 * u, 6 * u]);
      var sc = g.cells[st.selCell]; if (sc && selShown && g.cells.length > 1) c.strokeRect(sc.ix + 2 * u, sc.iy + 2 * u, sc.iw - 4 * u, sc.ih - 4 * u);
      var sb = box(st.selBox), m2 = sb && boxMetrics(sb, W, H);
      if (m2) c.strokeRect(m2.cx - m2.w / 2 - m2.pad - 4 * u, m2.top - m2.pad - 2 * u, m2.w + 2 * m2.pad + 8 * u, m2.h + 2 * m2.pad + 4 * u);
      c.restore();
    }
    c.restore();
    if (drag && drag.kind === "chip" && !ex) {
      var ch = chip(drag.id); c.save(); c.globalAlpha = .9; drawChip(c, ch, drag.x - 70, drag.y - 70 + g.barH, 140); c.restore();
    }
  }

  function drawChip(c, ch, x, y, s) {
    c.save(); c.beginPath(); c.rect(x, y, s, s); c.clip();
    if (ch.kind === "img" && imgs[ch.img]) { var im = imgs[ch.img], k = Math.max(s / im.width, s / im.height); c.drawImage(im, x + (s - im.width * k) / 2, y + (s - im.height * k) / 2, im.width * k, im.height * k); }
    else {
      c.fillStyle = "#3a3a40"; c.fillRect(x, y, s, s);
      var fs = 30, lines = wrap(ch.text, fs, "700 %px " + SANS, s * 0.86);
      c.fillStyle = "#fff"; c.font = "700 " + fs + "px " + SANS; c.textAlign = "center"; c.textBaseline = "middle";
      lines.slice(0, 4).forEach(function (t, i) { c.fillText(t, x + s / 2, y + s / 2 + (i - (Math.min(lines.length, 4) - 1) / 2) * fs * 1.2); });
    }
    c.restore();
  }
  function renderTier(c, g, ex) {
    var t = lastTier, i;
    t.rows.forEach(function (r, i) {
      c.fillStyle = TIER_COLORS[i]; c.fillRect(0, r.y, 160, r.h);
      c.fillStyle = "#1c1c20"; c.fillRect(160, r.y, g.W - 160, r.h);
      c.fillStyle = "#000"; c.fillRect(0, r.y + r.h - 3, g.W, 3);
      var lab = (st.tierLabels[i] || "").trim();
      if (lab) {
        var fs = 80, lines; do { lines = wrap(lab, fs, "700 %px " + SANS, 140); fs -= 6; } while (fs > 20 && (lines.length * fs * 1.1 > r.h - 20 || lines.length > 4));
        fs += 6; c.fillStyle = "#000"; c.font = "700 " + fs + "px " + SANS; c.textAlign = "center"; c.textBaseline = "middle";
        lines.forEach(function (s, q) { c.fillText(s, 80, r.y + r.h / 2 + (q - (lines.length - 1) / 2) * fs * 1.1); });
      }
      r.chips.forEach(function (p) { if (drag && drag.kind === "chip" && drag.id === p.id) return; drawChip(c, chip(p.id), p.x, p.y, p.s); });
    });
  }

  var raf = 0;
  function draw() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; drawNow(); }); }
  function drawNow() {
    var g = geo(), h = g.H + g.barH;
    if (canvas.width !== g.W || canvas.height !== h) { canvas.width = g.W; canvas.height = h; }
    render(ctx, g, false);
    var okExport = true; if (st.layout === "single" && !imgs[st.cells[0].img]) okExport = false;
    $("st-download").disabled = !okExport; $("st-share").disabled = !okExport; $("st-undo").disabled = !hist.length;
  }

  /* ---------- UI: layout, panels ---------- */
  var panelsKey = "";
  function syncUI(force) {
    var l = L(), i;
    $("st-layout").value = st.layout; $("st-layout-d").textContent = l.desc;
    $("st-panels-card").hidden = !!l.tier; $("st-tier-card").hidden = !l.tier;
    $("st-labels-row").hidden = !l.labels; $("st-labels-on").checked = st.labelsOn;
    var pr = $("st-presets"); pr.hidden = !(l.labels && PRESETS[l.n]);
    $("st-caps").checked = st.caps;
    var key = st.layout + "|" + st.labelsOn;
    if (force || key !== panelsKey) { panelsKey = key; renderPanels(); }
    renderPresets();
    var cd = st.cells[st.selCell] || st.cells[0];
    $("st-zoom").value = cd.zoom; $("st-zoom-o").textContent = cd.zoom + "%"; $("st-px").value = cd.px; $("st-px-o").textContent = cd.px + "%"; $("st-py").value = cd.py; $("st-py-o").textContent = cd.py + "%";
    $("st-sel-panel").textContent = l.n > 1 ? "Crop for panel " + (st.selCell + 1) : "Crop";
    $("st-crop-f").hidden = !!l.tier;
    $("st-bar-on").checked = st.bar.on; $("st-bar-text").value = st.bar.text; $("st-bar-size").value = st.bar.size; $("st-bar-size-o").textContent = st.bar.size + "%";
    renderBoxes(); renderBoxEditor(); if (l.tier) { renderTierUI(); }
    draw();
  }

  function renderPanels() {
    var l = L(), ul = $("st-panels"), html = "";
    for (var i = 0; i < l.n; i++) {
      var cd = st.cells[i], nm = l.choice ? "Row " + (i + 1) : "Panel " + (i + 1);
      html += '<li class="mm-panel"><button type="button" class="st-pick" data-i="' + i + '" aria-pressed="' + (i === st.selCell) + '">' + nm + (cd.img ? ": " + esc(cd.name || "image") : ": empty") + '</button>' +
        '<div class="mm-row"><label class="st-btn st-ghost mm-small" for="st-pf-' + i + '">' + (cd.img ? "Change image" : "Open image") + '<span class="mm-sr"> for ' + nm.toLowerCase() + '</span></label><input type="file" id="st-pf-' + i + '" class="st-file" data-i="' + i + '" accept="image/*,.heic,.heif,.avif">' +
        '<button type="button" class="st-btn st-ghost mm-small" data-clear="' + i + '"' + (cd.img ? "" : " disabled") + ' aria-label="Remove image from ' + nm.toLowerCase() + '">Remove image</button></div>';
      if (l.choice) html += '<div class="st-field"><label for="st-pl-' + i + '">Label tile (' + nm.toLowerCase() + ')</label><input type="text" id="st-pl-' + i + '" data-lab="' + i + '" maxlength="30" autocomplete="off" value="' + esc(cd.label) + '"></div>';
      else if (st.labelsOn && l.labels) html += '<div class="st-field"><label for="st-pl-' + i + '">Label above ' + nm.toLowerCase() + '</label><input type="text" id="st-pl-' + i + '" data-lab="' + i + '" maxlength="60" autocomplete="off" value="' + esc(cd.label) + '"></div>';
      html += '<div class="st-field"><label for="st-pt-' + i + '">Text on ' + nm.toLowerCase() + ' (outlined)</label><input type="text" id="st-pt-' + i + '" data-txt="' + i + '" maxlength="60" autocomplete="off" value="' + esc(cd.text) + '"></div></li>';
    }
    ul.innerHTML = html;
  }
  function renderPresets() {
    var l = L(), p = PRESETS[l.n], el = $("st-presets-list");
    if (!(l.labels && p)) { el.innerHTML = ""; return; }
    var html = p.map(function (a, i) { return '<button type="button" class="st-btn st-ghost mm-small" data-preset="' + i + '">' + esc(a.join(" / ")) + "</button>"; }).join("");
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  $("st-layout").addEventListener("change", function () {
    pushUndo(); st.layout = $("st-layout").value; var l = L();
    if (st.selCell >= Math.max(1, l.n)) st.selCell = 0;
    commit(); syncUI(true); S.say("Layout: " + l.name + ".");
  });
  $("st-labels-on").addEventListener("change", function () { pushUndo(); st.labelsOn = $("st-labels-on").checked; commit(); syncUI(true); });
  $("st-caps").addEventListener("change", function () { pushUndo(); st.caps = $("st-caps").checked; commit(); draw(); });
  $("st-presets-list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-preset]"); if (!b) return;
    var a = PRESETS[L().n][+b.getAttribute("data-preset")]; pushUndo();
    st.labelsOn = true; a.forEach(function (t, i) { st.cells[i].label = t; }); commit(); syncUI(true); S.say("Labels set: " + a.join(", ") + ".");
  });
  $("st-panels").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.hasAttribute("data-clear")) {
      var i = +b.getAttribute("data-clear"); pushUndo(); st.cells[i].img = null; st.cells[i].name = ""; st.cells[i].zoom = 100; st.cells[i].px = st.cells[i].py = 50; commit(); syncUI(true);
      var nb = $("st-panels").querySelector('.st-pick[data-i="' + i + '"]'); if (nb) nb.focus(); S.say("Image removed from panel " + (i + 1) + ".");
    } else if (b.hasAttribute("data-i")) { selectCell(+b.getAttribute("data-i"), true); }
  });
  $("st-panels").addEventListener("input", function (e) {
    var t = e.target; textUndo();
    if (t.hasAttribute("data-lab")) st.cells[+t.getAttribute("data-lab")].label = t.value;
    else if (t.hasAttribute("data-tile")) st.cells[+t.getAttribute("data-tile")].tile = t.value;
    else if (t.hasAttribute("data-txt")) st.cells[+t.getAttribute("data-txt")].text = t.value;
    commit(); draw();
  });
  $("st-panels").addEventListener("change", function (e) {
    var t = e.target; if (t.type === "file" && t.files.length) { var i = +t.getAttribute("data-i"); addImages(Array.prototype.slice.call(t.files), i); t.value = ""; }
  });
  function selectCell(i, say) {
    st.selCell = i; selShown = true; var cd = st.cells[i];
    $("st-zoom").value = cd.zoom; $("st-zoom-o").textContent = cd.zoom + "%"; $("st-px").value = cd.px; $("st-px-o").textContent = cd.px + "%"; $("st-py").value = cd.py; $("st-py-o").textContent = cd.py + "%";
    $("st-sel-panel").textContent = L().n > 1 ? "Crop for panel " + (i + 1) : "Crop";
    document.querySelectorAll("#st-panels .st-pick").forEach(function (b) { b.setAttribute("aria-pressed", String(+b.getAttribute("data-i") === i)); });
    draw(); if (say) S.say("Panel " + (i + 1) + " selected. Use the crop sliders, or drag the picture.");
  }
  [["st-zoom", "zoom"], ["st-px", "px"], ["st-py", "py"]].forEach(function (p) {
    var el = $(p[0]);
    el.addEventListener("pointerdown", function () { pushUndo(); });
    el.addEventListener("keydown", function (e) { if (!e.repeat && /Arrow|Page|Home|End/.test(e.key)) pushUndo(); });
    el.addEventListener("input", function () { st.cells[st.selCell][p[1]] = +el.value; $(p[0] + "-o").textContent = el.value + "%"; commit(); draw(); });
  });

  /* ---------- caption bar and hooks ---------- */
  $("st-bar-on").addEventListener("change", function () { pushUndo(); st.bar.on = $("st-bar-on").checked; commit(); draw(); });
  $("st-bar-text").addEventListener("input", function () { textUndo(); st.bar.text = $("st-bar-text").value; commit(); draw(); });
  $("st-bar-size").addEventListener("pointerdown", function () { pushUndo(); });
  $("st-bar-size").addEventListener("input", function () { st.bar.size = +$("st-bar-size").value; $("st-bar-size-o").textContent = st.bar.size + "%"; commit(); draw(); });
  document.querySelectorAll("[data-hook]").forEach(function (b) {
    b.addEventListener("click", function () {
      var h = HOOKS[+b.getAttribute("data-hook")], target = document.querySelector('input[name="hook"]:checked').value; pushUndo();
      function put(cur) {
        var c = cur.trim(); if (HOOKS.some(function (x) { return c.indexOf(x) === 0; })) c = c.replace(/^(Me when…|POV:|My honest reaction)\s*/, "");
        return h + (c ? " " + c : " ");
      }
      if (target === "bar") { st.bar.on = true; st.bar.text = put(st.bar.text); commit(); syncUI(true); var f = $("st-bar-text"); f.focus(); f.setSelectionRange(f.value.length, f.value.length); S.say("Hook added to the caption bar: " + h + " Keep typing."); }
      else { var tb = st.boxes.filter(function (x) { return x.anchor === "top"; })[0] || st.boxes[0]; if (!tb) { tb = newBox("Top text", "top", .03); st.boxes.unshift(tb); } tb.text = put(tb.text); st.selBox = tb.id; commit(); syncUI(true); var t = $("st-btext"); t.focus(); t.setSelectionRange(t.value.length, t.value.length); S.say("Hook added to the top text: " + h + " Keep typing."); }
    });
  });

  /* ---------- text boxes ---------- */
  function renderBoxes() {
    var ul = $("st-boxes"), html = st.boxes.map(function (b) {
      return '<li class="st-item"><button type="button" class="st-pick" data-id="' + b.id + '" aria-pressed="' + (b.id === st.selBox) + '">' + esc(b.name) + (b.text.trim() ? ": " + esc(b.text.length > 22 ? b.text.slice(0, 22) + "…" : b.text) : " (empty)") + '</button>' +
        '<button type="button" class="st-btn st-ghost" data-del="' + b.id + '" aria-label="Delete ' + esc(b.name) + '">Delete</button></li>';
    }).join("");
    if (ul.innerHTML !== html) ul.innerHTML = html;
    $("st-boxes-empty").hidden = st.boxes.length > 0;
  }
  function renderBoxEditor() {
    var b = box(st.selBox), has = !!b;
    $("st-be").hidden = !has; $("st-be-none").hidden = has;
    $("st-bdel").disabled = !has;
    if (!b) return;
    if (document.activeElement !== $("st-btext")) $("st-btext").value = b.text;
    $("st-bsize").value = b.size; $("st-bsize-o").textContent = b.size + "%";
    document.getElementById("st-balign-" + b.align).checked = true; document.getElementById("st-bcolor-" + b.color).checked = true; $("st-bcaps").checked = b.caps;
  }
  function selectBox(id, say) { st.selBox = id; renderBoxes(); renderBoxEditor(); draw(); var b = box(id); if (say && b) S.say(b.name + " selected. Edit it below, drag it on the image, or use the arrow keys on the image."); }
  function focusBox(id) { requestAnimationFrame(function () { var el = id != null && $("st-boxes").querySelector('.st-pick[data-id="' + id + '"]'); (el || $("st-boxes-empty")).focus(); }); }
  function removeBox(id, viaList) {
    var i = st.boxes.indexOf(box(id)); if (i < 0) return;
    pushUndo(); var gone = st.boxes[i].name; st.boxes.splice(i, 1); st.selBox = st.boxes.length ? st.boxes[Math.min(i, st.boxes.length - 1)].id : null;
    commit(); renderBoxes(); renderBoxEditor(); draw(); S.say(gone + " deleted."); if (viaList || document.activeElement !== canvas) focusBox(st.selBox);
  }
  $("st-boxes").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.hasAttribute("data-del")) removeBox(+b.getAttribute("data-del"), true); else selectBox(+b.getAttribute("data-id"), true);
  });
  $("st-boxes").addEventListener("keydown", function (e) { var b = e.target.closest(".st-pick"); if (b && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); removeBox(+b.getAttribute("data-id"), true); } });
  $("st-badd").addEventListener("click", function () {
    pushUndo(); var n = 0; st.boxes.forEach(function (b) { if (/^Text \d+$/.test(b.name)) n = Math.max(n, +b.name.slice(5)); });
    var b = newBox("Text " + (n + 3), "middle", .5); b.text = "Your text"; st.boxes.push(b); st.selBox = b.id; commit(); renderBoxes(); renderBoxEditor(); draw();
    S.say(b.name + " added in the middle. Type its text, then drag it into place."); $("st-btext").focus(); $("st-btext").select();
  });
  $("st-bdel").addEventListener("click", function () { if (st.selBox != null) removeBox(st.selBox, true); });
  $("st-btext").addEventListener("input", function () {
    var b = box(st.selBox); if (!b) return; textUndo(); b.text = $("st-btext").value; commit(); draw();
    var el = $("st-boxes").querySelector('.st-pick[data-id="' + b.id + '"]'); if (el) el.textContent = b.name + (b.text.trim() ? ": " + (b.text.length > 22 ? b.text.slice(0, 22) + "…" : b.text) : " (empty)");
  });
  $("st-bsize").addEventListener("pointerdown", function () { if (box(st.selBox)) pushUndo(); });
  $("st-bsize").addEventListener("keydown", function (e) { if (!e.repeat && /Arrow|Page|Home|End/.test(e.key) && box(st.selBox)) pushUndo(); });
  $("st-bsize").addEventListener("input", function () { var b = box(st.selBox); if (!b) return; b.size = +$("st-bsize").value; $("st-bsize-o").textContent = b.size + "%"; commit(); draw(); });
  document.querySelectorAll('input[name="balign"]').forEach(function (r) { r.addEventListener("change", function () { var b = box(st.selBox); if (b) { pushUndo(); b.align = r.value; commit(); draw(); } }); });
  document.querySelectorAll('input[name="bcolor"]').forEach(function (r) { r.addEventListener("change", function () { var b = box(st.selBox); if (b) { pushUndo(); b.color = r.value; commit(); draw(); } }); });
  $("st-bcaps").addEventListener("change", function () { var b = box(st.selBox); if (b) { pushUndo(); b.caps = $("st-bcaps").checked; commit(); draw(); } });

  /* ---------- images ---------- */
  function toStored(im, w, h) {
    var k = Math.min(1, STORE_MAX / Math.max(w, h)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    if (im.close) im.close(); return c;
  }
  function addImages(files, target) {
    files = files.filter(function (f) { return /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|heic|heif|avif|bmp)$/i.test(f.name || ""); });
    if (!files.length) { S.say("That file is not an image. Try PNG, JPG or WebP."); return; }
    var l = L(), my = ++gen;
    if (l.tier) files = files.slice(0, Math.max(0, MAX_CHIPS - st.chips.length));
    else files = files.slice(0, target != null ? 1 : Math.max(1, l.n));
    Promise.all(files.map(function (f) { return S.decode(f).then(function (d) { return { c: toStored(d.image, d.width, d.height), name: f.name || "image" }; }).catch(function () { return null; }); })).then(function (res) {
      if (my !== gen) return;
      var ok = res.filter(Boolean); if (!ok.length) { S.say("Could not open that image."); return; }
      pushUndo();
      ok.forEach(function (r) { imgs["i" + nextImg] = r.c; r.id = "i" + nextImg++; });
      if (l.tier) {
        ok.forEach(function (r) { st.chips.push({ id: nextId++, kind: "img", img: r.id, name: r.name, text: "", row: -1 }); });
        commit(); renderTierUI(); draw(); S.say(ok.length + " photo" + (ok.length > 1 ? "s" : "") + " added to the tray. Drag them into a row, or pick a row for each."); return;
      }
      var slots = []; if (target != null) slots = [target];
      else if (ok.length === 1) { var e = -1; for (var i = 0; i < l.n; i++) if (!st.cells[i].img) { e = i; break; } slots = [e >= 0 ? e : Math.min(st.selCell, l.n - 1)]; }
      else for (var j = 0; j < ok.length && j < l.n; j++) slots.push(j);
      ok.forEach(function (r, k) { var cd = st.cells[slots[k]]; cd.img = r.id; cd.name = r.name; cd.zoom = 100; cd.px = cd.py = 50; });
      st.selCell = slots[0]; commit(); syncUI(true); S.say(ok.length + " image" + (ok.length > 1 ? "s" : "") + " placed in " + slots.map(function (i) { return "panel " + (i + 1); }).join(", ") + ".");
    });
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], multiple: true, max: 6, onFiles: function (f) { addImages(f, null); } });

  /* ---------- tier list UI ---------- */
  function rowName(i) { return i < 0 ? "Tray" : "Row " + (st.tierLabels[i] || (i + 1)); }
  function chipLabel(ch) { return ch.kind === "img" ? ch.name : "“" + (ch.text.length > 20 ? ch.text.slice(0, 20) + "…" : ch.text) + "”"; }
  function renderTierUI() {
    var lab = $("st-tl"), html = "";
    if (!lab.children.length) {
      for (var i = 0; i < 6; i++) html += '<div class="st-field"><label for="st-tl-' + i + '">Row ' + (i + 1) + ' label</label><input type="text" id="st-tl-' + i + '" data-tl="' + i + '" maxlength="14" autocomplete="off"></div>';
      lab.innerHTML = html;
    }
    for (var k = 0; k < 6; k++) { var inp = $("st-tl-" + k); if (document.activeElement !== inp) inp.value = st.tierLabels[k]; }
    var ul = $("st-chips"), h2 = st.chips.slice().sort(function (a, b) { return a.id - b.id; }).map(function (ch, idx) {
      var opts = '<option value="-1"' + (ch.row === -1 ? " selected" : "") + ">Tray (not placed)</option>" + st.tierLabels.map(function (t, i) { return '<option value="' + i + '"' + (ch.row === i ? " selected" : "") + ">Row " + esc(t || i + 1) + "</option>"; }).join("");
      return '<li class="mm-chip" data-id="' + ch.id + '"><span class="mm-grip" aria-hidden="true" title="Drag to a row">⋮⋮</span><canvas class="mm-thumb" width="48" height="48" aria-hidden="true"></canvas><span class="mm-chipname">' + esc(chipLabel(ch)) + '</span>' +
        '<label class="mm-sel"><span class="mm-sr">Row for ' + esc(chipLabel(ch)) + '</span><select data-row="' + ch.id + '">' + opts + '</select></label><button type="button" class="st-btn st-ghost mm-small" data-rm="' + ch.id + '" aria-label="Remove ' + esc(chipLabel(ch)) + '">Remove</button></li>';
    }).join("");
    if (ul.dataset.sig !== h2) { ul.innerHTML = h2; ul.dataset.sig = h2; ul.querySelectorAll(".mm-chip").forEach(function (li) { var th = li.querySelector("canvas"), x = th.getContext("2d"); x.save(); x.scale(48 / 140, 48 / 140); drawChip(x, chip(+li.dataset.id), 0, 0, 140); x.restore(); }); }
    $("st-chips-empty").hidden = st.chips.length > 0;
  }
  $("st-tl").addEventListener("input", function (e) { var i = e.target.getAttribute("data-tl"); if (i == null) return; textUndo(); st.tierLabels[+i] = e.target.value; commit(); draw(); $("st-chips").dataset.sig = ""; });
  $("st-tl").addEventListener("change", function () { renderTierUI(); });
  $("st-tier-file").addEventListener("change", function () { var f = $("st-tier-file"); if (f.files.length) addImages(Array.prototype.slice.call(f.files), null); f.value = ""; });
  function addTextChip() {
    var inp = $("st-chip-text"), t = inp.value.trim(); if (!t) { S.say("Type some text for the chip first."); inp.focus(); return; }
    if (st.chips.length >= MAX_CHIPS) { S.say("The tray is full."); return; }
    pushUndo(); st.chips.push({ id: nextId++, kind: "text", img: null, name: t, text: t, row: -1 }); inp.value = ""; commit(); renderTierUI(); draw(); S.say("Text chip added to the tray."); inp.focus();
  }
  $("st-chip-add").addEventListener("click", addTextChip);
  $("st-chip-text").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); addTextChip(); } });
  $("st-chips").addEventListener("change", function (e) {
    var s = e.target.closest("select"); if (!s) return; var ch = chip(+s.getAttribute("data-row")); if (!ch) return;
    pushUndo(); moveChip(ch, +s.value, null); commit(); draw(); $("st-chips").dataset.sig = ""; renderTierUI();
    var again = $("st-chips").querySelector('select[data-row="' + ch.id + '"]'); if (again) again.focus(); S.say(chipLabel(ch) + " moved to " + rowName(ch.row).toLowerCase() + ".");
  });
  $("st-chips").addEventListener("click", function (e) {
    var b = e.target.closest("[data-rm]"); if (!b) return; var id = +b.getAttribute("data-rm"), i = st.chips.indexOf(chip(id)); pushUndo(); var gone = chipLabel(st.chips[i]);
    st.chips.splice(i, 1); commit(); renderTierUI(); draw(); var nx = st.chips[i] || st.chips[i - 1]; var t = nx && $("st-chips").querySelector('[data-rm="' + nx.id + '"]'); (t || $("st-chip-text")).focus(); S.say(gone + " removed.");
  });
  /* put a chip in a row (-1 = tray) before the chip with id beforeId, or at the end */
  function moveChip(ch, row, beforeId) {
    var i = st.chips.indexOf(ch); st.chips.splice(i, 1); ch.row = row;
    var at = -1;
    if (beforeId != null) at = st.chips.indexOf(chip(beforeId));
    if (at < 0) { for (var k = st.chips.length - 1; k >= 0; k--) if (st.chips[k].row === row) { at = k + 1; break; } }
    if (at < 0) at = st.chips.length;
    st.chips.splice(at, 0, ch);
  }
  function dropChip(id, p) { /* p in canvas px (including the bar) */
    var ch = chip(id), t = lastTier, g = lastGeo, y = p.y - g.barH, row = -1, before = null;
    if (p.x >= 0 && p.x <= g.W && y >= 0 && y <= t.H) {
      t.rows.forEach(function (r, i) { if (y >= r.y && y < r.y + r.h) row = i; });
      if (row >= 0) {
        var list = t.rows[row].chips.filter(function (c) { return c.id !== id; });
        for (var k = 0; k < list.length; k++) { var c = list[k]; if (y < c.y || (y < c.y + c.s + 5 && p.x < c.x + c.s / 2)) { before = c.id; break; } }
      }
    }
    moveChip(ch, row, before); return row;
  }

  /* ---------- pointer on the canvas ---------- */
  var drag = null;
  function hitBox(p) {
    var g = lastGeo; if (!g) return null;
    for (var i = st.boxes.length - 1; i >= 0; i--) {
      var b = st.boxes[i], m = boxMetrics(b, g.W, g.H); if (!m) continue;
      var py = p.y - g.barH, pad = m.pad + 10;
      if (p.x >= m.cx - m.w / 2 - pad && p.x <= m.cx + m.w / 2 + pad && py >= m.top - pad && py <= m.top + m.h + pad) return b;
    }
    return null;
  }
  canvas.addEventListener("pointerdown", function (e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    var p = S.canvasPoint(canvas, e), g = lastGeo; if (!g) return;
    canvas.setPointerCapture(e.pointerId); e.preventDefault();
    if (L().tier) {
      var py = p.y - g.barH, hitc = null;
      lastTier.rows.forEach(function (r) { r.chips.forEach(function (c) { if (p.x >= c.x && p.x <= c.x + c.s && py >= c.y && py <= c.y + c.s) hitc = c; }); });
      if (hitc) { pushUndo(); drag = { kind: "chip", id: hitc.id, pid: e.pointerId, x: p.x, y: py, moved: false }; draw(); }
    }
    if (!drag) {
      var b = hitBox(p);
      if (b) { pushUndo(); drag = { kind: "box", id: b.id, pid: e.pointerId, x: p.x, y: p.y, moved: false }; selectBox(b.id); }
      else {
        var cell = null, py2 = p.y - g.barH; g.cells.forEach(function (c) { if (p.x >= c.ix && p.x <= c.ix + c.iw && py2 >= c.iy && py2 <= c.iy + c.ih) cell = c; });
        if (cell) {
          if (cell.i !== st.selCell) selectCell(cell.i);
          if (imgs[st.cells[cell.i].img]) { pushUndo(); drag = { kind: "pan", i: cell.i, pid: e.pointerId, x: p.x, y: p.y, moved: false }; }
        } else if (st.selBox != null) { st.selBox = null; renderBoxes(); renderBoxEditor(); draw(); }
      }
    }
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!drag || e.pointerId !== drag.pid) return;
    var p = S.canvasPoint(canvas, e), g = lastGeo;
    if (drag.kind === "chip") { drag.x = p.x; drag.y = p.y - g.barH; drag.moved = true; draw(); return; }
    var dx = p.x - drag.x, dy = p.y - drag.y; drag.x = p.x; drag.y = p.y; drag.moved = true;
    if (drag.kind === "box") { var b = box(drag.id); b.fx = S.clamp(b.fx + dx / g.W, 0, 1); b.fy = S.clamp(b.fy + dy / g.H, 0, 1); }
    else { var cd = st.cells[drag.i], cell = g.cells[drag.i], r = cellRange(cell, cd); if (r) { if (r.x < -1) cd.px = S.clamp(cd.px + dx / r.x * 100, 0, 100); if (r.y < -1) cd.py = S.clamp(cd.py + dy / r.y * 100, 0, 100); } }
    draw();
  });
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    var d = drag; drag = null;
    if (d.kind === "chip") {
      var p = S.canvasPoint(canvas, e), row = d.moved ? dropChip(d.id, p) : chip(d.id).row;
      if (!d.moved) hist.pop(); else S.say(chipLabel(chip(d.id)) + " moved to " + rowName(row).toLowerCase() + ".");
      commit(); renderTierUI(); drawNow(); return;
    }
    if (!d.moved) hist.pop(); else { commit(); if (d.kind === "pan") { $("st-px").value = st.cells[d.i].px; $("st-px-o").textContent = Math.round(st.cells[d.i].px) + "%"; $("st-py").value = st.cells[d.i].py; $("st-py-o").textContent = Math.round(st.cells[d.i].py) + "%"; } }
    S.say(d.moved ? (d.kind === "box" ? box(d.id).name + " moved." : "Crop of panel " + (d.i + 1) + " moved.") : "");
    draw();
  }
  canvas.addEventListener("pointerup", endDrag); canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); return; }
    var b = box(st.selBox), g = lastGeo, st1 = (e.shiftKey ? 5 : 1);
    var mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (mv && b) { e.preventDefault(); if (!e.repeat) pushUndo(); b.fx = S.clamp(b.fx + mv[0] * st1 / 100, 0, 1); b.fy = S.clamp(b.fy + mv[1] * st1 / 100, 0, 1); commit(); draw(); S.say(b.name + " moved."); }
    else if ((e.key === "Delete" || e.key === "Backspace") && b) { e.preventDefault(); removeBox(b.id, true); }
    else if (e.key === "Enter") { e.preventDefault(); $("st-badd").click(); }
    else if (e.key === "Escape" && b) { st.selBox = null; renderBoxes(); renderBoxEditor(); draw(); S.say("Nothing selected."); }
  });
  window.addEventListener("resize", draw);

  function undo() {
    if (!hist.length) return;
    st = JSON.parse(hist.pop()); commit(); $("st-chips").dataset.sig = ""; syncUI(true); S.say("Undone.");
  }
  $("st-undo").addEventListener("click", undo);

  /* ---------- drag a chip from the list onto the canvas ---------- */
  var ghost = null, ld = null;
  $("st-chips").addEventListener("pointerdown", function (e) {
    var gp = e.target.closest(".mm-grip"); if (!gp) return;
    var li = gp.closest(".mm-chip"), ch = chip(+li.dataset.id);
    ld = { id: ch.id, pid: e.pointerId }; e.preventDefault();
    try { gp.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
    ghost = document.createElement("div"); ghost.className = "mm-ghost"; ghost.appendChild(li.querySelector("canvas").cloneNode(false));
    var cv = ghost.firstChild; cv.width = 48; cv.height = 48; cv.getContext("2d").drawImage(li.querySelector("canvas"), 0, 0);
    document.body.appendChild(ghost); moveGhost(e);
  });
  function moveGhost(e) { if (ghost) ghost.style.transform = "translate(" + (e.clientX - 24) + "px," + (e.clientY - 24) + "px)"; }
  $("st-chips").addEventListener("pointermove", function (e) { if (ld && e.pointerId === ld.pid) moveGhost(e); });
  function endList(e) {
    if (!ld || e.pointerId !== ld.pid) return;
    var id = ld.id; ld = null; if (ghost) { ghost.remove(); ghost = null; }
    var r = canvas.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      pushUndo(); var row = dropChip(id, S.canvasPoint(canvas, e)); commit(); $("st-chips").dataset.sig = ""; renderTierUI(); draw(); S.say(chipLabel(chip(id)) + " moved to " + rowName(row).toLowerCase() + ".");
    }
  }
  $("st-chips").addEventListener("pointerup", endList); $("st-chips").addEventListener("pointercancel", endList);

  /* ---------- examples, export ---------- */
  function example() {
    var my = ++gen;
    Promise.all(["/meme/example-before.jpg?v=20261206-meme", "/meme/example-after.jpg?v=20261206-meme"].map(function (u) { return S.fetchBlob(u).then(S.decode); })).then(function (d) {
      if (my !== gen) return;
      st = freshState(); hist = [];
      d.forEach(function (x, i) { imgs["i" + nextImg] = toStored(x.image, x.width, x.height); st.cells[i].img = "i" + nextImg++; st.cells[i].name = i ? "example-after.jpg" : "example-before.jpg"; });
      st.labelsOn = true; st.cells[0].label = "How it started"; st.cells[1].label = "How it's going";
      st.boxes[1].text = "Same house, different mood"; st.boxes[1].size = 7.5;
      commit(); $("st-chips").dataset.sig = ""; panelsKey = ""; syncUI(true);
      S.say("Example loaded: two generated panels with labels. Open your own images to replace them.");
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      var g = geo(), o = document.createElement("canvas"); o.width = g.W; o.height = g.H + g.barH; render(o.getContext("2d"), g, true);
      return S.toBlob(o, "image/png").then(function (b) { return { blob: b, name: "meme-" + st.layout + ".png" }; });
    }
  });

  st = freshState(); commit();
  syncUI(true);
  var fl = document.fonts && document.fonts.load ? document.fonts.load('40px "Anton Meme"', "Abc") : Promise.resolve();
  fl.catch(function () {}).then(function () { example(); });
  window.__meme = { get: function () { return { layout: st.layout, hist: hist.length, boxes: st.boxes.map(function (b) { return { name: b.name, text: b.text, fx: b.fx, fy: b.fy }; }), cells: st.cells.map(function (c) { return { img: !!c.img, label: c.label, text: c.text, px: c.px, py: c.py, zoom: c.zoom }; }), chips: st.chips.map(function (c) { return { name: c.name, row: c.row }; }), size: [canvas.width, canvas.height], selBox: st.selBox }; } };
})();
