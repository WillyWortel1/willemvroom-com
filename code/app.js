/* Code Card: code as a highlighted image. Tokens come from the vendored Prism (MIT, vendor/prism.js) and are drawn on a
   canvas here. The frame is a plain, neutral window with a title. Runs in the browser; your code is not uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$, P = window.Prism;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var code = $("st-code"), lang = $("st-lang"), title = $("st-title"), pad = $("st-pad"), fsz = $("st-fs"), frame = $("st-frame"), nums = $("st-nums"), solid = $("st-solid");
  var SCALE = 2, MAX_LINES = 120, WRAP = 100;
  var MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", "DejaVu Sans Mono", monospace';
  var EXAMPLE = {
    code: '// Count words in a text, most used first\nfunction topWords(text, n = 5) {\n  const counts = new Map();\n  for (const word of text.toLowerCase().match(/[a-z\']+/g) ?? []) {\n    counts.set(word, (counts.get(word) || 0) + 1);\n  }\n  return [...counts]\n    .sort((a, b) => b[1] - a[1])\n    .slice(0, n);\n}\n\nconsole.log(topWords("Build small tools. Use them. Share them.", 3));',
    lang: "javascript", title: "hello.js"
  };
  var THEMES = {
    night: { bg: "#16181d", bar: "#1f2229", fg: "#e6e6e6", muted: "#6b7280", comment: "#7f8794", keyword: "#ff7a90", string: "#a5e075", number: "#ffb86b", fn: "#7cc4ff", op: "#c9d1d9", punct: "#9aa4b2", cls: "#f6d365", prop: "#9cdcfe", tag: "#ff7a90", attr: "#ffb86b" },
    paper: { bg: "#fbfaf7", bar: "#efece4", fg: "#24292f", muted: "#8c8c8c", comment: "#8a8f98", keyword: "#c0264a", string: "#2b7a3d", number: "#b35900", fn: "#1f5fbf", op: "#24292f", punct: "#57606a", cls: "#8250df", prop: "#0b6b8a", tag: "#c0264a", attr: "#b35900" },
    ocean: { bg: "#0f2233", bar: "#16304a", fg: "#e0f0ff", muted: "#6c8aa6", comment: "#6c8aa6", keyword: "#5ad1ff", string: "#9be7a8", number: "#ffcf70", fn: "#ffd36e", op: "#cfe6ff", punct: "#8fb3d1", cls: "#ff9f7a", prop: "#a8d8ff", tag: "#5ad1ff", attr: "#ffcf70" },
    forest: { bg: "#17221b", bar: "#1f2e24", fg: "#e4efe6", muted: "#6f8a77", comment: "#6f8a77", keyword: "#e5b567", string: "#b5e08c", number: "#f29e74", fn: "#8fd3c1", op: "#d6e5d8", punct: "#98b09f", cls: "#f2d479", prop: "#a9d7b6", tag: "#e5b567", attr: "#f29e74" },
    contrast: { bg: "#000000", bar: "#111111", fg: "#ffffff", muted: "#a0a0a0", comment: "#b0b0b0", keyword: "#ffd700", string: "#7dff7d", number: "#ff9cff", fn: "#6fd8ff", op: "#ffffff", punct: "#dddddd", cls: "#ffb347", prop: "#9fe0ff", tag: "#ffd700", attr: "#ff9cff" }
  };
  var GRAD = {
    sunset: ["#ff7a59", "#ff3d77", "#7b2ff7"], ocean: ["#00c6ff", "#0072ff", "#1e2a78"], mint: ["#d4fc79", "#96e6a1", "#2bb3a3"],
    grape: ["#f093fb", "#a26bfa", "#4b2bd6"], ink: ["#2b2b33", "#111114", "#000000"], paper: ["#fdfbf7", "#f1ede4", "#e4dfd3"]
  };
  var MAP = {
    comment: "comment", prolog: "comment", doctype: "comment", cdata: "comment",
    keyword: "keyword", important: "keyword", atrule: "keyword", rule: "keyword", "control-flow": "keyword", module: "keyword",
    string: "string", char: "string", "template-string": "string", url: "string", regex: "string", "attr-value": "attr", inserted: "string",
    number: "number", boolean: "number", constant: "number", symbol: "number", entity: "number", deleted: "keyword",
    "function": "fn", "function-variable": "fn", method: "fn", builtin: "fn",
    operator: "op", punctuation: "punct", "class-name": "cls", namespace: "cls", selector: "cls",
    property: "prop", variable: "prop", parameter: "prop", key: "prop", tag: "tag", "attr-name": "attr", title: "keyword", bold: "keyword", italic: "string"
  };
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }
  function kindOf(tok) {
    var types = [tok.type].concat(tok.alias ? [].concat(tok.alias) : []);
    for (var i = 0; i < types.length; i++) if (MAP[types[i]]) return MAP[types[i]];
    return null;
  }
  /* flatten Prism tokens into [{t, k}] pieces, inner types win over outer ones */
  function flat(stream, outer, out) {
    stream.forEach(function (tok) {
      if (typeof tok === "string") { out.push({ t: tok, k: outer }); return; }
      var k = kindOf(tok) || outer;
      if (typeof tok.content === "string") out.push({ t: tok.content, k: k });
      else flat([].concat(tok.content), k, out);
    });
    return out;
  }
  function lines() {
    var src = code.value.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").replace(/\s+$/, "");
    var g = lang.value !== "plain" && P && P.languages[lang.value];
    var pieces = g ? flat(P.tokenize(src, g), null, []) : [{ t: src, k: null }];
    var out = [[]], col = 0, nums = [1], n = 1;
    pieces.forEach(function (p) {
      var parts = p.t.split("\n");
      parts.forEach(function (part, i) {
        if (i > 0) { out.push([]); nums.push(++n); col = 0; }
        while (part.length) {
          var room = WRAP - col;
          if (room <= 0) { out.push([]); nums.push(0); col = 0; room = WRAP; }
          var chunk = part.slice(0, room); out[out.length - 1].push({ t: chunk, k: p.k }); col += chunk.length; part = part.slice(room);
        }
      });
    });
    var cut = out.length > MAX_LINES;
    return { rows: out.slice(0, MAX_LINES), nums: nums.slice(0, MAX_LINES), cut: cut, lineCount: n };
  }
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function layout(c) {
    var L = lines(), fs = +fsz.value, lh = Math.round(fs * 1.55);
    c.font = "500 " + fs + "px " + MONO;
    var cw = c.measureText("M").width, maxCols = 0;
    L.rows.forEach(function (r) { var n = 0; r.forEach(function (p) { n += p.t.length; }); maxCols = Math.max(maxCols, n); });
    var gut = nums.checked ? Math.ceil((String(L.lineCount).length + 2) * cw) : 0;
    var ipx = Math.round(fs * 1.4), bar = frame.checked ? Math.round(fs * 2.4) : 0;
    var cardW = Math.max(Math.round(fs * 26), Math.ceil(ipx * 2 + gut + maxCols * cw));
    var cardH = bar + ipx * 2 + L.rows.length * lh - (lh - fs * 1.2);
    var p = +pad.value;
    return { L: L, fs: fs, lh: lh, cw: cw, gut: gut, ipx: ipx, bar: bar, cardW: cardW, cardH: Math.ceil(cardH), p: p, W: cardW + 2 * p, H: Math.ceil(cardH) + 2 * p };
  }
  /* The drop shadow is drawn at a quarter of the size and scaled up: a big canvas blur is slow, and a shadow is soft anyway.
     The shape itself sits off the canvas, so only its shadow lands on it. */
  function shadow(m, r) {
    var q = SCALE / 4, s = document.createElement("canvas"), off = m.W + 50;
    s.width = Math.max(1, Math.ceil(m.W * q)); s.height = Math.max(1, Math.ceil(m.H * q));
    var c = s.getContext("2d"); c.scale(q, q);
    c.shadowColor = "rgba(0,0,0,.35)"; c.shadowBlur = 40 / 4; c.shadowOffsetX = off * q; c.shadowOffsetY = 16 / 4;
    rr(c, m.p - off, m.p, m.cardW, m.cardH, r); c.fillStyle = "#000"; c.fill();
    return s;
  }
  function paint(c, m) {
    var th = THEMES[val("theme")], b = val("bg");
    c.save(); c.scale(SCALE, SCALE);
    if (m.p > 0) {
      if (b === "solid") c.fillStyle = solid.value;
      else { var g = c.createLinearGradient(0, 0, m.W, m.H), s = GRAD[b]; g.addColorStop(0, s[0]); g.addColorStop(.55, s[1]); g.addColorStop(1, s[2]); c.fillStyle = g; }
      c.fillRect(0, 0, m.W, m.H);
    }
    var x = m.p, y = m.p, r = m.p > 0 ? 14 : 0;
    if (m.p > 0) c.drawImage(shadow(m, r), 0, 0, m.W, m.H);
    c.save(); rr(c, x, y, m.cardW, m.cardH, r); c.clip(); c.fillStyle = th.bg; c.fillRect(x, y, m.cardW, m.cardH);
    if (m.bar) {
      c.fillStyle = th.bar; c.fillRect(x, y, m.cardW, m.bar);
      c.fillStyle = th.muted; c.font = "500 " + Math.round(m.fs * .85) + "px system-ui, -apple-system, Segoe UI, sans-serif";
      c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(title.value.trim().slice(0, 40), x + m.cardW / 2, y + m.bar / 2 + 1); c.textAlign = "left";
    }
    c.font = "500 " + m.fs + "px " + MONO; c.textBaseline = "alphabetic";
    var top = y + m.bar + m.ipx + m.fs;
    m.L.rows.forEach(function (row, i) {
      var ly = top + i * m.lh, lx = x + m.ipx;
      if (m.gut) { c.fillStyle = th.muted; c.textAlign = "right"; if (m.L.nums[i]) c.fillText(String(m.L.nums[i]), lx + m.gut - m.cw * 1.5, ly); c.textAlign = "left"; }
      lx += m.gut;
      row.forEach(function (p) { c.fillStyle = p.k ? th[p.k] : th.fg; c.fillText(p.t, lx, ly); lx += p.t.length * m.cw; });
    });
    c.restore(); c.restore();
  }
  function draw() {
    $("st-pad-o").textContent = pad.value + " px"; $("st-fs-o").textContent = fsz.value + " px";
    $("st-solid-f").hidden = val("bg") !== "solid";
    var m = layout(ctx), W = Math.ceil(m.W * SCALE), H = Math.ceil(m.H * SCALE);
    if (canvas.width !== W) canvas.width = W; if (canvas.height !== H) canvas.height = H;
    ctx.clearRect(0, 0, W, H); paint(ctx, m);
    var ok = code.value.trim().length > 0; $("st-download").disabled = !ok; $("st-share").disabled = !ok;
    return m;
  }
  var t = 0;
  function soon() { clearTimeout(t); t = setTimeout(function () { var m = draw(); if (m.L.cut) S.say("Only the first " + MAX_LINES + " lines are shown."); }, 60); }
  [code, title, pad, fsz, solid].forEach(function (el) { el.addEventListener("input", soon); });
  [lang, frame, nums].forEach(function (el) { el.addEventListener("change", function () { draw(); }); });
  document.querySelectorAll('input[name="theme"],input[name="bg"]').forEach(function (r) { r.addEventListener("change", function () { draw(); S.say(r.nextElementSibling.textContent + " selected."); }); });
  var EXT = { javascript: "js", typescript: "ts", python: "py", markup: "html", css: "css", json: "json", bash: "sh", sql: "sql", go: "go", rust: "rs", java: "java", c: "c", cpp: "cpp", csharp: "cs", php: "php", ruby: "rb", swift: "swift", kotlin: "kt", yaml: "yml", markdown: "md", plain: "txt" };
  lang.addEventListener("change", function () {
    if (/^[\w-]+\.\w+$/.test(title.value)) { title.value = title.value.replace(/\.\w+$/, "." + EXT[lang.value]); draw(); }
    S.say(lang.options[lang.selectedIndex].textContent + " selected.");
  });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!code.value.trim()) return null;
      var out = document.createElement("canvas"), oc = out.getContext("2d"), m = layout(oc);
      out.width = Math.ceil(m.W * SCALE); out.height = Math.ceil(m.H * SCALE); paint(oc, m);
      var n = (title.value.trim() || "code").replace(/[^\w.-]+/g, "-").replace(/\.\w+$/, "").slice(0, 40) || "code";
      return S.toBlob(out, "image/png").then(function (b) { return { blob: b, name: n + "-code.png" }; });
    }
  });
  function example() { code.value = EXAMPLE.code; lang.value = EXAMPLE.lang; title.value = EXAMPLE.title; draw(); }
  $("st-example").addEventListener("click", function () { example(); S.say("Example restored."); });
  /* draw once, after the web fonts are ready, instead of twice */
  code.value = EXAMPLE.code; lang.value = EXAMPLE.lang; title.value = EXAMPLE.title;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw); else draw();
})();
