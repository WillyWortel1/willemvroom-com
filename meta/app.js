/* Meta Out: reads EXIF/GPS from a photo and saves a clean copy. Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var barOn = $("st-bar-on"), bar = $("st-bar"), cur = null, gen = 0;

  /* ---- Minimal TIFF/EXIF reader (JPEG APP1, PNG eXIf, WebP EXIF) ---- */
  var NAMES = {
    ifd0: { 0x010F: "Camera make", 0x0110: "Camera model", 0x0131: "Software", 0x0132: "Date modified", 0x013B: "Artist", 0x8298: "Copyright", 0x013C: "Computer", 0x0112: "Orientation", 0x010E: "Description" },
    exif: { 0x9003: "Date taken", 0x9004: "Date digitized", 0x9011: "Time zone", 0xA433: "Lens make", 0xA434: "Lens", 0xA431: "Camera serial number", 0xA430: "Camera owner", 0x829A: "Exposure", 0x829D: "Aperture", 0x8827: "ISO", 0x920A: "Focal length", 0xA420: "Unique image ID" },
    gps: { 0x1D: "GPS date", 0x07: "GPS time", 0x11: "Direction" }
  };
  var KIND = { "Camera make": "device", "Camera model": "device", "Lens": "device", "Lens make": "device", "Camera serial number": "device", "Camera owner": "person", "Artist": "person", "Computer": "device", "Software": "device", "Date taken": "time", "Date digitized": "time", "Date modified": "time", "Time zone": "time", "GPS date": "time", "GPS time": "time" };

  function readTiff(dv, base) {
    var le = dv.getUint16(base) === 0x4949, out = { ifd0: {}, exif: {}, gps: {}, count: 0 };
    function u16(o) { return dv.getUint16(base + o, le); }
    function u32(o) { return dv.getUint32(base + o, le); }
    var SIZES = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
    function val(type, count, off) {
      var size = SIZES[type] || 1, total = size * count, p = total > 4 ? u32(off) : off, a = [], i;
      if (base + p + total > dv.byteLength) return null;
      if (type === 2) { var s = ""; for (i = 0; i < count; i++) { var c = dv.getUint8(base + p + i); if (!c) break; s += String.fromCharCode(c); } return s.trim(); }
      for (i = 0; i < Math.min(count, 16); i++) {
        var q = p + i * size;
        if (type === 3) a.push(u16(q)); else if (type === 4) a.push(u32(q)); else if (type === 9) a.push(dv.getInt32(base + q, le));
        else if (type === 5) { var d = u32(q + 4); a.push(d ? u32(q) / d : 0); }
        else if (type === 10) { var d2 = dv.getInt32(base + q + 4, le); a.push(d2 ? dv.getInt32(base + q, le) / d2 : 0); }
        else a.push(dv.getUint8(base + q));
      }
      return count === 1 ? a[0] : a;
    }
    function ifd(off, into, depth) {
      if (!off || base + off + 2 > dv.byteLength || depth > 3) return 0;
      var n = u16(off), next = 0;
      for (var i = 0; i < n; i++) {
        var e = off + 2 + i * 12; if (base + e + 12 > dv.byteLength) break;
        var tag = u16(e), type = u16(e + 2), count = u32(e + 4), v = val(type, count, e + 8);
        if (tag === 0x8769) ifd(v, out.exif, depth + 1);
        else if (tag === 0x8825) ifd(v, out.gps, depth + 1);
        else { into[tag] = v; out.count++; }
      }
      if (into === out.ifd0 && depth === 0) next = u32(off + 2 + n * 12);
      return next;
    }
    ifd(u32(4), out.ifd0, 0);
    return out;
  }

  function scan(buf) {
    var dv = new DataView(buf), res = { exif: null, xmp: false, icc: false, text: 0, type: "" };
    try {
      if (dv.getUint16(0) === 0xFFD8) {
        res.type = "JPEG";
        var o = 2;
        while (o + 4 < dv.byteLength) {
          var m = dv.getUint16(o), len = dv.getUint16(o + 2);
          if ((m & 0xFF00) !== 0xFF00 || m === 0xFFDA) break;
          if (m === 0xFFE1) {
            if (dv.getUint32(o + 4) === 0x45786966) res.exif = readTiff(dv, o + 10);
            else res.xmp = true;
          }
          if (m === 0xFFE2) res.icc = true;
          if (m === 0xFFFE) res.text++;
          o += 2 + len;
        }
      } else if (dv.getUint32(0) === 0x89504E47) {
        res.type = "PNG";
        var p = 8;
        while (p + 8 < dv.byteLength) {
          var l = dv.getUint32(p), t = String.fromCharCode(dv.getUint8(p + 4), dv.getUint8(p + 5), dv.getUint8(p + 6), dv.getUint8(p + 7));
          if (t === "eXIf") res.exif = readTiff(dv, p + 8);
          if (t === "tEXt" || t === "iTXt" || t === "zTXt") res.text++;
          if (t === "iCCP") res.icc = true;
          if (t === "IEND") break;
          p += 12 + l;
        }
      } else if (dv.getUint32(0) === 0x52494646 && dv.getUint32(8) === 0x57454250) {
        res.type = "WebP";
        var w = 12;
        while (w + 8 < dv.byteLength) {
          var id = String.fromCharCode(dv.getUint8(w), dv.getUint8(w + 1), dv.getUint8(w + 2), dv.getUint8(w + 3)), sz = dv.getUint32(w + 4, true);
          if (id === "EXIF") { var b = w + 8; if (dv.getUint32(b) === 0x45786966) b += 6; res.exif = readTiff(dv, b); }
          if (id === "XMP ") res.xmp = true;
          if (id === "ICCP") res.icc = true;
          w += 8 + sz + (sz & 1);
        }
      }
    } catch (e) { /* damaged or unusual file: show what we have */ }
    return res;
  }

  function gpsDeg(v, ref) {
    if (!Array.isArray(v) || v.length < 3) return null;
    var d = v[0] + v[1] / 60 + v[2] / 3600; return (ref === "S" || ref === "W") ? -d : d;
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function fmtVal(name, v) {
    if (v == null || v === "") return null;
    if (name === "Exposure" && typeof v === "number") return v >= 1 ? v + " s" : "1/" + Math.round(1 / v) + " s";
    if (name === "Aperture" && typeof v === "number") return "f/" + (Math.round(v * 10) / 10);
    if (name === "Focal length" && typeof v === "number") return Math.round(v) + " mm";
    if (name === "GPS time" && Array.isArray(v)) return v.map(function (n) { return String(Math.floor(n)).padStart(2, "0"); }).join(":") + " UTC";
    if (/^Date/.test(name) && typeof v === "string") return v.replace(/^(\d{4}):(\d\d):(\d\d)/, "$1-$2-$3");
    if (name === "Orientation") return { 1: "Normal", 3: "Rotated 180°", 6: "Rotated 90° right", 8: "Rotated 90° left" }[v] || String(v);
    if (Array.isArray(v)) return v.join(", ");
    return String(v);
  }

  function render(info, file, d) {
    var rows = [], flags = [], ex = info.exif;
    rows.push(["File", esc(file.name || "image") + " · " + (info.type || file.type || "image") + " · " + S.fmtBytes(file.size)]);
    rows.push(["Size", d.width + " × " + d.height + " px" + (d.scaled ? " (shown smaller)" : "")]);
    if (ex) {
      var lat = gpsDeg(ex.gps[2], ex.gps[1]), lon = gpsDeg(ex.gps[4], ex.gps[3]);
      if (lat != null && lon != null) {
        var alt = typeof ex.gps[6] === "number" ? ", " + Math.round(ex.gps[6]) + " m high" : "";
        rows.push(["Location", '<span class="st-flag">' + Math.abs(lat).toFixed(5) + "° " + (lat < 0 ? "S" : "N") + ", " + Math.abs(lon).toFixed(5) + "° " + (lon < 0 ? "W" : "E") + alt + "</span>"]);
        flags.push("location");
      }
      ["ifd0", "exif", "gps"].forEach(function (g) {
        Object.keys(NAMES[g]).forEach(function (k) {
          var name = NAMES[g][k], v = fmtVal(name, ex[g][k]);
          if (v == null || (name === "Orientation" && v === "Normal")) return;
          var kind = KIND[name], cls = kind ? ' class="st-flag"' : "";
          rows.push([name, "<span" + cls + ">" + esc(v) + "</span>"]);
          if (kind === "device" && flags.indexOf("device") < 0) flags.push("device");
          if (kind === "time" && flags.indexOf("time") < 0) flags.push("time");
          if (kind === "person" && flags.indexOf("name") < 0) flags.push("name");
        });
      });
      rows.push(["All EXIF tags", String(ex.count + Object.keys(ex.gps).length)]);
    }
    if (info.xmp) rows.push(["XMP data", '<span class="st-flag">Yes</span>']);
    if (info.text) rows.push(["Text notes", info.text + (info.text === 1 ? " note" : " notes")]);
    if (info.icc) rows.push(["Colour profile", "Yes (kept as sRGB in the copy)"]);
    $("st-meta").innerHTML = rows.map(function (r) { return "<tr><th scope=\"row\">" + r[0] + "</th><td>" + r[1] + "</td></tr>"; }).join("");
    var sum = $("st-summary");
    if (flags.length) { sum.innerHTML = '<span class="st-flag">Found: ' + flags.join(", ") + ".</span> The clean copy leaves all of it out."; }
    else if (ex || info.xmp) { sum.textContent = "Some metadata found, but no location, device or time. The clean copy leaves it out."; }
    else { sum.innerHTML = '<span class="st-ok">No EXIF metadata found in this file.</span> A clean copy is still a safe choice.'; }
    return flags;
  }

  function cropTop() { return barOn.checked && cur ? Math.min(+bar.value, Math.floor(cur.d.height / 2)) : 0; }

  function draw() {
    if (!cur) return;
    var d = cur.d; canvas.width = d.width; canvas.height = d.height;
    ctx.drawImage(d.image, 0, 0);
    var t = cropTop();
    if (t) {
      ctx.fillStyle = "rgba(214,40,40,.55)"; ctx.fillRect(0, 0, d.width, t);
      ctx.strokeStyle = "#ff2a3a"; ctx.lineWidth = Math.max(2, d.width / 300); ctx.setLineDash([12, 8]);
      ctx.beginPath(); ctx.moveTo(0, t); ctx.lineTo(d.width, t); ctx.stroke(); ctx.setLineDash([]);
    }
    $("st-bar-o").textContent = bar.value + " px";
    bar.disabled = !barOn.checked;
  }

  function open(file, isExample) {
    var my = ++gen;
    return Promise.all([file.arrayBuffer(), S.decode(file)]).then(function (r) {
      if (my !== gen) return;
      var info = scan(r[0]);
      cur = { file: file, d: r[1], info: info };
      bar.max = Math.floor(r[1].height / 2);
      var portrait = r[1].height > r[1].width * 1.5;
      bar.value = Math.round(r[1].width * (portrait ? 0.12 : 0.06));
      barOn.checked = false;
      document.getElementById("st-fmt-" + (file.type === "image/png" ? "png" : "jpeg")).checked = true;
      draw();
      var flags = render(info, file, r[1]);
      $("st-verify").textContent = "";
      $("st-download").disabled = false; $("st-share").disabled = false;
      canvas.setAttribute("aria-label", (isExample ? "Example photo" : "Your photo") + ", " + r[1].width + " by " + r[1].height + " pixels.");
      S.say((isExample ? "Example loaded. " : "Photo opened. ") + (flags.length ? "Found " + flags.join(", ") + "." : "No location, device or time found."));
    }).catch(function () { if (my === gen) S.say("Could not open that image. Try PNG, JPG or WebP."); });
  }

  function makeClean() {
    if (!cur) return null;
    var d = cur.d, t = cropTop(), out = document.createElement("canvas");
    out.width = d.width; out.height = d.height - t;
    var o = out.getContext("2d");
    var type = document.querySelector('input[name="fmt"]:checked').value === "png" ? "image/png" : "image/jpeg";
    if (type === "image/jpeg") { o.fillStyle = "#fff"; o.fillRect(0, 0, out.width, out.height); }
    o.drawImage(d.image, 0, -t);
    return S.toBlob(out, type, .92).then(function (b) {
      return b.arrayBuffer().then(function (buf) {
        var chk = scan(buf), clean = !chk.exif && !chk.xmp;
        $("st-verify").innerHTML = clean ? '<span class="st-ok">Checked: the clean copy has no EXIF, location or device data.</span> ' + out.width + " × " + out.height + " px, " + S.fmtBytes(b.size) + "."
          : '<span class="st-flag">The copy still has metadata. Please report this.</span>';
        return { blob: b, name: S.baseName(cur.file, "-clean") + "." + S.extFor(type) };
      });
    });
  }

  barOn.addEventListener("change", function () { draw(); S.say(barOn.checked ? "Status bar crop on: " + bar.value + " pixels from the top." : "Status bar crop off."); });
  bar.addEventListener("input", draw);
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: function (f) { open(f[0]); } });
  S.wireExport({ download: $("st-download"), share: $("st-share"), make: makeClean });
  function example() {
    S.fetchBlob("/studio/example-photo.jpg?v=20261206-studio").then(function (b) { return open(new File([b], "example-photo.jpg", { type: "image/jpeg" }), true); }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  bar.disabled = true;
  example();
  window.__meta = { scan: scan, make: makeClean };
})();
