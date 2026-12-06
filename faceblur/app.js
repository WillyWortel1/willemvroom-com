/* Face Blur: finds faces on the device and covers them. The detector (MediaPipe Face Detector + BlazeFace short range,
   Apache 2.0, vendored in /faceblur/vendor/) is loaded from this site only when you press Blur all faces.
   If the browser has the built-in FaceDetector (Shape Detection API), that is tried first. Nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var VER = "20261206-studio2", BASE = "/faceblur/vendor/";
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var strength = $("st-strength"), grow = $("st-grow"), list = $("st-faces"), empty = $("st-faces-empty");
  var findBtn = $("st-find"), allOn = $("st-all-on"), clearBtn = $("st-clear");
  var img = null, file = null, gen = 0, faces = [], detector = null, loading = null, ranOnce = false;
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }

  /* ---- covering ---- */
  function box(f, W, H) {
    if (f.manual) return { x: f.x, y: f.y, w: f.w, h: f.h };
    var g = grow.value / 100, w = f.w * (1 + g), h = f.h * (1 + g * 1.2);
    var x = f.x + f.w / 2 - w / 2, y = f.y + f.h / 2 - h / 2 - f.h * g * .1;
    x = Math.max(0, x); y = Math.max(0, y); w = Math.min(W - x, w); h = Math.min(H - y, h);
    return { x: x, y: y, w: Math.max(1, w), h: Math.max(1, h) };
  }
  function shape(c, b) {
    c.beginPath();
    if (val("shape") === "rect") c.rect(b.x, b.y, b.w, b.h);
    else c.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, Math.PI * 2);
  }
  var tmp = document.createElement("canvas"), tmp2 = document.createElement("canvas");
  function cover(c, src, b) {
    var st = val("style"), s = strength.value / 100, x = Math.floor(b.x), y = Math.floor(b.y), w = Math.ceil(b.w), h = Math.ceil(b.h);
    c.save(); shape(c, b); c.clip();
    if (st === "solid") { c.fillStyle = "#111"; c.fillRect(x, y, w, h); c.restore(); return; }
    /* take a margin around the box so the blur near the edge has real pixels to work with */
    var m = Math.round(Math.max(w, h) * .25), sx = Math.max(0, x - m), sy = Math.max(0, y - m);
    var sw = Math.min(src.width - sx, w + 2 * m), sh = Math.min(src.height - sy, h + 2 * m);
    if (st === "pixel") {
      var cells = Math.round(4 + (1 - s) * 16), bs = Math.max(2, Math.max(w, h) / cells);
      tmp.width = Math.max(1, Math.round(sw / bs)); tmp.height = Math.max(1, Math.round(sh / bs));
      var t = tmp.getContext("2d"); t.imageSmoothingEnabled = true; t.drawImage(src, sx, sy, sw, sh, 0, 0, tmp.width, tmp.height);
      c.imageSmoothingEnabled = false; c.drawImage(tmp, 0, 0, tmp.width, tmp.height, sx, sy, sw, sh); c.imageSmoothingEnabled = true;
    } else {
      /* blur by scaling down and back up in two steps; works the same in every browser */
      var f = 6 + s * 30, tw = Math.max(2, Math.round(sw / f)), th = Math.max(2, Math.round(sh / f));
      tmp2.width = Math.max(2, Math.round(tw * 3)); tmp2.height = Math.max(2, Math.round(th * 3));
      var t2 = tmp2.getContext("2d"); t2.imageSmoothingQuality = "high"; t2.drawImage(src, sx, sy, sw, sh, 0, 0, tmp2.width, tmp2.height);
      tmp.width = tw; tmp.height = th; var t1 = tmp.getContext("2d"); t1.imageSmoothingQuality = "high"; t1.drawImage(tmp2, 0, 0, tw, th);
      t2.clearRect(0, 0, tmp2.width, tmp2.height); t2.drawImage(tmp, 0, 0, tmp2.width, tmp2.height);
      c.imageSmoothingQuality = "high"; c.drawImage(tmp2, 0, 0, tmp2.width, tmp2.height, sx, sy, sw, sh);
    }
    c.restore();
  }
  function paint(c, W, H, overlay) {
    c.drawImage(img, 0, 0, W, H);
    faces.forEach(function (f) { if (f.on) cover(c, img, box(f, W, H)); });
    if (!overlay) return;
    var lw = Math.max(2, Math.round(Math.max(W, H) / 400));
    faces.forEach(function (f, i) {
      var b = box(f, W, H);
      c.save(); c.lineWidth = lw; c.setLineDash(f.on ? [] : [lw * 3, lw * 2]); c.strokeStyle = f.on ? "#d62828" : "#fff";
      c.shadowColor = "rgba(0,0,0,.5)"; c.shadowBlur = lw * 2; shape(c, b); c.stroke(); c.restore();
      var fs = Math.max(14, Math.round(Math.max(W, H) / 55)), t = String(i + 1);
      c.font = "700 " + fs + "px system-ui, -apple-system, Segoe UI, sans-serif";
      var tw = c.measureText(t).width + fs * .8, th = fs * 1.4;
      c.fillStyle = f.on ? "#d62828" : "rgba(0,0,0,.7)"; c.fillRect(b.x, Math.max(0, b.y - th), tw, th);
      c.fillStyle = "#fff"; c.textBaseline = "middle"; c.fillText(t, b.x + fs * .4, Math.max(0, b.y - th) + th / 2 + 1);
    });
  }
  function draw() {
    $("st-strength-o").textContent = strength.value + "%"; $("st-grow-o").textContent = grow.value + "%";
    if (!img) return;
    if (canvas.width !== img.width) canvas.width = img.width; if (canvas.height !== img.height) canvas.height = img.height;
    paint(ctx, canvas.width, canvas.height, true);
    $("st-download").disabled = false; $("st-share").disabled = false;
  }
  function renderList() {
    list.innerHTML = ""; empty.hidden = faces.length > 0;
    faces.forEach(function (f, i) {
      var li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.className = "st-pick"; b.setAttribute("aria-pressed", f.on ? "true" : "false");
      b.textContent = (f.manual ? "Box " : "Face ") + (i + 1);
      b.addEventListener("click", function () { toggle(i); });
      li.appendChild(b); list.appendChild(li);
    });
    allOn.disabled = !faces.some(function (f) { return !f.on; });
    clearBtn.disabled = !faces.some(function (f) { return f.manual; });
  }
  function toggle(i) {
    faces[i].on = !faces[i].on; renderList(); draw();
    S.say((faces[i].manual ? "Box " : "Face ") + (i + 1) + (faces[i].on ? " covered." : " not covered."));
  }

  /* ---- detection ---- */
  function quiet(fn) {
    /* the WebAssembly runtime prints its startup log through console.error; keep that log out of the console */
    var e = console.error, w = console.warn, l = console.log, info = console.info;
    var noisy = /^(INFO:|[IWE]\d{4} |Graph successfully|OpenGL|\[\.WebGL)|gl_context|XNNPACK|inference_feedback|GL version/;
    function wrap(orig) { return function (m) { if (typeof m === "string" && noisy.test(m)) return; return orig.apply(console, arguments); }; }
    console.error = wrap(e); console.warn = wrap(w); console.log = wrap(l); console.info = wrap(info);
    function restore() { console.error = e; console.warn = w; console.log = l; console.info = info; }
    return Promise.resolve().then(fn).then(function (r) { setTimeout(restore, 1500); return r; }, function (err) { setTimeout(restore, 1500); throw err; });
  }
  function loadMP() {
    if (detector) return Promise.resolve(detector);
    if (loading) return loading;
    S.say("Loading the face detector (about 10 MB, only the first time)…");
    loading = quiet(function () {
      return import(BASE + "vision_bundle.mjs?v=" + VER).then(function (mp) {
        return mp.FilesetResolver.forVisionTasks(BASE + "wasm").then(function (fs) {
          return mp.FaceDetector.createFromOptions(fs, { baseOptions: { modelAssetPath: BASE + "blaze_face_short_range.tflite?v=" + VER, delegate: "CPU" }, runningMode: "IMAGE", minDetectionConfidence: .5 });
        });
      });
    }).then(function (d) { detector = d; return d; }, function (e) { loading = null; throw e; });
    return loading;
  }
  function iou(a, b) {
    var x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y), x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
    var i = Math.max(0, x1 - x0) * Math.max(0, y1 - y0), small = Math.min(a.w * a.h, b.w * b.h);
    return small ? i / small : 0;
  }
  function merge(found) {
    found.sort(function (a, b) { return b.score - a.score; });
    var out = [];
    found.forEach(function (f) { if (!out.some(function (o) { return iou(o, f) > .45; })) out.push(f); });
    return out;
  }
  /* BlazeFace short range works best on faces that fill a good part of the frame, so small faces are found in overlapping tiles too */
  function runMP(d) {
    var W = img.width, H = img.height, found = [], c = document.createElement("canvas"), cc = c.getContext("2d");
    function pass(x, y, w, h) {
      var k = Math.min(1, 1024 / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k);
      cc.drawImage(img, x, y, w, h, 0, 0, c.width, c.height);
      d.detect(c).detections.forEach(function (r) {
        var bb = r.boundingBox; found.push({ x: x + bb.originX / k, y: y + bb.originY / k, w: bb.width / k, h: bb.height / k, score: r.categories[0] ? r.categories[0].score : .5 });
      });
    }
    pass(0, 0, W, H);
    [2, 3].forEach(function (n) {
      if (n === 3 && Math.min(W, H) < 1200) return;
      var tw = W / n * 1.5, th = H / n * 1.5;
      for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
        var x = S.clamp(W * (i + .5) / n - tw / 2, 0, W - tw), y = S.clamp(H * (j + .5) / n - th / 2, 0, H - th);
        pass(x, y, Math.min(tw, W), Math.min(th, H));
      }
    });
    return merge(found);
  }
  function runNative() {
    if (!("FaceDetector" in window)) return Promise.resolve(null);
    try {
      var fd = new window.FaceDetector({ fastMode: false, maxDetectedFaces: 50 });
      return fd.detect(img).then(function (rs) {
        return rs.map(function (r) { var b = r.boundingBox; return { x: b.x, y: b.y, w: b.width, h: b.height, score: 1 }; });
      }).catch(function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }
  function find() {
    if (!img) return;
    var my = ++gen; findBtn.disabled = true;
    runNative().then(function (nat) {
      if (nat && nat.length) return { faces: nat, how: "your browser's built-in face detector" };
      return loadMP().then(function (d) { S.say("Looking for faces…"); return new Promise(function (r) { setTimeout(r, 30); }).then(function () { return quiet(function () { return runMP(d); }); }); })
        .then(function (fs) { return { faces: fs, how: "the face detector on this page" }; });
    }).then(function (res) {
      if (my !== gen) return;
      findBtn.disabled = false; ranOnce = true;
      var manual = faces.filter(function (f) { return f.manual; });
      faces = res.faces.map(function (f) { return { x: f.x, y: f.y, w: f.w, h: f.h, on: true, manual: false }; }).concat(manual);
      renderList(); draw();
      var n = res.faces.length;
      S.say(n ? (n === 1 ? "1 face found and covered" : n + " faces found and covered") + " with " + res.how + ". Check the image: drag a box over any face that was missed." : "No faces found. Drag a box over a face to cover it yourself.");
    }).catch(function () {
      findBtn.disabled = false;
      if (my === gen) S.say("The face detector could not start in this browser. You can still drag boxes over faces yourself.");
    });
  }
  findBtn.addEventListener("click", find);

  /* ---- pointer: tap a face to toggle, drag to add a box ---- */
  var start = null, live = null;
  canvas.classList.add("s2-drag");
  canvas.addEventListener("pointerdown", function (e) { if (!img) return; start = S.canvasPoint(canvas, e); live = null; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", function (e) {
    if (!start) return;
    var p = S.canvasPoint(canvas, e), w = Math.abs(p.x - start.x), h = Math.abs(p.y - start.y);
    if (!live && Math.max(w, h) < 8 * canvas.width / canvas.getBoundingClientRect().width) return;
    live = { x: Math.min(p.x, start.x), y: Math.min(p.y, start.y), w: w, h: h };
    draw(); ctx.save(); ctx.setLineDash([8, 6]); ctx.lineWidth = Math.max(2, canvas.width / 400); ctx.strokeStyle = "#ff2a3a"; ctx.strokeRect(live.x, live.y, live.w, live.h); ctx.restore();
  });
  canvas.addEventListener("pointerup", function (e) {
    if (!start) return;
    var p = start; start = null;
    if (live && live.w > 4 && live.h > 4) {
      faces.push({ x: live.x, y: live.y, w: live.w, h: live.h, on: true, manual: true });
      live = null; renderList(); draw(); S.say("Box " + faces.length + " added."); return;
    }
    live = null;
    for (var i = faces.length - 1; i >= 0; i--) {
      var b = box(faces[i], canvas.width, canvas.height);
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { toggle(i); return; }
    }
    draw();
  });
  canvas.addEventListener("pointercancel", function () { start = null; live = null; draw(); });

  allOn.addEventListener("click", function () { faces.forEach(function (f) { f.on = true; }); renderList(); draw(); S.say("All faces covered."); });
  clearBtn.addEventListener("click", function () { faces = faces.filter(function (f) { return !f.manual; }); renderList(); draw(); S.say("Added boxes removed."); });
  [strength, grow].forEach(function (el) { el.addEventListener("input", draw); });
  document.querySelectorAll('input[name="style"],input[name="shape"]').forEach(function (r) { r.addEventListener("change", function () { draw(); S.say(r.nextElementSibling.textContent + " selected."); }); });

  function setImage(d, f, msg) { img = d.image; file = f; faces = []; renderList(); draw(); S.say(msg); if (ranOnce) find(); }
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) { if (my !== gen) return; setImage(d, files[0], "Photo opened. Press Blur all faces."); })
      .catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!img) return null;
      var out = document.createElement("canvas"); out.width = img.width; out.height = img.height; paint(out.getContext("2d"), out.width, out.height, false);
      return S.toBlob(out, "image/png").then(function (b) { return { blob: b, name: S.baseName(file, "-faces-blurred") + ".png" }; });
    }
  });
  function example() {
    var my = ++gen;
    S.fetchBlob("/faceblur/example-group.jpg?v=" + VER).then(function (b) {
      return S.decode(b).then(function (d) { if (my !== gen) return; setImage(d, new File([b], "example-group.jpg", { type: "image/jpeg" }), "Example photo of made-up people loaded. Press Blur all faces."); });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  renderList(); draw(); example();
})();
