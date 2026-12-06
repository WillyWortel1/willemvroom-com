/* Funny: stickers (original SVG drawings) and speech or thought bubbles on a photo. Runs in the browser; nothing is uploaded.
   No face detection: you place everything yourself. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$, STK = window.FunnySVG;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var scratch = document.createElement("canvas").getContext("2d");
  var list = $("st-items"), empty = $("st-items-empty");
  var byKey = {}; STK.forEach(function (s) { byKey[s.id] = s; });
  var DEF_W = { handlebar: .26, walrus: .26, pencil: .26, chevron: .26, round: .44, sun: .44, nerd: .44, heart: .44, tophat: .36, cowboy: .4, party: .22, crown: .3, santa: .36, nose: .12, brows: .38, bowtie: .22, halo: .34, horns: .4, star: .16, hearts: .16 };
  var BUBBLE_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  var img = null, file = null, items = [], sel = null, nextId = 1, gen = 0, hist = [], prevJson = "[]", lastText = 0;
  var loaded = {};

  function byId(id) { for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i]; return null; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function commit() { prevJson = JSON.stringify(items); }
  function pushUndo() { hist.push(prevJson); if (hist.length > 80) hist.shift(); }

  /* ---------- geometry ---------- */
  function wrapLines(text, fs, maxW) {
    scratch.font = "700 " + fs + "px " + BUBBLE_FONT;
    var out = [];
    String(text || " ").split("\n").forEach(function (para) {
      var cur = "";
      para.split(/\s+/).forEach(function (w) {
        var t = cur ? cur + " " + w : w;
        if (scratch.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t;
      });
      out.push(cur);
    });
    return out;
  }
  function dims(it) {
    if (it.kind === "sticker") { var s = byKey[it.key]; return { w: it.w, h: it.w * s.h / s.w }; }
    var fs = it.w * 0.1, lines = wrapLines(it.text, fs, it.w * (it.kind === "thought" ? 0.66 : 0.84)), lh = fs * 1.22, th = lines.length * lh;
    var bodyH = it.kind === "thought" ? th * 1.4 + fs * 1.9 : th + fs * 1.5;
    return { w: it.w, h: bodyH + bodyH * (it.kind === "thought" ? 0.42 : 0.26), bodyH: bodyH, lines: lines, fs: fs, lh: lh };
  }
  function label(it, i) {
    var n = (i == null ? items.indexOf(it) : i) + 1;
    if (it.kind === "sticker") return "Item " + n + " — " + byKey[it.key].name;
    return "Item " + n + " — " + (it.kind === "speech" ? "Speech bubble" : "Thought bubble") + " “" + (it.text.length > 24 ? it.text.slice(0, 24) + "…" : it.text) + "”";
  }

  /* ---------- drawing ---------- */
  function drawItem(c, it) {
    var d = dims(it);
    c.save(); c.translate(it.x, it.y); c.rotate(it.rot);
    if (it.kind === "sticker") {
      if (it.flip) c.scale(-1, 1);
      var im = loaded[it.key]; if (im) c.drawImage(im, -d.w / 2, -d.h / 2, d.w, d.h);
    } else {
      var sg = it.flip ? 1 : -1, bw = d.w, bh = d.bodyH, by = -d.h / 2, lw = Math.max(2, it.w * 0.012);
      c.lineWidth = lw; c.lineJoin = "round"; c.strokeStyle = "#111"; c.fillStyle = "#fff";
      if (it.kind === "speech") {
        var r = Math.min(bh * 0.5, it.w * 0.18);
        c.beginPath(); c.roundRect ? c.roundRect(-bw / 2, by, bw, bh, r) : c.rect(-bw / 2, by, bw, bh); c.fill(); c.stroke();
        var tail = bh * 0.26, b1 = sg * bw * 0.06, b2 = sg * bw * 0.26, tip = sg * bw * 0.34, yb = by + bh;
        c.beginPath(); c.moveTo(b1, yb - lw); c.lineTo(tip, yb + tail); c.lineTo(b2, yb - lw); c.closePath(); c.fillStyle = "#fff"; c.fill();
        c.beginPath(); c.moveTo(b1, yb); c.lineTo(tip, yb + tail); c.lineTo(b2, yb); c.stroke();
      } else {
        c.beginPath(); c.ellipse(0, by + bh / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2); c.fill(); c.stroke();
        var yb2 = by + bh, tl = bh * 0.42;
        [[0.22, 0.2, 0.1], [0.3, 0.55, 0.065], [0.36, 0.88, 0.04]].forEach(function (a) {
          c.beginPath(); c.arc(sg * bw * a[0], yb2 + tl * a[1] - bh * 0.02, bh * a[2], 0, Math.PI * 2); c.fill(); c.stroke();
        });
      }
      c.fillStyle = "#111"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "700 " + d.fs + "px " + BUBBLE_FONT;
      d.lines.forEach(function (l, i) { c.fillText(l, 0, by + bh / 2 + (i - (d.lines.length - 1) / 2) * d.lh); });
    }
    c.restore();
  }
  function k() { return canvas.width / Math.max(1, canvas.getBoundingClientRect().width); }
  function draw() {
    if (!img) return;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    items.forEach(function (it) { drawItem(ctx, it); });
    var s = byId(sel);
    if (s) {
      var d = dims(s), u = k();
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
      ctx.setLineDash([6 * u, 5 * u]); ctx.lineWidth = 2 * u; ctx.strokeStyle = "#ff2a3a"; ctx.strokeRect(-d.w / 2 - 4 * u, -d.h / 2 - 4 * u, d.w + 8 * u, d.h + 8 * u);
      ctx.setLineDash([]); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(d.w / 2 + 4 * u, d.h / 2 + 4 * u, 11 * u, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ff2a3a"; ctx.beginPath(); ctx.arc(d.w / 2 + 4 * u, d.h / 2 + 4 * u, 4 * u, 0, 7); ctx.fill();
      ctx.restore();
    }
    sync();
  }

  /* ---------- list and controls ---------- */
  function sync() {
    empty.hidden = items.length > 0; list.hidden = !items.length;
    var html = items.map(function (it, i) { return [it, i]; }).reverse().map(function (p) {
      var it = p[0], i = p[1], l = label(it, i);
      return '<li class="st-item"><button type="button" class="st-pick" data-id="' + it.id + '" aria-pressed="' + (it.id === sel) + '">' + esc(l) + (i === items.length - 1 && items.length > 1 ? " (front)" : "") +
        '</button><button type="button" class="st-btn st-ghost" data-del="' + it.id + '" aria-label="Delete ' + esc(l) + '">Delete</button></li>';
    }).join("");
    if (list.innerHTML !== html) list.innerHTML = html;
    var s = byId(sel), has = !!s;
    ["st-fsize", "st-frot", "st-flip", "st-fup", "st-fdown", "st-fdup", "st-fdel"].forEach(function (id) { $(id).disabled = !has; });
    $("st-fup").disabled = !has || items.indexOf(s) === items.length - 1; $("st-fdown").disabled = !has || items.indexOf(s) === 0;
    $("st-btext-f").hidden = !s || s.kind === "sticker";
    if (s) {
      $("st-fsize").value = Math.round(s.w / canvas.width * 100); $("st-fsize-o").textContent = $("st-fsize").value + "%";
      var deg = Math.round(s.rot * 180 / Math.PI); $("st-frot").value = deg; $("st-frot-o").textContent = deg + "°";
      if (s.kind !== "sticker" && document.activeElement !== $("st-btext")) $("st-btext").value = s.text;
    }
    $("st-undo").disabled = !hist.length; $("st-clear").disabled = !items.length;
    $("st-download").disabled = !img; $("st-share").disabled = !img;
  }
  function focusItem(id) { requestAnimationFrame(function () { var b = id != null && list.querySelector('.st-pick[data-id="' + id + '"]'); (b || empty).focus(); }); }

  function select(id, announce) {
    sel = id; draw();
    var s = byId(id);
    if (announce && s) S.say(label(s) + " selected. Arrow keys on the picture move it, plus and minus resize it, Delete removes it.");
  }

  function add(kind, key) {
    if (!img) return;
    pushUndo();
    var it = { id: nextId++, kind: kind, key: key || null, x: canvas.width / 2, y: canvas.height / 2, w: canvas.width * (kind === "sticker" ? (DEF_W[key] || .3) : .38), rot: 0, flip: false, text: kind === "speech" ? "Hello!" : kind === "thought" ? "Hmm…" : "" };
    items.push(it); sel = it.id; commit(); draw();
    S.say(label(it) + " added in the middle." + (kind === "sticker" ? "" : " Edit its text under Selected item."));
  }

  function remove(id, viaList) {
    var i = items.indexOf(byId(id)); if (i < 0) return;
    pushUndo(); var gone = label(items[i], i); items.splice(i, 1);
    sel = items.length ? items[Math.min(i, items.length - 1)].id : null; commit(); draw(); S.say(gone + " deleted.");
    if (viaList || document.activeElement !== canvas) focusItem(sel);
  }

  function layer(s, dir) {
    var i = items.indexOf(s), j = i + dir; if (j < 0 || j >= items.length) return;
    pushUndo(); items[i] = items[j]; items[j] = s; commit(); draw();
    S.say(label(s) + (dir > 0 ? " brought forward." : " sent backward.") + " It is layer " + (j + 1) + " of " + items.length + ".");
  }

  list.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.hasAttribute("data-del")) remove(+b.getAttribute("data-del"), true); else select(+b.getAttribute("data-id"), true);
  });
  list.addEventListener("keydown", function (e) {
    var b = e.target.closest(".st-pick"); if (b && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); remove(+b.getAttribute("data-id"), true); }
  });
  document.querySelectorAll("[data-add]").forEach(function (b) {
    b.addEventListener("click", function () { var v = b.getAttribute("data-add"); add(v === "speech" || v === "thought" ? v : "sticker", v === "speech" || v === "thought" ? null : v); });
  });
  $("st-fsize").addEventListener("pointerdown", function () { if (byId(sel)) pushUndo(); });
  $("st-frot").addEventListener("pointerdown", function () { if (byId(sel)) pushUndo(); });
  [$("st-fsize"), $("st-frot")].forEach(function (r) { r.addEventListener("keydown", function (e) { if (!e.repeat && /Arrow|Page|Home|End/.test(e.key) && byId(sel)) pushUndo(); }); });
  $("st-fsize").addEventListener("input", function () { var s = byId(sel); if (s) { s.w = canvas.width * $("st-fsize").value / 100; commit(); draw(); } });
  $("st-frot").addEventListener("input", function () { var s = byId(sel); if (s) { s.rot = $("st-frot").value * Math.PI / 180; commit(); draw(); } });
  $("st-flip").addEventListener("click", function () { var s = byId(sel); if (s) { pushUndo(); s.flip = !s.flip; commit(); draw(); S.say(label(s) + " flipped."); } });
  $("st-fup").addEventListener("click", function () { var s = byId(sel); if (s) layer(s, 1); });
  $("st-fdown").addEventListener("click", function () { var s = byId(sel); if (s) layer(s, -1); });
  $("st-fdup").addEventListener("click", function () {
    var s = byId(sel); if (!s) return; pushUndo();
    var c = JSON.parse(JSON.stringify(s)); c.id = nextId++; c.x += canvas.width * .04; c.y += canvas.width * .04; items.push(c); sel = c.id; commit(); draw(); S.say("Duplicated. " + label(c) + ".");
  });
  $("st-fdel").addEventListener("click", function () { if (sel != null) remove(sel, true); });
  $("st-btext").addEventListener("input", function () {
    var s = byId(sel); if (!s || s.kind === "sticker") return;
    var now = Date.now(); if (now - lastText > 1200) pushUndo(); lastText = now;
    s.text = $("st-btext").value.slice(0, 140); commit(); draw();
  });
  function undo() {
    if (!hist.length) return;
    items = JSON.parse(hist.pop()); commit(); if (!byId(sel)) sel = null; draw(); S.say("Undone. " + items.length + (items.length === 1 ? " item." : " items."));
  }
  $("st-undo").addEventListener("click", undo);
  $("st-clear").addEventListener("click", function () { if (!items.length) return; pushUndo(); items = []; sel = null; commit(); draw(); S.say("All items cleared. Undo brings them back."); });

  /* ---------- pointer: move, resize and rotate (handle or pinch), touch friendly ---------- */
  function toLocal(it, p) { var dx = p.x - it.x, dy = p.y - it.y, c = Math.cos(-it.rot), s = Math.sin(-it.rot); return { x: dx * c - dy * s, y: dx * s + dy * c }; }
  function hitHandle(p) {
    var s = byId(sel); if (!s) return false;
    var d = dims(s), l = toLocal(s, p), u = k(), r = Math.max(22 * u, 12);
    return Math.hypot(l.x - (d.w / 2 + 4 * u), l.y - (d.h / 2 + 4 * u)) <= r;
  }
  function hit(p) {
    for (var i = items.length - 1; i >= 0; i--) {
      var it = items[i], d = dims(it), l = toLocal(it, p), pad = 6 * k();
      if (Math.abs(l.x) <= d.w / 2 + pad && Math.abs(l.y) <= d.h / 2 + pad) return it;
    }
    return null;
  }
  var ptrs = {}, act = null;
  function count() { return Object.keys(ptrs).length; }
  canvas.addEventListener("pointerdown", function (e) {
    if (!img || (e.pointerType === "mouse" && e.button !== 0)) return;
    var p = S.canvasPoint(canvas, e); ptrs[e.pointerId] = p;
    try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
    e.preventDefault();
    var s = byId(sel);
    if (count() === 2 && s) {
      var ids = Object.keys(ptrs), a = ptrs[ids[0]], b = ptrs[ids[1]];
      if (act && act.moved === false && act.undone) { hist.pop(); }
      pushUndo();
      act = { kind: "pinch", id: s.id, d0: Math.hypot(b.x - a.x, b.y - a.y) || 1, a0: Math.atan2(b.y - a.y, b.x - a.x), w0: s.w, r0: s.rot, moved: true };
      return;
    }
    if (hitHandle(p)) {
      pushUndo(); var d = dims(s), dist = Math.hypot(p.x - s.x, p.y - s.y) || 1;
      act = { kind: "handle", id: s.id, pid: e.pointerId, d0: dist, a0: Math.atan2(p.y - s.y, p.x - s.x), w0: s.w, r0: s.rot, moved: false };
      return;
    }
    var h = hit(p);
    if (h) { pushUndo(); act = { kind: "move", id: h.id, pid: e.pointerId, x: p.x, y: p.y, moved: false, undone: true }; select(h.id); }
    else { act = null; if (sel != null) { sel = null; draw(); S.say("Nothing selected."); } }
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!(e.pointerId in ptrs)) return;
    var p = S.canvasPoint(canvas, e); ptrs[e.pointerId] = p;
    if (!act) return;
    var s = byId(act.id); if (!s) return;
    if (act.kind === "pinch" && count() >= 2) {
      var ids = Object.keys(ptrs), a = ptrs[ids[0]], b = ptrs[ids[1]];
      s.w = S.clamp(act.w0 * (Math.hypot(b.x - a.x, b.y - a.y) / act.d0), canvas.width * .03, canvas.width * 1.5);
      s.rot = act.r0 + (Math.atan2(b.y - a.y, b.x - a.x) - act.a0);
    } else if (act.kind === "handle" && e.pointerId === act.pid) {
      var dist = Math.hypot(p.x - s.x, p.y - s.y) || 1;
      s.w = S.clamp(act.w0 * dist / act.d0, canvas.width * .03, canvas.width * 1.5);
      s.rot = act.r0 + (Math.atan2(p.y - s.y, p.x - s.x) - act.a0); act.moved = true;
    } else if (act.kind === "move" && e.pointerId === act.pid) {
      s.x += p.x - act.x; s.y += p.y - act.y; act.x = p.x; act.y = p.y; act.moved = true;
    } else return;
    commit(); draw();
  });
  function up(e) {
    delete ptrs[e.pointerId];
    if (!act) return;
    if (act.kind === "pinch") { if (count() < 2) { S.say("Resized and rotated."); act = null; } return; }
    if (e.pointerId !== act.pid) return;
    var s = byId(act.id);
    if (!act.moved) hist.pop();
    else if (s) S.say(label(s) + (act.kind === "handle" ? " resized and rotated." : " moved."));
    act = null; draw();
  }
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);

  canvas.addEventListener("keydown", function (e) {
    var s = byId(sel), st = (e.shiftKey ? 5 : 1) * canvas.width / 100;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); return; }
    if (!s) return;
    var mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
    if (mv) { e.preventDefault(); if (!e.repeat) pushUndo(); s.x += mv[0]; s.y += mv[1]; commit(); draw(); S.say(label(s) + " moved."); }
    else if (e.key === "+" || e.key === "=" || e.key === "-" || e.key === "_") { e.preventDefault(); if (!e.repeat) pushUndo(); s.w = S.clamp(s.w * (e.key === "-" || e.key === "_" ? 0.93 : 1.07), canvas.width * .03, canvas.width * 1.5); commit(); draw(); S.say(label(s) + " is now " + Math.round(s.w / canvas.width * 100) + " percent wide."); }
    else if (e.key === "[" || e.key === "]") { e.preventDefault(); if (!e.repeat) pushUndo(); s.rot += (e.key === "]" ? 1 : -1) * 5 * Math.PI / 180; commit(); draw(); S.say(label(s) + " rotated to " + Math.round(s.rot * 180 / Math.PI) + " degrees."); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(s.id, true); }
    else if (e.key === "Escape") { sel = null; draw(); S.say("Nothing selected."); }
  });
  window.addEventListener("resize", function () { if (sel != null) draw(); });

  /* ---------- image ---------- */
  function setImage(d, f, preset) {
    img = d.image; file = f; canvas.width = d.width; canvas.height = d.height;
    items = preset || []; hist = []; sel = null; nextId = 100; commit(); draw();
  }
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) { if (my !== gen) return; setImage(d, files[0]); S.say("Photo opened. Pick a sticker or a bubble to add."); })
      .catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  function example() {
    var my = ++gen;
    S.fetchBlob("/funny/example-face.jpg?v=20261206-funny").then(S.decode).then(function (d) {
      if (my !== gen) return;
      setImage(d, new File([], "example-face.png"), [
        { id: 1, kind: "sticker", key: "party", x: 572, y: 122, w: 150, rot: 0.18, flip: false, text: "" },
        { id: 2, kind: "sticker", key: "sun", x: 500, y: 590, w: 440, rot: 0, flip: false, text: "" },
        { id: 3, kind: "sticker", key: "handlebar", x: 500, y: 742, w: 250, rot: 0, flip: false, text: "" },
        { id: 4, kind: "speech", key: null, x: 250, y: 120, w: 340, rot: -0.05, flip: false, text: "Looking good!" }
      ]);
      S.say("Example loaded: a generated illustration with four items.");
    }).catch(function () {});
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!img) return null;
      var o = document.createElement("canvas"); o.width = canvas.width; o.height = canvas.height;
      var c = o.getContext("2d"); c.drawImage(img, 0, 0, o.width, o.height); items.forEach(function (it) { drawItem(c, it); });
      return S.toBlob(o, "image/png").then(function (b) { return { blob: b, name: S.baseName(file, "-funny") + ".png" }; });
    }
  });
  $("st-example").addEventListener("click", example);

  /* sticker images, then the example */
  var pending = STK.length;
  STK.forEach(function (s) {
    var im = new Image(); im.onload = im.onerror = function () { loaded[s.id] = im; if (!--pending) { if (img) draw(); } };
    im.src = s.uri;
  });
  example();
  window.__funny = { get: function () { return { n: items.length, sel: sel, items: items.map(function (i) { return { kind: i.kind, key: i.key, x: i.x, y: i.y, w: i.w, rot: i.rot, flip: i.flip }; }), hist: hist.length }; } };
})();
