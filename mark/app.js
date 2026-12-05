/* Mark It: arrows, numbered badges, text, highlights and boxes on a screenshot. Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var list = $("st-marks"), empty = $("st-marks-empty"), textIn = $("st-text"), sizeIn = $("st-size");
  var COLORS = { red: "#e11d2e", yellow: "#facc15", blue: "#2563eb", black: "#111111", white: "#ffffff" };
  var NAMES = { arrow: "Arrow", badge: "Number", text: "Text", highlight: "Highlight", rect: "Box" };
  var img = null, file = null, marks = [], hist = [], sel = null, nextId = 1, gen = 0;

  function tool() { return document.querySelector('input[name="tool"]:checked').value; }
  function color() { return document.querySelector('input[name="color"]:checked').value; }
  function unit(m) { return Math.max(canvas.width, canvas.height) / 100 * ((m ? m.size : +sizeIn.value) / 100); }
  function snap() { hist.push(JSON.stringify(marks)); if (hist.length > 100) hist.shift(); }
  function byId(id) { for (var i = 0; i < marks.length; i++) if (marks[i].id === id) return marks[i]; return null; }
  function contrast(c) { return c === "yellow" || c === "white" ? "#111" : "#fff"; }
  function nextBadge() { var n = 0; marks.forEach(function (m) { if (m.type === "badge") n = Math.max(n, m.n); }); return n + 1; }

  function bbox(m) {
    var u = unit(m);
    if (m.type === "arrow") return { x: Math.min(m.x, m.x2) - u * 2, y: Math.min(m.y, m.y2) - u * 2, w: Math.abs(m.x2 - m.x) + u * 4, h: Math.abs(m.y2 - m.y) + u * 4 };
    if (m.type === "badge") { var r = u * 2.4; return { x: m.x - r, y: m.y - r, w: r * 2, h: r * 2 }; }
    if (m.type === "text") { ctx.font = "700 " + Math.round(u * 3.2) + "px system-ui, -apple-system, Segoe UI, sans-serif"; var w = ctx.measureText(m.text).width; return { x: m.x - u, y: m.y - u * 2.4, w: w + u * 2, h: u * 4.2 }; }
    return { x: Math.min(m.x, m.x + m.w), y: Math.min(m.y, m.y + m.h), w: Math.abs(m.w), h: Math.abs(m.h) };
  }

  function drawMark(c, m) {
    var u = unit(m), col = COLORS[m.color];
    c.save();
    if (m.type === "highlight") { c.globalAlpha = .38; c.fillStyle = col; c.fillRect(m.x, m.y, m.w, m.h); }
    else if (m.type === "rect") { c.strokeStyle = col; c.lineWidth = u * .5; c.lineJoin = "round"; c.strokeRect(m.x, m.y, m.w, m.h); }
    else if (m.type === "arrow") {
      var a = Math.atan2(m.y2 - m.y, m.x2 - m.x), hl = u * 3.2, lw = u * .65;
      c.strokeStyle = col; c.fillStyle = col; c.lineWidth = lw; c.lineCap = "round";
      c.shadowColor = "rgba(0,0,0,.25)"; c.shadowBlur = u * .6;
      c.beginPath(); c.moveTo(m.x, m.y); c.lineTo(m.x2 - Math.cos(a) * hl * .7, m.y2 - Math.sin(a) * hl * .7); c.stroke();
      c.beginPath(); c.moveTo(m.x2, m.y2);
      c.lineTo(m.x2 - hl * Math.cos(a - .45), m.y2 - hl * Math.sin(a - .45));
      c.lineTo(m.x2 - hl * Math.cos(a + .45), m.y2 - hl * Math.sin(a + .45)); c.closePath(); c.fill();
    } else if (m.type === "badge") {
      var r = u * 2.4;
      c.shadowColor = "rgba(0,0,0,.3)"; c.shadowBlur = u * .8;
      c.fillStyle = col; c.beginPath(); c.arc(m.x, m.y, r, 0, Math.PI * 2); c.fill();
      c.shadowBlur = 0; c.lineWidth = u * .35; c.strokeStyle = contrast(m.color); c.stroke();
      c.fillStyle = contrast(m.color); c.font = "800 " + Math.round(r * 1.15) + "px system-ui, -apple-system, Segoe UI, sans-serif";
      c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(m.n), m.x, m.y + r * .05);
    } else if (m.type === "text") {
      c.font = "700 " + Math.round(u * 3.2) + "px system-ui, -apple-system, Segoe UI, sans-serif"; c.textBaseline = "alphabetic";
      c.lineWidth = u * .7; c.lineJoin = "round"; c.strokeStyle = contrast(m.color); c.strokeText(m.text, m.x, m.y);
      c.fillStyle = col; c.fillText(m.text, m.x, m.y);
    }
    c.restore();
  }

  function draw() {
    if (!img) return;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    marks.forEach(function (m) { drawMark(ctx, m); });
    var s = byId(sel);
    if (s) {
      var b = bbox(s), u = unit(s);
      ctx.save(); ctx.setLineDash([u * .8, u * .6]); ctx.lineWidth = Math.max(2, u * .25);
      ctx.strokeStyle = "#ff2a3a"; ctx.strokeRect(b.x - u * .5, b.y - u * .5, b.w + u, b.h + u); ctx.restore();
    }
    sync();
  }

  function label(m, i) {
    return "Mark " + (i + 1) + " — " + (m.type === "badge" ? "Number " + m.n : m.type === "text" ? "Text “" + m.text + "”" : NAMES[m.type]);
  }

  function sync() {
    empty.hidden = marks.length > 0; list.hidden = !marks.length;
    var html = marks.map(function (m, i) {
      return '<li class="st-item"><button type="button" class="st-pick" data-id="' + m.id + '" aria-pressed="' + (m.id === sel) + '">' + esc(label(m, i)) +
        '</button><button type="button" class="st-btn st-ghost" data-del="' + m.id + '" aria-label="Delete ' + esc(label(m, i)) + '">Delete</button></li>';
    }).join("");
    if (list.innerHTML !== html) list.innerHTML = html;
    $("st-undo").disabled = !hist.length; $("st-clear").disabled = !marks.length;
    $("st-download").disabled = !img; $("st-share").disabled = !img;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function focusItem(id) {
    requestAnimationFrame(function () {
      var b = id != null && list.querySelector('.st-pick[data-id="' + id + '"]');
      (b || empty).focus();
    });
  }

  function select(id, announce) {
    sel = id; var m = byId(id);
    if (m) {
      document.getElementById("st-color-" + m.color).checked = true; sizeIn.value = m.size; $("st-size-o").textContent = m.size + "%";
      if (m.type === "text") textIn.value = m.text;
    }
    draw();
    if (announce && m) S.say(label(m, marks.indexOf(m)) + " selected. Arrow keys move it, Delete removes it.");
  }

  function remove(id, viaList) {
    var i = -1; marks.forEach(function (m, k) { if (m.id === id) i = k; });
    if (i < 0) return;
    snap(); var gone = label(marks[i], i); marks.splice(i, 1);
    sel = marks.length ? marks[Math.min(i, marks.length - 1)].id : null;
    draw(); S.say(gone + " deleted.");
    if (viaList || document.activeElement !== canvas) focusItem(sel);
  }

  function create(type, x, y) {
    var u = unit(), m = { id: nextId++, type: type, color: color(), size: +sizeIn.value, x: x, y: y };
    if (type === "arrow") { m.x2 = x + u * 10; m.y2 = y; }
    else if (type === "highlight" || type === "rect") { m.w = u * 18; m.h = u * 7; m.x = x - m.w / 2; m.y = y - m.h / 2; }
    else if (type === "badge") m.n = nextBadge();
    else if (type === "text") m.text = (textIn.value || "Text").slice(0, 80);
    return m;
  }

  function move(m, dx, dy) { m.x += dx; m.y += dy; if (m.type === "arrow") { m.x2 += dx; m.y2 += dy; } }

  function hit(p) {
    for (var i = marks.length - 1; i >= 0; i--) {
      var m = marks[i], u = unit(m);
      if (m.type === "arrow") {
        var dx = m.x2 - m.x, dy = m.y2 - m.y, L = dx * dx + dy * dy || 1, t = S.clamp(((p.x - m.x) * dx + (p.y - m.y) * dy) / L, 0, 1);
        if (Math.hypot(p.x - (m.x + t * dx), p.y - (m.y + t * dy)) < u * 2) return m;
      } else { var b = bbox(m); if (p.x >= b.x - u && p.x <= b.x + b.w + u && p.y >= b.y - u && p.y <= b.y + b.h + u) return m; }
    }
    return null;
  }

  var act = null;
  canvas.addEventListener("pointerdown", function (e) {
    if (!img || e.button !== 0) return;
    var p = S.canvasPoint(canvas, e), m = hit(p);
    canvas.setPointerCapture(e.pointerId); e.preventDefault();
    if (m) { snap(); act = { kind: "move", m: m, x: p.x, y: p.y, moved: false, id: e.pointerId }; select(m.id); return; }
    var t = tool(); snap();
    var n = create(t, p.x, p.y);
    if (t === "arrow") { n.x2 = p.x; n.y2 = p.y; }
    if (t === "highlight" || t === "rect") { n.x = p.x; n.y = p.y; n.w = 0; n.h = 0; }
    marks.push(n); sel = n.id;
    act = { kind: (t === "badge" || t === "text") ? "move" : "draw", m: n, x: p.x, y: p.y, sx: p.x, sy: p.y, id: e.pointerId, fresh: true };
    draw();
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!act || e.pointerId !== act.id) return;
    var p = S.canvasPoint(canvas, e), m = act.m;
    if (act.kind === "move") { move(m, p.x - act.x, p.y - act.y); act.x = p.x; act.y = p.y; act.moved = true; }
    else if (m.type === "arrow") { m.x2 = p.x; m.y2 = p.y; }
    else { m.w = p.x - act.sx; m.h = p.y - act.sy; }
    draw();
  });
  canvas.addEventListener("lostpointercapture", function () {
    if (!act) return;
    var m = act.m, u = unit(m);
    if (act.kind === "draw") {
      var tiny = m.type === "arrow" ? Math.hypot(m.x2 - m.x, m.y2 - m.y) < u * 2 : Math.abs(m.w) < u * 2 || Math.abs(m.h) < u * 1.5;
      if (tiny) { var d = create(m.type, act.sx, act.sy); d.id = m.id; marks[marks.indexOf(m)] = d; m = d; }
      if (m.w < 0) { m.x += m.w; m.w = -m.w; } if (m.h < 0) { m.y += m.h; m.h = -m.h; }
    }
    if (act.kind === "move" && !act.moved && !act.fresh) hist.pop();
    var i = marks.indexOf(m);
    S.say(act.fresh ? label(m, i) + " added." : act.moved ? label(m, i) + " moved." : label(m, i) + " selected.");
    act = null; draw();
  });

  canvas.addEventListener("keydown", function (e) {
    var m = byId(sel), st = (e.shiftKey ? 5 : 1) * canvas.width / 100;
    var mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
    if (mv && m) { e.preventDefault(); if (!e.repeat) snap(); move(m, mv[0], mv[1]); draw(); S.say(label(m, marks.indexOf(m)) + " moved."); }
    else if ((e.key === "Delete" || e.key === "Backspace") && m) { e.preventDefault(); remove(m.id, true); }
    else if (e.key === "Enter" && img) {
      e.preventDefault(); snap();
      var n = create(tool(), canvas.width / 2, canvas.height / 2);
      if (n.type === "arrow") { n.x -= unit() * 5; n.x2 -= unit() * 5; }
      marks.push(n); sel = n.id; draw(); S.say(label(n, marks.length - 1) + " added in the middle. Use the arrow keys to move it.");
    } else if (e.key === "Escape" && m) { sel = null; draw(); S.say("Nothing selected."); }
  });

  list.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.hasAttribute("data-del")) remove(+b.getAttribute("data-del"), true);
    else select(+b.getAttribute("data-id"), true);
  });
  list.addEventListener("keydown", function (e) {
    var b = e.target.closest(".st-pick"); if (!b) return;
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(+b.getAttribute("data-id"), true); }
  });

  document.querySelectorAll('input[name="color"]').forEach(function (r) {
    r.addEventListener("change", function () { var m = byId(sel); if (m) { snap(); m.color = r.value; draw(); } });
  });
  sizeIn.addEventListener("input", function () { $("st-size-o").textContent = sizeIn.value + "%"; var m = byId(sel); if (m) { m.size = +sizeIn.value; draw(); } });
  sizeIn.addEventListener("pointerdown", function () { if (byId(sel)) snap(); });
  textIn.addEventListener("input", function () { var m = byId(sel); if (m && m.type === "text") { m.text = textIn.value.slice(0, 80) || "Text"; draw(); } });
  textIn.addEventListener("focus", function () { if (byId(sel) && byId(sel).type === "text") snap(); });

  $("st-undo").addEventListener("click", function () {
    if (!hist.length) return;
    marks = JSON.parse(hist.pop()); if (!byId(sel)) sel = null; draw(); S.say("Undone. " + marks.length + (marks.length === 1 ? " mark." : " marks."));
  });
  $("st-clear").addEventListener("click", function () { if (!marks.length) return; snap(); marks = []; sel = null; draw(); S.say("All marks cleared. Undo brings them back."); });

  function setImage(d, f, preset) {
    img = d.image; file = f; canvas.width = d.width; canvas.height = d.height;
    marks = preset || []; hist = []; sel = null; nextId = 100; draw();
  }
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) { if (my !== gen) return; setImage(d, files[0]); S.say("Image opened. Pick a tool and draw on it."); })
      .catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  function example() {
    var my = ++gen;
    S.fetchBlob("/studio/example-screen.webp?v=20261206-studio").then(S.decode).then(function (d) {
      if (my !== gen) return;
      setImage(d, new File([], "example-screen.png"), [
        { id: 1, type: "highlight", color: "yellow", size: 100, x: 48, y: 1040, w: 440, h: 64 },
        { id: 2, type: "rect", color: "red", size: 100, x: 44, y: 1112, w: 692, h: 96 },
        { id: 3, type: "arrow", color: "red", size: 100, x: 610, y: 1420, x2: 470, y2: 1226 },
        { id: 4, type: "badge", color: "red", size: 100, n: 1, x: 690, y: 660 },
        { id: 5, type: "text", color: "red", size: 100, text: "Tap here", x: 420, y: 1490 }
      ]);
      S.say("Example loaded with five marks.");
    }).catch(function () {});
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!img) return null;
      var out = document.createElement("canvas"); out.width = canvas.width; out.height = canvas.height;
      var c = out.getContext("2d"); c.drawImage(img, 0, 0, out.width, out.height); marks.forEach(function (m) { drawMark(c, m); });
      return S.toBlob(out, "image/png").then(function (b) { return { blob: b, name: S.baseName(file, "-marked") + ".png" }; });
    }
  });
  $("st-example").addEventListener("click", example);
  example();
  window.__mark = { get: function () { return { n: marks.length, sel: sel, labels: marks.map(label) }; } };
})();
