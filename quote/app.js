/* Quote Card: your own text as a clean image. No X logo, no badge. Runs in the browser. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var q = $("st-quote"), nm = $("st-name"), hd = $("st-handle"), custom = $("st-custom");
  var FONTS = {
    sans: 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    serif: 'Georgia, "Times New Roman", Times, serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
    rounded: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif'
  };
  var BGS = {
    paper: { fill: "#f6f3ec", fg: "#141414", mu: "#5b5b5b", ac: "#d62828" },
    ink: { fill: "#0f1115", fg: "#f5f5f5", mu: "#a1a1aa", ac: "#ff4d5a" },
    red: { fill: "#c81e2b", fg: "#ffffff", mu: "#ffd6d9", ac: "#ffffff" },
    ocean: { grad: ["#0f3d5e", "#1f7a8c"], fg: "#ffffff", mu: "#cde7ee", ac: "#9be7ff" },
    sunset: { grad: ["#ff7a59", "#7b2ff7"], fg: "#ffffff", mu: "#ffe3f0", ac: "#ffffff" }
  };
  var DEF = { q: q.value, n: nm.value, h: hd.value };
  function val(name) { return document.querySelector('input[name="' + name + '"]:checked').value; }

  function lum(hex) {
    var n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    return .2126 * r + .7152 * g + .0722 * b;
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

  function draw() {
    var wide = val("size") === "wide", W = wide ? 1200 : 1080, H = wide ? 675 : 1080;
    canvas.width = W; canvas.height = H;
    var key = val("bg"), bg = BGS[key];
    if (key === "custom") { var c = custom.value, light = lum(c) > .55; bg = { fill: c, fg: light ? "#111" : "#fff", mu: light ? "#444" : "rgba(255,255,255,.78)", ac: light ? "#111" : "#fff" }; }
    if (bg.grad) { var g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, bg.grad[0]); g.addColorStop(1, bg.grad[1]); ctx.fillStyle = g; }
    else ctx.fillStyle = bg.fill;
    ctx.fillRect(0, 0, W, H);
    var font = FONTS[val("font")], pad = Math.round(W * .09), maxW = W - pad * 2;
    var footH = Math.round(H * (wide ? .2 : .16)), top = pad + Math.round(H * (wide ? .1 : .09)), avail = H - top - footH - pad * .6;
    ctx.fillStyle = bg.ac; ctx.font = "700 " + Math.round(H * (wide ? .2 : .16)) + "px Georgia, serif"; ctx.textBaseline = "top";
    ctx.fillText("“", pad - 6, pad - H * .03);
    var text = (q.value || " ").trim().slice(0, 400), size = Math.round(H * (wide ? .095 : .075)), lines, lh;
    for (; size > 18; size -= 2) {
      ctx.font = "600 " + size + "px " + font; lh = size * 1.3; lines = wrap(text, maxW);
      if (lines.length * lh <= avail) break;
    }
    ctx.fillStyle = bg.fg; ctx.textBaseline = "alphabetic";
    var y = top + size; lines.forEach(function (l) { ctx.fillText(l, pad, y); y += lh; });
    var fy = H - pad - Math.round(H * .02), name = nm.value.trim(), handle = hd.value.trim();
    ctx.fillStyle = bg.ac; ctx.fillRect(pad, fy - Math.round(H * (wide ? .14 : .11)), Math.round(W * .06), Math.max(4, Math.round(H * .006)));
    var ns = Math.round(H * (wide ? .05 : .036));
    ctx.font = "700 " + ns + "px " + font; ctx.fillStyle = bg.fg;
    if (name) ctx.fillText(name.slice(0, 50), pad, fy - (handle ? ns * 1.15 : 0));
    ctx.font = "400 " + Math.round(ns * .85) + "px " + font; ctx.fillStyle = bg.mu;
    if (handle) ctx.fillText(handle.slice(0, 40), pad, fy);
    canvas.setAttribute("aria-label", "Preview of your quote card, " + W + " by " + H + " pixels: “" + text.slice(0, 120) + "”" + (name ? " — " + name : "") + (handle ? " " + handle : ""));
    $("st-custom-f").hidden = key !== "custom";
  }

  var t = 0;
  function later() { clearTimeout(t); t = setTimeout(draw, 60); }
  [q, nm, hd].forEach(function (el) { el.addEventListener("input", later); });
  custom.addEventListener("input", draw);
  document.querySelectorAll('input[name="font"],input[name="bg"],input[name="size"]').forEach(function (r) {
    r.addEventListener("change", function () { draw(); S.say(r.nextElementSibling.textContent + " selected."); });
  });
  $("st-example").addEventListener("click", function () {
    q.value = DEF.q; nm.value = DEF.n; hd.value = DEF.h; draw(); S.say("Example text restored.");
  });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      draw();
      return S.toBlob(canvas, "image/png").then(function (b) { return { blob: b, name: "quote-card-" + canvas.width + "x" + canvas.height + ".png" }; });
    }
  });
  $("st-download").disabled = false; $("st-share").disabled = false;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  draw();
})();
