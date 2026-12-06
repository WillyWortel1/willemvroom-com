/* GIF Maker. Frames are read and drawn in this page, the GIF is encoded in a Web Worker (gif/worker.js, gifenc, MIT).
   Nothing is uploaded.

   X limits (X Help Center, "How to post photos or GIFs on X": https://help.x.com/en/using-x/posting-gifs-and-pictures):
   animated GIFs up to 15 MB on the web and 5 MB in the mobile apps, one GIF per post, and a GIF only animates if it loops.
   The help page refuses automated fetches, so the figures were cross-checked against pages that quote it (Dec 2026). */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$, VER = "20261206-gif";
  var LIMIT_WEB = 15 * 1048576, LIMIT_MOBILE = 5 * 1048576;
  var MAX_SIDE = 960, MAX_IMG = 60, MAX_VID_S = 10, MIN_VID_S = 0.2, BUDGET = 220e6, MIN_DELAY = 20;

  var items = [], nextId = 1, mode = "images", vid = null, job = 0, gen = 0, timer = 0, vtimer = 0;
  var curWorker = null, resultUrl = null, resultBlob = null, resultName = "gif-maker.gif";

  var el = {
    img: $("st-file-img"), vidIn: $("st-file-vid"), example: $("st-example"), box: $("st-preview"), gif: $("st-gif"), ph: $("st-ph"),
    prog: $("st-prog"), dl: $("st-download"), sh: $("st-share"), replay: $("st-replay"), warn: $("st-warn"),
    sSize: $("st-s-size"), sDim: $("st-s-dim"), sFrames: $("st-s-frames"), sDur: $("st-s-dur"),
    list: $("st-frames"), empty: $("st-frames-empty"), delay: $("st-delay"), perframe: $("st-perframe"), bgc: $("st-bgc"),
    imagesBox: $("st-images-box"), videoBox: $("st-video-box"), video: $("st-video"),
    start: $("st-start"), end: $("st-end"), fps: $("st-fps"), cw: $("st-cw"), cwf: $("st-cw-f"),
    speed: $("st-speed"), cap: $("st-cap"), dither: $("st-dither")
  };

  function radio(name) { var r = document.querySelector('input[name="' + name + '"]:checked'); return r ? r.value : ""; }
  function setRadio(name, v) { var r = document.getElementById("st-" + name + "-" + v); if (r) r.checked = true; }
  function sec(v) { return (+v).toFixed(1) + " s"; }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

  /* ---------- range outputs ---------- */
  function out(id, text) { var o = $(id + "-o"); if (o) o.textContent = text; }
  function syncOutputs() {
    out("st-delay", el.delay.value + " ms"); out("st-speed", el.speed.value + "%");
    out("st-start", sec(el.start.value)); out("st-end", sec(el.end.value)); out("st-fps", el.fps.value + " fps");
  }

  /* ---------- sources ---------- */
  function toStored(img, w, h) {
    var k = Math.min(1, MAX_SIDE / Math.max(w, h)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    if (img.close) img.close();
    return c;
  }

  function addFiles(files) {
    var room = MAX_IMG - items.length;
    if (room <= 0) { S.say("You have " + MAX_IMG + " frames, the maximum. Remove one to add another."); return; }
    var use = files.slice(0, room);
    S.say("Reading " + use.length + " image" + (use.length > 1 ? "s" : "") + "…");
    Promise.all(use.map(function (f) {
      return S.decode(f).then(function (d) { return { canvas: toStored(d.image, d.width, d.height), name: f.name || "image" }; }).catch(function () { return null; });
    })).then(function (res) {
      var ok = res.filter(Boolean);
      ok.forEach(function (r) { items.push({ id: nextId++, canvas: r.canvas, name: r.name, delay: null, li: null }); });
      setMode("images"); renderList(); schedule();
      var msg = ok.length ? "Added " + ok.length + " image" + (ok.length > 1 ? "s" : "") + ". " + items.length + " frames in total." : "Could not read those files as images.";
      if (ok.length < files.length && ok.length) msg += " Some files were skipped (not readable, or over " + MAX_IMG + " frames).";
      S.say(msg);
    });
  }

  function exampleCanvas(i, n) {
    var c = document.createElement("canvas"); c.width = 800; c.height = 450;
    var x = c.getContext("2d"), t = i / (n - 1), W = 800, H = 450;
    var g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "rgb(" + Math.round(70 + 170 * (1 - Math.sin(t * Math.PI) * 0.6)) + "," + Math.round(120 + 70 * Math.sin(t * Math.PI)) + "," + Math.round(210 - 60 * (1 - Math.sin(t * Math.PI))) + ")");
    g.addColorStop(1, "rgb(255," + Math.round(190 + 40 * Math.sin(t * Math.PI)) + "," + Math.round(120 + 80 * Math.sin(t * Math.PI)) + ")");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    var sx = 90 + t * 620, sy = 330 - Math.sin(t * Math.PI) * 220;
    var glow = x.createRadialGradient(sx, sy, 10, sx, sy, 130);
    glow.addColorStop(0, "rgba(255,240,170,.9)"); glow.addColorStop(1, "rgba(255,240,170,0)");
    x.fillStyle = glow; x.fillRect(0, 0, W, H);
    x.fillStyle = "#fff3b0"; x.beginPath(); x.arc(sx, sy, 38, 0, 7); x.fill();
    x.fillStyle = "#2f5d50"; x.beginPath(); x.moveTo(0, 360); x.quadraticCurveTo(200, 270, 420, 350); x.quadraticCurveTo(600, 410, 800, 320); x.lineTo(800, H); x.lineTo(0, H); x.fill();
    x.fillStyle = "#1d3b34"; x.beginPath(); x.moveTo(0, 410); x.quadraticCurveTo(260, 340, 520, 405); x.quadraticCurveTo(680, 440, 800, 395); x.lineTo(800, H); x.lineTo(0, H); x.fill();
    return c;
  }

  function showExample() {
    clearItems();
    for (var i = 0; i < 8; i++) items.push({ id: nextId++, canvas: exampleCanvas(i, 8), name: "Example frame " + (i + 1), delay: null, li: null });
    el.delay.value = 250; el.speed.value = 100; setRadio("loop", "forever"); el.cap.value = "";
    setMode("images"); renderList(); syncOutputs(); schedule(60);
    S.say("Example loaded: 8 frames of a made-up sunrise.");
  }

  function clearItems() { items.forEach(function (it) { if (it.li) it.li.remove(); }); items = []; }

  /* ---------- frame list ---------- */
  function makeLi(it) {
    var li = document.createElement("li"); li.className = "gif-item"; li.dataset.id = it.id;
    li.innerHTML = '<div class="gif-row"><span class="gif-grip" aria-hidden="true" title="Drag to reorder">⋮⋮</span><canvas class="gif-thumb" width="64" height="48" aria-hidden="true"></canvas><span class="gif-name"></span></div>' +
      '<div class="gif-row gif-ctl"><label class="gif-delay" hidden>Delay <input type="number" min="20" max="10000" step="10" inputmode="numeric"> ms</label>' +
      '<button type="button" class="st-btn st-ghost gif-small gif-up">Up</button><button type="button" class="st-btn st-ghost gif-small gif-down">Down</button><button type="button" class="st-btn st-ghost gif-small gif-del">Remove</button></div>';
    var t = li.querySelector(".gif-thumb"), x = t.getContext("2d"), c = it.canvas;
    var k = Math.max(64 / c.width, 48 / c.height);
    x.drawImage(c, (64 - c.width * k) / 2, (48 - c.height * k) / 2, c.width * k, c.height * k);
    it.li = li; return li;
  }

  function renderList() {
    var per = el.perframe.checked;
    items.forEach(function (it, i) {
      var li = it.li || makeLi(it), n = i + 1;
      if (el.list.children[i] !== li) el.list.insertBefore(li, el.list.children[i] || null);
      li.querySelector(".gif-name").textContent = n + ". " + it.name;
      var up = li.querySelector(".gif-up"), dn = li.querySelector(".gif-down"), rm = li.querySelector(".gif-del");
      up.disabled = i === 0; dn.disabled = i === items.length - 1;
      up.setAttribute("aria-label", "Move frame " + n + " up"); dn.setAttribute("aria-label", "Move frame " + n + " down");
      rm.setAttribute("aria-label", "Remove frame " + n + " (" + it.name + ")");
      var dl = li.querySelector(".gif-delay"); dl.hidden = !per;
      var inp = dl.querySelector("input"); inp.setAttribute("aria-label", "Delay for frame " + n + " in milliseconds");
      if (per && document.activeElement !== inp) inp.value = it.delay != null ? it.delay : el.delay.value;
    });
    el.empty.hidden = items.length > 0;
  }

  function idx(li) { var id = +li.dataset.id; for (var i = 0; i < items.length; i++) if (items[i].id === id) return i; return -1; }

  function move(i, d) {
    var j = i + d; if (j < 0 || j >= items.length) return;
    var a = items[i]; items[i] = items[j]; items[j] = a;
    renderList();
    var li = items[j].li, btn = li.querySelector(d < 0 ? ".gif-up" : ".gif-down");
    if (btn.disabled) btn = li.querySelector(d < 0 ? ".gif-down" : ".gif-up");
    btn.focus();
    S.say("Frame moved to position " + (j + 1) + " of " + items.length + ".");
    schedule();
  }

  function removeAt(i) {
    var it = items.splice(i, 1)[0]; it.li.remove();
    renderList();
    var nxt = items[i] || items[i - 1];
    if (nxt) nxt.li.querySelector(".gif-del").focus(); else el.empty.focus();
    S.say("Frame removed. " + items.length + " frame" + (items.length === 1 ? "" : "s") + " left.");
    schedule();
  }

  el.list.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    var li = b.closest(".gif-item"), i = idx(li);
    if (b.classList.contains("gif-up")) move(i, -1);
    else if (b.classList.contains("gif-down")) move(i, 1);
    else if (b.classList.contains("gif-del")) removeAt(i);
  });
  el.list.addEventListener("input", function (e) {
    if (e.target.tagName !== "INPUT") return;
    var i = idx(e.target.closest(".gif-item")), v = parseInt(e.target.value, 10);
    if (i >= 0 && v >= MIN_DELAY) { items[i].delay = Math.min(10000, v); schedule(); }
  });

  /* Pointer drag on the grip: works with mouse and touch. Up/Down buttons are the keyboard route. */
  var drag = null;
  el.list.addEventListener("pointerdown", function (e) {
    var g = e.target.closest(".gif-grip"); if (!g) return;
    var li = g.closest(".gif-item"); drag = li; li.classList.add("is-drag");
    try { g.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
    e.preventDefault();
  });
  el.list.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var over = document.elementFromPoint(e.clientX, e.clientY), li = over && over.closest ? over.closest(".gif-item") : null;
    if (!li || li === drag || !el.list.contains(li)) return;
    var a = idx(drag), b = idx(li), r = li.getBoundingClientRect();
    if ((b > a && e.clientY < r.top + r.height / 2) || (b < a && e.clientY > r.top + r.height / 2)) return;
    var it = items.splice(a, 1)[0]; items.splice(b, 0, it); renderList();
  });
  function endDrag() {
    if (!drag) return;
    var i = idx(drag); drag.classList.remove("is-drag"); drag = null;
    S.say("Frame is now number " + (i + 1) + " of " + items.length + ".");
    schedule();
  }
  el.list.addEventListener("pointerup", endDrag);
  el.list.addEventListener("pointercancel", endDrag);

  /* ---------- video ---------- */
  function loadVideo(file) {
    if (vid && vid.url) URL.revokeObjectURL(vid.url);
    closeVideoFrames();
    var url = URL.createObjectURL(file);
    vid = { url: url, name: file.name || "video", dur: 0, frames: [], delay: 100, key: "" };
    S.say("Reading the video…");
    el.video.onloadedmetadata = function () {
      var d = el.video.duration;
      if (!isFinite(d) || d <= 0 || !el.video.videoWidth) { S.say("This browser cannot read that video. Try an MP4 (H.264) or WebM clip."); vid = null; return; }
      vid.dur = d;
      var max = Math.floor(d * 10) / 10;
      el.start.max = el.end.max = max; el.start.value = 0; el.end.value = Math.min(max, 5);
      syncOutputs(); setMode("video");
      S.say("Video loaded, " + d.toFixed(1) + " seconds. Choose the start and end, then wait for the preview.");
      extract();
    };
    el.video.onerror = function () { S.say("This browser cannot play that video. Try an MP4 (H.264) or WebM clip."); };
    el.video.src = url; el.video.load();
  }

  function closeVideoFrames() { if (vid) { vid.frames.forEach(function (f) { if (f.close) f.close(); }); vid.frames = []; } }

  function waitSeek(v, t) {
    return new Promise(function (resolve) {
      if (Math.abs(v.currentTime - t) < 0.001 && v.readyState >= 2) { resolve(); return; }
      var done = false;
      function fin() { if (!done) { done = true; v.removeEventListener("seeked", fin); resolve(); } }
      v.addEventListener("seeked", fin); setTimeout(fin, 4000);
      v.currentTime = t;
    });
  }

  async function extract() {
    if (!vid) return;
    var my = ++gen, v = el.video, s = +el.start.value, e = +el.end.value, fps = +el.fps.value;
    var len = Math.max(MIN_VID_S, e - s), n = Math.max(2, Math.round(len * fps));
    var vw = v.videoWidth, vh = v.videoHeight, k = Math.min(1, MAX_SIDE / Math.max(vw, vh));
    var w = Math.round(vw * k), h = Math.round(vh * k), cap = Math.max(2, Math.floor(BUDGET / (w * h * 4)));
    var trimmed = n > cap; if (trimmed) n = cap;
    closeVideoFrames(); v.pause();
    var c = document.createElement("canvas"); c.width = w; c.height = h; var x = c.getContext("2d"), frames = [];
    showProgress(0);
    for (var i = 0; i < n; i++) {
      await waitSeek(v, Math.min(vid.dur - 0.01, s + i * len / n));
      if (my !== gen) { frames.forEach(function (f) { if (f.close) f.close(); }); return; }
      x.drawImage(v, 0, 0, w, h);
      frames.push(window.createImageBitmap ? await createImageBitmap(c) : cloneCanvas(c));
      showProgress(Math.round((i + 1) / n * 40), "Reading frames " + (i + 1) + " of " + n);
    }
    if (my !== gen) { frames.forEach(function (f) { if (f.close) f.close(); }); return; }
    vid.frames = frames; vid.delay = len * 1000 / n; hideProgress();
    if (trimmed) S.say("To keep memory low only " + n + " frames are used, so the clip plays at " + (n / len).toFixed(1) + " fps. Use a shorter range for more.");
    schedule(0);
  }
  function cloneCanvas(c) { var d = document.createElement("canvas"); d.width = c.width; d.height = c.height; d.getContext("2d").drawImage(c, 0, 0); return d; }

  function onVideoRange(which) {
    var s = +el.start.value, e = +el.end.value;
    if (which === "start") { if (e - s > MAX_VID_S) e = s + MAX_VID_S; if (e - s < MIN_VID_S) e = Math.min(+el.end.max, s + MIN_VID_S); if (e - s < MIN_VID_S) s = e - MIN_VID_S; }
    else { if (e - s > MAX_VID_S) s = e - MAX_VID_S; if (e - s < MIN_VID_S) s = Math.max(0, e - MIN_VID_S); if (e - s < MIN_VID_S) e = s + MIN_VID_S; }
    el.start.value = s; el.end.value = e; syncOutputs();
    clearTimeout(vtimer); vtimer = setTimeout(extract, 450);
  }

  /* ---------- rendering frames at output size ---------- */
  function sources() {
    var sp = (+el.speed.value) / 100;
    if (mode === "images") {
      if (!items.length) return null;
      var per = el.perframe.checked, g = +el.delay.value;
      return { frames: items.map(function (i) { return i.canvas; }), delays: items.map(function (i) { return Math.max(MIN_DELAY, Math.round((per && i.delay != null ? i.delay : g) / sp)); }) };
    }
    if (!vid || !vid.frames.length) return null;
    var d = Math.max(MIN_DELAY, Math.round(vid.delay / sp));
    return { frames: vid.frames, delays: vid.frames.map(function () { return d; }) };
  }

  function outWidth(first) {
    var v = radio("width"), w = v === "custom" ? parseInt(el.cw.value, 10) || 560 : parseInt(v, 10);
    return Math.max(64, Math.min(960, w, first.width));
  }

  function wrap(x, text, maxW) {
    var words = text.split(/\s+/), lines = [], cur = "";
    words.forEach(function (w) { var t = cur ? cur + " " + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
    if (cur) lines.push(cur); return lines;
  }

  function makeRenderer(W, H) {
    var c = document.createElement("canvas"); c.width = W; c.height = H;
    var x = c.getContext("2d", { willReadFrequently: true }), fit = radio("fit"), bg = el.bgc.value, cap = el.cap.value.trim(), top = radio("cappos") === "top";
    var fs = Math.max(14, Math.round(W * 0.075)), lines = [];
    if (cap) { x.font = "800 " + fs + 'px "Arial Black", Arial, system-ui, sans-serif'; lines = wrap(x, cap, W * 0.92); }
    return function (src) {
      var sw = src.width, sh = src.height;
      x.fillStyle = mode === "images" && fit === "fit" ? bg : "#fff"; x.fillRect(0, 0, W, H);
      var k = mode === "images" && fit === "fit" ? Math.min(W / sw, H / sh) : Math.max(W / sw, H / sh);
      x.imageSmoothingQuality = "high";
      x.drawImage(src, (W - sw * k) / 2, (H - sh * k) / 2, sw * k, sh * k);
      if (lines.length) {
        x.font = "800 " + fs + 'px "Arial Black", Arial, system-ui, sans-serif'; x.textAlign = "center"; x.textBaseline = "alphabetic";
        x.lineJoin = "round"; x.lineWidth = Math.max(3, fs * 0.16); x.strokeStyle = "#000"; x.fillStyle = "#fff";
        var lh = fs * 1.12, y0 = top ? fs * 1.0 : H - fs * 0.35 - (lines.length - 1) * lh;
        lines.forEach(function (l, i) { var y = y0 + i * lh; x.strokeText(l, W / 2, y); x.fillText(l, W / 2, y); });
      }
      return x.getImageData(0, 0, W, H);
    };
  }

  /* ---------- encode ---------- */
  function showProgress(p, msg) { el.prog.hidden = false; el.prog.value = p; if (msg) el.ph.textContent = ""; }
  function hideProgress() { el.prog.hidden = true; }

  function viaWorker(src, o, my) {
    return new Promise(function (resolve, reject) {
      var w;
      try { w = new Worker("/gif/worker.js?v=" + VER, { type: "module" }); } catch (e) { reject(e); return; }
      curWorker = w;
      w.onerror = function () { reject(new Error("worker")); };
      w.onmessage = function (ev) {
        var m = ev.data; if (my !== job) return;
        if (m.type === "progress") showProgress(50 + Math.round(m.done / m.total * 50));
        else if (m.type === "done") resolve(m.bytes);
        else if (m.type === "error") reject(new Error(m.message));
      };
      w.postMessage({ type: "start", width: o.W, height: o.H, colors: o.colors, dither: o.dither, repeat: o.repeat });
      (async function () {
        var render = makeRenderer(o.W, o.H);
        for (var i = 0; i < src.frames.length; i++) {
          if (my !== job) return;
          var d = render(src.frames[i]), buf = d.data.buffer;
          w.postMessage({ type: "frame", buf: buf, delay: src.delays[i] }, [buf]);
          showProgress(Math.round((i + 1) / src.frames.length * 50));
          if (i % 3 === 2) await tick();
        }
        if (my === job) w.postMessage({ type: "end" });
      })().catch(reject);
    });
  }

  function viaMain(src, o, my) {
    return import("/gif/encode.js?v=" + VER).then(async function (mod) {
      var render = makeRenderer(o.W, o.H), frames = [];
      for (var i = 0; i < src.frames.length; i++) {
        if (my !== job) return null;
        frames.push({ data: render(src.frames[i]).data, delay: src.delays[i] });
        showProgress(Math.round((i + 1) / src.frames.length * 50));
        if (i % 3 === 2) await tick();
      }
      return mod.encodeGif(frames, o, function (d, t) { if (my === job) showProgress(50 + Math.round(d / t * 50)); }, tick);
    });
  }

  function setPreviewShape(W, H) {
    el.box.style.aspectRatio = W + " / " + H;
    el.box.style.maxWidth = "min(100%, " + Math.max(40, Math.round(70 * W / H)) + "vh)";
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(encode, ms == null ? 350 : ms);
  }

  async function encode() {
    var src = sources(), my = ++job;
    if (curWorker) { curWorker.terminate(); curWorker = null; }
    if (!src) { noResult(); return; }
    var first = src.frames[0], W = outWidth(first), H = Math.max(16, Math.round(W * first.height / first.width));
    setPreviewShape(W, H);
    var o = { W: W, H: H, width: W, height: H, colors: parseInt(radio("colors"), 10), dither: el.dither.checked, repeat: radio("loop") === "once" ? -1 : 0 };
    showProgress(0); el.dl.disabled = true; el.replay.disabled = true; if (el.sh) el.sh.disabled = true;
    var bytes = null;
    try { bytes = await viaWorker(src, o, my); }
    catch (e) {
      if (my !== job) return;
      if (curWorker) { curWorker.terminate(); curWorker = null; }
      try { bytes = await viaMain(src, o, my); } catch (e2) { bytes = null; }
    }
    if (my !== job) return;
    if (curWorker) { curWorker.terminate(); curWorker = null; }
    hideProgress();
    if (!bytes) { S.say("Could not make the GIF. Try fewer frames or a smaller width."); return; }
    done(new Blob([bytes], { type: "image/gif" }), o, src);
  }

  function noResult() {
    hideProgress(); el.gif.hidden = true; el.ph.hidden = false;
    el.ph.textContent = mode === "video" ? "Open a video clip to start." : "Show the example or add images to start.";
    el.dl.disabled = true; el.replay.disabled = true; if (el.sh) el.sh.disabled = true;
    ["sSize", "sDim", "sFrames", "sDur"].forEach(function (k) { el[k].textContent = "–"; });
    el.warn.textContent = ""; el.warn.className = "gif-warn"; resultBlob = null;
  }

  function done(blob, o, src) {
    var old = resultUrl; resultBlob = blob; resultUrl = URL.createObjectURL(blob);
    el.gif.onload = function () { if (old) URL.revokeObjectURL(old); };
    el.gif.src = resultUrl; el.gif.hidden = false; el.ph.hidden = true;
    var total = src.delays.reduce(function (a, b) { return a + b; }, 0) / 1000;
    el.sSize.textContent = S.fmtBytes(blob.size); el.sDim.textContent = o.W + " × " + o.H + " px";
    el.sFrames.textContent = String(src.frames.length); el.sDur.textContent = total.toFixed(1) + " s";
    resultName = "gif-maker-" + o.W + "x" + o.H + ".gif";
    el.dl.disabled = false; el.replay.disabled = false; if (el.sh) el.sh.disabled = false;
    var msgs = [], bad = false;
    if (blob.size > LIMIT_WEB) { bad = true; msgs.push("This GIF is " + S.fmtBytes(blob.size) + ". X accepts GIFs up to 15 MB on the web, so it is too big. Use a smaller width, fewer colours, fewer frames or a shorter clip."); }
    else if (blob.size > LIMIT_MOBILE) msgs.push("This GIF is over 5 MB. X accepts 15 MB on the web but only 5 MB in its mobile apps.");
    if (o.repeat === -1) msgs.push("It plays once. X shows a GIF that does not loop as a still image.");
    if (src.frames.length < 2) msgs.push("Add at least two frames to make it move.");
    el.warn.textContent = msgs.join(" "); el.warn.className = "gif-warn" + (bad ? " is-bad" : "");
    S.say("GIF ready: " + S.fmtBytes(blob.size) + ", " + o.W + " by " + o.H + " pixels, " + src.frames.length + " frames." + (bad ? " Warning: over the 15 MB limit of X." : ""));
  }

  /* ---------- mode and wiring ---------- */
  function setMode(m) {
    mode = m; setRadio("mode", m);
    el.imagesBox.hidden = m !== "images"; el.videoBox.hidden = m !== "video";
  }
  document.querySelectorAll('input[name="mode"]').forEach(function (r) {
    r.addEventListener("change", function () { setMode(r.value); schedule(0); });
  });
  document.querySelectorAll('input[name="width"]').forEach(function (r) {
    r.addEventListener("change", function () { el.cwf.hidden = radio("width") !== "custom"; schedule(); });
  });
  ["loop", "fit", "cappos", "colors"].forEach(function (n) {
    document.querySelectorAll('input[name="' + n + '"]').forEach(function (r) { r.addEventListener("change", function () { schedule(); }); });
  });
  [el.delay, el.speed].forEach(function (i) { i.addEventListener("input", function () { syncOutputs(); schedule(); }); });
  [el.cw, el.cap, el.bgc, el.dither].forEach(function (i) { i.addEventListener("input", function () { schedule(); }); });
  el.dither.addEventListener("change", function () { schedule(); });
  el.perframe.addEventListener("change", function () { renderList(); schedule(); });
  el.start.addEventListener("input", function () { onVideoRange("start"); });
  el.end.addEventListener("input", function () { onVideoRange("end"); });
  el.fps.addEventListener("input", function () { syncOutputs(); clearTimeout(vtimer); vtimer = setTimeout(extract, 450); });
  el.example.addEventListener("click", showExample);
  el.replay.addEventListener("click", function () { if (resultUrl) { el.gif.src = ""; el.gif.src = resultUrl; } });

  function takeFiles(list) {
    var files = Array.prototype.slice.call(list || []);
    var v = files.filter(function (f) { return /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm)$/i.test(f.name || ""); })[0];
    if (v) { loadVideo(v); return; }
    var imgs = files.filter(function (f) { return /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|heic|heif|avif|bmp)$/i.test(f.name || ""); });
    if (!imgs.length) { S.say("Those files are not images or a video. Try PNG, JPG, WebP, MP4 or WebM."); return; }
    addFiles(imgs);
  }
  el.img.addEventListener("change", function () { if (el.img.files.length) takeFiles(el.img.files); el.img.value = ""; });
  el.vidIn.addEventListener("change", function () { if (el.vidIn.files.length) takeFiles(el.vidIn.files); el.vidIn.value = ""; });
  ["dragenter", "dragover"].forEach(function (t) { el.box.addEventListener(t, function (e) { e.preventDefault(); el.box.classList.add("is-drop"); }); });
  ["dragleave", "drop"].forEach(function (t) { el.box.addEventListener(t, function () { el.box.classList.remove("is-drop"); }); });
  el.box.addEventListener("drop", function (e) { e.preventDefault(); if (e.dataTransfer) takeFiles(e.dataTransfer.files); });
  document.addEventListener("dragover", function (e) { e.preventDefault(); });
  document.addEventListener("drop", function (e) { e.preventDefault(); });
  document.addEventListener("paste", function (e) {
    var t = e.target; if (t && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && /text|search|url|number/.test(t.type)))) return;
    var f = (e.clipboardData && e.clipboardData.files) || []; if (f.length) { e.preventDefault(); takeFiles(f); }
  });

  S.wireExport({ download: el.dl, share: el.sh, make: function () { return resultBlob ? { blob: resultBlob, name: resultName } : null; } });

  el.list.textContent = ""; /* drop the server-rendered copy of the example list; the script builds the real one */
  syncOutputs(); renderList(); noResult();
  window.__gif = { get blob() { return resultBlob; }, get items() { return items; } };
  if (!/[?&]noexample/.test(location.search)) showExample();
})();
