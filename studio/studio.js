/* Image Studio: shared helpers. Everything runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var MAX_SIDE = 8192, MAX_PIXELS = 40e6;
  var statusEl = null, statusTimer = 0;

  function $(id) { return document.getElementById(id); }

  function say(msg) {
    statusEl = statusEl || $("st-status");
    if (!statusEl) return;
    clearTimeout(statusTimer);
    statusEl.textContent = "";
    statusTimer = setTimeout(function () { statusEl.textContent = msg; }, 30);
  }

  function fmtBytes(n) {
    if (n == null || !isFinite(n)) return "–";
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + " KB";
    return (n / 1048576).toFixed(2) + " MB";
  }

  /* Decode a Blob/File to an ImageBitmap (or canvas), honouring EXIF orientation, capped in size. */
  function decode(blob) {
    var p;
    if (window.createImageBitmap) {
      p = createImageBitmap(blob, { imageOrientation: "from-image" }).catch(function () { return viaImg(blob); });
    } else {
      p = viaImg(blob);
    }
    return p.then(function (img) {
      var w = img.width, h = img.height;
      if (!w || !h) throw new Error("empty");
      var k = Math.min(1, MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_PIXELS / (w * h)));
      if (k >= 1) return { image: img, width: w, height: h, scaled: false };
      var c = document.createElement("canvas");
      c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      if (img.close) img.close();
      return { image: c, width: c.width, height: c.height, scaled: true };
    });
  }

  function viaImg(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { URL.revokeObjectURL(url); resolve(im); };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error("decode")); };
      im.src = url;
    });
  }

  function isImage(file) {
    return file && (/^image\//.test(file.type) || /\.(png|jpe?g|webp|gif|heic|heif|avif|bmp)$/i.test(file.name || ""));
  }

  /* Wire file inputs, drag-and-drop and paste. onFiles receives an array of image Files. */
  function wireInput(opts) {
    var zone = opts.zone, inputs = opts.inputs || [], onFiles = opts.onFiles, multi = !!opts.multiple;
    function take(list) {
      var files = Array.prototype.filter.call(list || [], isImage);
      if (!files.length) { say("That file is not an image. Try PNG, JPG, WebP or GIF."); return; }
      onFiles(multi ? files.slice(0, opts.max || 4) : [files[0]]);
    }
    inputs.forEach(function (inp) {
      if (!inp) return;
      inp.addEventListener("change", function () { if (inp.files && inp.files.length) take(inp.files); inp.value = ""; });
    });
    if (zone) {
      ["dragenter", "dragover"].forEach(function (t) {
        zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.add("is-drop"); });
      });
      ["dragleave", "drop"].forEach(function (t) {
        zone.addEventListener(t, function () { zone.classList.remove("is-drop"); });
      });
      zone.addEventListener("drop", function (e) { e.preventDefault(); if (e.dataTransfer) take(e.dataTransfer.files); });
      document.addEventListener("dragover", function (e) { e.preventDefault(); });
      document.addEventListener("drop", function (e) { e.preventDefault(); if (e.dataTransfer && !zone.contains(e.target)) take(e.dataTransfer.files); });
    }
    document.addEventListener("paste", function (e) {
      var t = e.target;
      if (t && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && /text|search|url|number/.test(t.type)))) return;
      var items = (e.clipboardData && e.clipboardData.files) || [];
      if (items.length) { e.preventDefault(); take(items); }
    });
  }

  function fetchBlob(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error("fetch"); return r.blob(); });
  }

  function toBlob(canvas, type, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error("encode")); }, type || "image/png", quality);
    });
  }

  function extFor(type) { return type === "image/jpeg" ? "jpg" : type === "image/webp" ? "webp" : "png"; }

  function download(blob, name) {
    var url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function canShareFiles() {
    try {
      return !!(navigator.canShare && navigator.canShare({ files: [new File([new Blob(["x"], { type: "image/png" })], "x.png", { type: "image/png" })] }));
    } catch (e) { return false; }
  }

  function share(blob, name) {
    var f = new File([blob], name, { type: blob.type });
    return navigator.share({ files: [f] }).catch(function (e) { if (e && e.name !== "AbortError") throw e; });
  }

  function baseName(file, suffix) {
    var n = (file && file.name ? file.name.replace(/\.[^.]+$/, "") : "image").replace(/[^\w.-]+/g, "-").slice(0, 60) || "image";
    return n + (suffix || "");
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* Map a pointer event to canvas pixel coordinates. */
  function canvasPoint(canvas, e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height };
  }

  /* Hook up the Download / Share buttons to a function that returns {blob, name}. */
  function wireExport(opts) {
    var dl = opts.download, sh = opts.share, make = opts.make;
    if (sh && canShareFiles()) sh.hidden = false;
    function run(kind) {
      return Promise.resolve().then(make).then(function (out) {
        if (!out) return;
        if (kind === "share") return share(out.blob, out.name).then(function () { say("Shared " + out.name + "."); });
        download(out.blob, out.name);
        say("Downloaded " + out.name + " (" + fmtBytes(out.blob.size) + ").");
      }).catch(function () { say("Could not make the image. Try a smaller image."); });
    }
    if (dl) dl.addEventListener("click", function () { run("download"); });
    if (sh) sh.addEventListener("click", function () { run("share"); });
  }

  window.Studio = {
    $: $, say: say, fmtBytes: fmtBytes, decode: decode, wireInput: wireInput, fetchBlob: fetchBlob,
    toBlob: toBlob, extFor: extFor, download: download, share: share, canShareFiles: canShareFiles,
    baseName: baseName, clamp: clamp, canvasPoint: canvasPoint, wireExport: wireExport
  };
})();
