(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const stage = $("bi-stage");
  const empty = $("bi-empty");
  const preview = $("bi-preview");
  const canvas = $("bi-canvas");
  const view = canvas.getContext("2d", { alpha: false });
  const form = $("bi-form");
  const status = $("bi-status");
  const sourceCanvas = document.createElement("canvas");
  const workCanvas = document.createElement("canvas");
  const sourceCtx = sourceCanvas.getContext("2d", { alpha: false, willReadFrequently: true });
  const workCtx = workCanvas.getContext("2d", { alpha: false, willReadFrequently: true });

  const HANDLE = 10;
  const MIN_BOX = 8;
  const MAX_HISTORY = 40;

  let image = null;
  let fileName = "image.png";
  let areas = [];
  let selectedId = null;
  let history = [];
  let nextId = 1;
  let defaults = { effect: "pixelate", strength: 50, block: 16, solid: "black" };
  let drag = null;
  let viewScale = 1;
  let queued = false;
  let sliderHist = false;
  let sayTimer = 0;
  let isDemo = true;
  let loadGen = 0;

  const EXAMPLE_FILES = ["example.avif", "example.webp"];
  const EXAMPLE_AREAS = [
    { x: 134, y: 408, w: 932, h: 48, effect: "blur", strength: 12 },
    { x: 134, y: 506, w: 932, h: 48, effect: "blur", strength: 50 },
    { x: 134, y: 604, w: 932, h: 48, effect: "solid", solid: "black" },
    { x: 134, y: 702, w: 932, h: 48, effect: "pixelate", block: 18 },
    { x: 134, y: 800, w: 932, h: 48, effect: "solid", solid: "black" }
  ];

  function say(msg) {
    status.textContent = "";
    requestAnimationFrame(() => { status.textContent = msg; });
  }

  function currentTarget() {
    return selected() || null;
  }

  function selected() {
    return areas.find((a) => a.id === selectedId) || null;
  }

  function escapeText(s) {
    return String(s).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }

  function areaEffectLabel(a) {
    if (a.effect === "pixelate") return "Pixelate";
    if (a.effect === "solid") return "Solid " + (a.solid === "white" ? "white" : "black");
    return "Blur " + Math.round(a.strength || 0) + "%";
  }

  function areaLabel(a, i) {
    return "Area " + (i + 1) + " — " + areaEffectLabel(a);
  }

  function areaSpoken(a, i) {
    return "Area " + (i + 1) + ", " + areaEffectLabel(a);
  }

  function syncAreaList() {
    const panel = $("bi-areas");
    const list = $("bi-areas-list");
    const empty = $("bi-areas-empty");
    if (!panel || !list || !empty) return;
    const show = !!(image || isDemo);
    panel.hidden = !show;
    panel.classList.toggle("is-expect", isDemo);
    const active = document.activeElement;
    const focusId = active && active.getAttribute && active.getAttribute("data-area-id");
    const focusKind = active && active.getAttribute && active.getAttribute("data-area-btn");
    if (!areas.length) {
      list.hidden = true;
      list.innerHTML = "";
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    list.hidden = false;
    list.innerHTML = areas.map((a, i) => {
      const label = areaLabel(a, i);
      const pressed = a.id === selectedId;
      return '<li class="bi-area-item' + (pressed ? " is-selected" : "") + '">' +
        '<button type="button" class="bi-area-pick" data-area-id="' + a.id + '" data-area-btn="pick" aria-pressed="' + (pressed ? "true" : "false") + '">' + escapeText(label) + "</button>" +
        '<button type="button" class="bi-area-del" data-area-id="' + a.id + '" data-area-btn="del" aria-label="Delete ' + escapeText(label) + '">Delete</button>' +
        "</li>";
    }).join("");
    if (focusId) {
      const next = list.querySelector('[data-area-id="' + focusId + '"][data-area-btn="' + (focusKind || "pick") + '"]');
      if (next) next.focus({ preventScroll: true });
    }
  }

  function selectArea(id, announce) {
    const i = areas.findIndex((a) => a.id === id);
    if (i < 0) return false;
    const a = areas[i];
    const changed = selectedId !== a.id;
    selectedId = a.id;
    rememberSettings(a);
    syncForm();
    render();
    if (announce) say(areaSpoken(a, i) + ", selected.");
    return changed || true;
  }

  function moveSelected(dx, dy, step) {
    const a = selected();
    if (!a) return false;
    pushHistory();
    a.x += dx * step;
    a.y += dy * step;
    clampArea(a);
    render();
    const i = areas.indexOf(a);
    say(areaSpoken(a, i) + " moved.");
    return true;
  }

  function focusAreaOrEmpty(id) {
    requestAnimationFrame(() => {
      if (id) {
        const el = document.querySelector('.bi-area-pick[data-area-id="' + id + '"]');
        if (el) { el.focus(); return; }
      }
      const empty = $("bi-areas-empty");
      if (empty && !empty.hidden) {
        empty.tabIndex = -1;
        empty.focus();
      }
    });
  }

  function settingsOf(area) {
    return area || defaults;
  }

  function syncForm() {
    const s = settingsOf(selected());
    form.elements.effect.value = s.effect;
    $("bi-strength").value = String(s.strength);
    $("bi-block").value = String(s.block);
    form.elements.solid.value = s.solid;
    $("bi-blur-opts").hidden = s.effect !== "blur";
    $("bi-pixel-opts").hidden = s.effect !== "pixelate";
    $("bi-solid-opts").hidden = s.effect !== "solid";
    $("bi-scope").textContent = selected()
      ? "These settings apply to the selected box. Each box keeps its own. New boxes will use these last settings."
      : "New boxes use the last settings you used. Select a box to see and change its own settings.";
    $("bi-delete").disabled = !selected();
    $("bi-undo").disabled = history.length === 0;
    $("bi-clear").disabled = !image || areas.length === 0;
    $("bi-download").disabled = !image;
    $("bi-copy").disabled = !image;
    $("bi-share").disabled = !image;
    $("bi-remove").hidden = !image;
    $("bi-open-more").hidden = !image || isDemo;
    $("bi-show-example").hidden = isDemo;
    $("bi-demo-bar").hidden = !isDemo;
    empty.hidden = !!image || isDemo;
    preview.hidden = !image && !isDemo;
    preview.classList.toggle("is-reserve", isDemo);
    syncAreaList();
  }

  function readFormInto(target) {
    target.effect = form.elements.effect.value || "pixelate";
    target.strength = Math.max(0, Math.min(100, Number($("bi-strength").value) || 0));
    target.block = Math.max(6, Math.min(48, Number($("bi-block").value) || 16));
    target.solid = form.elements.solid.value === "white" ? "white" : "black";
  }

  function snapshot() {
    return areas.map((a) => ({ ...a }));
  }

  function pushHistory() {
    history.push(snapshot());
    if (history.length > MAX_HISTORY) history.shift();
  }

  function undo() {
    if (!history.length) return;
    areas = history.pop();
    if (selectedId && !areas.some((a) => a.id === selectedId)) selectedId = areas.length ? areas[areas.length - 1].id : null;
    syncForm();
    render();
    say("Undone.");
  }

  function clearAll() {
    if (!areas.length) return;
    pushHistory();
    areas = [];
    selectedId = null;
    syncForm();
    render();
    say("All boxes cleared.");
  }

  function deleteSelected() {
    const i = areas.findIndex((a) => a.id === selectedId);
    if (i < 0) return;
    const spoken = areaSpoken(areas[i], i);
    pushHistory();
    areas.splice(i, 1);
    selectedId = areas.length ? areas[Math.min(i, areas.length - 1)].id : null;
    syncForm();
    render();
    say(spoken + " deleted.");
    focusAreaOrEmpty(selectedId);
  }

  function rememberSettings(s) {
    if (!s) return;
    defaults.effect = s.effect;
    defaults.strength = s.strength;
    defaults.block = s.block;
    defaults.solid = s.solid;
  }

  function newArea(x, y, w, h) {
    const a = {
      id: nextId++,
      x, y, w, h,
      effect: defaults.effect,
      strength: defaults.strength,
      block: defaults.block,
      solid: defaults.solid
    };
    areas.push(a);
    selectedId = a.id;
    return a;
  }

  function clampArea(a) {
    if (!image) return a;
    let x = a.x, y = a.y, w = a.w, h = a.h;
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    w = Math.max(MIN_BOX, w);
    h = Math.max(MIN_BOX, h);
    x = Math.max(0, Math.min(x, image.w - MIN_BOX));
    y = Math.max(0, Math.min(y, image.h - MIN_BOX));
    w = Math.min(w, image.w - x);
    h = Math.min(h, image.h - y);
    a.x = Math.round(x); a.y = Math.round(y); a.w = Math.round(w); a.h = Math.round(h);
    return a;
  }

  function blurParams(t) {
    t = Math.max(0, Math.min(1, t));
    const solid = t >= 0.995;
    const dark = solid ? 1 : Math.pow(t, 1.25) * 0.92;
    const radiusT = Math.min(1, t / 0.72);
    return { solid, dark, radiusT };
  }

  function boxBlurAxis(src, dst, w, h, r, horizontal) {
    const span = r * 2 + 1;
    if (horizontal) {
      for (let y = 0; y < h; y++) {
        let rs = 0, gs = 0, bs = 0, as = 0;
        for (let k = -r; k <= r; k++) {
          const x = k < 0 ? 0 : (k >= w ? w - 1 : k);
          const i = (y * w + x) * 4;
          rs += src[i]; gs += src[i + 1]; bs += src[i + 2]; as += src[i + 3];
        }
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          dst[i] = rs / span; dst[i + 1] = gs / span; dst[i + 2] = bs / span; dst[i + 3] = as / span;
          const xOut = x - r; const xIn = x + r + 1;
          const o = ((xOut < 0 ? 0 : (xOut >= w ? w - 1 : xOut)) + y * w) * 4;
          const n = ((xIn < 0 ? 0 : (xIn >= w ? w - 1 : xIn)) + y * w) * 4;
          rs += src[n] - src[o];
          gs += src[n + 1] - src[o + 1];
          bs += src[n + 2] - src[o + 2];
          as += src[n + 3] - src[o + 3];
        }
      }
    } else {
      for (let x = 0; x < w; x++) {
        let rs = 0, gs = 0, bs = 0, as = 0;
        for (let k = -r; k <= r; k++) {
          const y = k < 0 ? 0 : (k >= h ? h - 1 : k);
          const i = (y * w + x) * 4;
          rs += src[i]; gs += src[i + 1]; bs += src[i + 2]; as += src[i + 3];
        }
        for (let y = 0; y < h; y++) {
          const i = (y * w + x) * 4;
          dst[i] = rs / span; dst[i + 1] = gs / span; dst[i + 2] = bs / span; dst[i + 3] = as / span;
          const yOut = y - r; const yIn = y + r + 1;
          const o = (x + (yOut < 0 ? 0 : (yOut >= h ? h - 1 : yOut)) * w) * 4;
          const n = (x + (yIn < 0 ? 0 : (yIn >= h ? h - 1 : yIn)) * w) * 4;
          rs += src[n] - src[o];
          gs += src[n + 1] - src[o + 1];
          bs += src[n + 2] - src[o + 2];
          as += src[n + 3] - src[o + 3];
        }
      }
    }
  }

  function blurImageData(img, radius) {
    const r = Math.max(1, Math.round(radius));
    const { data, width: w, height: h } = img;
    let cur = new Uint8ClampedArray(data);
    let nxt = new Uint8ClampedArray(data.length);
    for (let p = 0; p < 3; p++) {
      boxBlurAxis(cur, nxt, w, h, r, true);
      boxBlurAxis(nxt, cur, w, h, r, false);
    }
    data.set(cur);
  }

  function applyArea(ctx, a) {
    const x = a.x, y = a.y, w = a.w, h = a.h;
    if (w < 1 || h < 1) return;
    if (a.effect === "solid") {
      ctx.fillStyle = a.solid === "white" ? "#fff" : "#000";
      ctx.fillRect(x, y, w, h);
      return;
    }
    if (a.effect === "pixelate") {
      const block = Math.max(4, Math.round(a.block || 16));
      const src = ctx.getImageData(x, y, w, h);
      const out = ctx.createImageData(w, h);
      const s = src.data, d = out.data;
      for (let by = 0; by < h; by += block) {
        for (let bx = 0; bx < w; bx += block) {
          const bw = Math.min(block, w - bx);
          const bh = Math.min(block, h - by);
          let rs = 0, gs = 0, bs = 0, as = 0, n = 0;
          for (let iy = 0; iy < bh; iy++) {
            for (let ix = 0; ix < bw; ix++) {
              const i = ((by + iy) * w + (bx + ix)) * 4;
              rs += s[i]; gs += s[i + 1]; bs += s[i + 2]; as += s[i + 3]; n++;
            }
          }
          const r = rs / n, g = gs / n, b = bs / n, al = as / n;
          for (let iy = 0; iy < bh; iy++) {
            for (let ix = 0; ix < bw; ix++) {
              const i = ((by + iy) * w + (bx + ix)) * 4;
              d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = al;
            }
          }
        }
      }
      ctx.putImageData(out, x, y);
      return;
    }
    const t = Math.max(0, Math.min(100, a.strength || 0)) / 100;
    const p = blurParams(t);
    if (p.solid) {
      ctx.fillStyle = "#000";
      ctx.fillRect(x, y, w, h);
      return;
    }
    const dim = Math.min(w, h);
    const radius = Math.max(3, Math.round((6 + p.radiusT * (Math.max(28, dim * 0.22) - 6))));
    const img = ctx.getImageData(x, y, w, h);
    blurImageData(img, radius);
    ctx.putImageData(img, x, y);
    if (p.dark > 0.01) {
      ctx.fillStyle = "rgba(0,0,0," + p.dark + ")";
      ctx.fillRect(x, y, w, h);
    }
  }

  function bakeWork() {
    if (!image) return;
    workCtx.drawImage(sourceCanvas, 0, 0);
    areas.forEach((a) => applyArea(workCtx, a));
  }

  function layoutView() {
    if (!image) return { dw: 0, dh: 0, scale: 1 };
    const wrap = preview.getBoundingClientRect();
    const maxW = Math.max(160, wrap.width || preview.clientWidth || 800);
    const maxH = Math.min(window.innerHeight * 0.7, 820);
    const scale = Math.min(maxW / image.w, maxH / image.h);
    const dw = Math.max(1, image.w * scale);
    const dh = Math.max(1, image.h * scale);
    viewScale = dw / image.w;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.max(1, Math.round(dw * dpr));
    const ph = Math.max(1, Math.round(dh * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    canvas.style.width = dw + "px";
    canvas.style.height = dh + "px";
    return { dw, dh, scale: viewScale, dpr };
  }

  function handlesFor(a, scale) {
    const x = a.x, y = a.y, w = a.w, h = a.h;
    return [
      { k: "nw", x: x, y: y },
      { k: "n", x: x + w / 2, y: y },
      { k: "ne", x: x + w, y: y },
      { k: "e", x: x + w, y: y + h / 2 },
      { k: "se", x: x + w, y: y + h },
      { k: "s", x: x + w / 2, y: y + h },
      { k: "sw", x: x, y: y + h },
      { k: "w", x: x, y: y + h / 2 }
    ].map((hnd) => ({ ...hnd, r: Math.max(HANDLE / scale, 8) }));
  }

  function drawChrome(layout) {
    const dpr = layout.dpr;
    view.save();
    view.setTransform(dpr, 0, 0, dpr, 0, 0);
    const scale = layout.scale;
    const line = Math.max(1.5, 2);
    areas.forEach((a) => {
      const sel = a.id === selectedId;
      view.strokeStyle = sel ? "#ff2a3a" : "rgba(255,255,255,.85)";
      view.lineWidth = sel ? line + 0.5 : line;
      view.setLineDash(sel ? [] : [5, 4]);
      view.strokeRect(a.x * scale + 0.5, a.y * scale + 0.5, a.w * scale, a.h * scale);
      view.setLineDash([]);
    });
    const sel = selected();
    if (sel) {
      handlesFor(sel, scale).forEach((h) => {
        const s = Math.max(10, HANDLE);
        view.fillStyle = "#fff";
        view.strokeStyle = "#d62828";
        view.lineWidth = 2;
        view.beginPath();
        view.rect(h.x * scale - s / 2, h.y * scale - s / 2, s, s);
        view.fill();
        view.stroke();
      });
    }
    if (drag && drag.kind === "draw" && drag.area) {
      const a = drag.area;
      view.strokeStyle = "#ff2a3a";
      view.lineWidth = line;
      view.setLineDash([4, 3]);
      view.strokeRect(a.x * scale + 0.5, a.y * scale + 0.5, a.w * scale, a.h * scale);
      view.setLineDash([]);
    }
    view.restore();
  }

  function ariaForImage() {
    if (!image) return "No image yet.";
    const bits = [image.w + " by " + image.h + " pixels"];
    if (isDemo) bits.unshift("Example screenshot with made-up data");
    if (!areas.length) bits.push("No boxes yet. Drag to draw a box.");
    else bits.push(areas.length + (areas.length === 1 ? " box" : " boxes") + ": " + areas.map((a) => {
      if (a.effect === "pixelate") return "pixelate";
      if (a.effect === "solid") return "solid " + a.solid;
      if ((a.strength || 0) >= 100) return "solid black";
      return "blur " + Math.round(a.strength) + " percent";
    }).join(", "));
    canvas.setAttribute("aria-label", "Image preview, " + bits.join(". ") + ".");
  }

  function render() {
    if (!image) {
      syncForm();
      return;
    }
    bakeWork();
    const layout = layoutView();
    view.setTransform(1, 0, 0, 1, 0, 0);
    view.fillStyle = "#0b0b0c";
    view.fillRect(0, 0, canvas.width, canvas.height);
    view.imageSmoothingEnabled = true;
    view.imageSmoothingQuality = "high";
    view.drawImage(workCanvas, 0, 0, canvas.width, canvas.height);
    drawChrome(layout);
    ariaForImage();
    syncForm();
  }

  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; render(); });
  }

  function imagePoint(e) {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * image.w;
    const y = ((e.clientY - rect.top) / rect.height) * image.h;
    return { x, y };
  }

  function hitHandle(pt) {
    const sel = selected();
    if (!sel) return null;
    const scale = viewScale || 1;
    const list = handlesFor(sel, scale);
    const hit = Math.max(22 / scale, 12);
    for (let i = list.length - 1; i >= 0; i--) {
      if (Math.abs(pt.x - list[i].x) <= hit && Math.abs(pt.y - list[i].y) <= hit) return list[i].k;
    }
    return null;
  }

  function hitArea(pt) {
    for (let i = areas.length - 1; i >= 0; i--) {
      const a = areas[i];
      if (pt.x >= a.x && pt.x <= a.x + a.w && pt.y >= a.y && pt.y <= a.y + a.h) return a;
    }
    return null;
  }

  function startResize(kind, a, pt) {
    return {
      kind: "resize",
      handle: kind,
      id: a.id,
      start: pt,
      orig: { x: a.x, y: a.y, w: a.w, h: a.h }
    };
  }

  function applyResize(d, pt) {
    const a = areas.find((x) => x.id === d.id);
    if (!a) return;
    const o = d.orig;
    const dx = pt.x - d.start.x;
    const dy = pt.y - d.start.y;
    let x = o.x, y = o.y, w = o.w, h = o.h;
    const k = d.handle;
    if (k.indexOf("w") !== -1) { x = o.x + dx; w = o.w - dx; }
    if (k.indexOf("e") !== -1) { w = o.w + dx; }
    if (k.indexOf("n") !== -1) { y = o.y + dy; h = o.h - dy; }
    if (k.indexOf("s") !== -1) { h = o.h + dy; }
    a.x = x; a.y = y; a.w = w; a.h = h;
    clampArea(a);
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (!image || e.button) return;
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({ preventScroll: true });
    const pt = imagePoint(e);
    const handle = hitHandle(pt);
    if (handle) {
      drag = startResize(handle, selected(), pt);
      drag.dirty = false;
      e.preventDefault();
      return;
    }
    const hit = hitArea(pt);
    if (hit) {
      const was = selectedId;
      selectedId = hit.id;
      rememberSettings(hit);
      drag = { kind: "move", id: hit.id, start: pt, orig: { x: hit.x, y: hit.y, w: hit.w, h: hit.h }, dirty: false };
      syncForm();
      render();
      if (was !== hit.id) say(areaSpoken(hit, areas.indexOf(hit)) + ", selected.");
      e.preventDefault();
      return;
    }
    selectedId = null;
    syncForm();
    drag = { kind: "draw", start: pt, area: { x: pt.x, y: pt.y, w: 0, h: 0, effect: "pixelate", strength: 50, block: 16, solid: "black" } };
    render();
    e.preventDefault();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!drag || !image) return;
    const pt = imagePoint(e);
    if (drag.kind === "draw") {
      const x = Math.min(drag.start.x, pt.x);
      const y = Math.min(drag.start.y, pt.y);
      drag.area.x = x;
      drag.area.y = y;
      drag.area.w = Math.abs(pt.x - drag.start.x);
      drag.area.h = Math.abs(pt.y - drag.start.y);
      render();
    } else if (drag.kind === "move") {
      const a = areas.find((x) => x.id === drag.id);
      if (a) {
        if (!drag.dirty) { pushHistory(); drag.dirty = true; }
        a.x = drag.orig.x + (pt.x - drag.start.x);
        a.y = drag.orig.y + (pt.y - drag.start.y);
        a.w = drag.orig.w;
        a.h = drag.orig.h;
        clampArea(a);
        render();
      }
    } else if (drag.kind === "resize") {
      if (!drag.dirty) { pushHistory(); drag.dirty = true; }
      applyResize(drag, pt);
      render();
    }
  });

  function endDrag() {
    if (!drag) return;
    if (drag.kind === "draw") {
      const a = drag.area;
      if (a && a.w >= MIN_BOX && a.h >= MIN_BOX) {
        pushHistory();
        const made = newArea(a.x, a.y, a.w, a.h);
        clampArea(made);
        say("Box added.");
      } else {
        selectedId = null;
      }
    } else if ((drag.kind === "move" || drag.kind === "resize") && drag.dirty) {
      say(drag.kind === "move" ? "Box moved." : "Box resized.");
    }
    drag = null;
    syncForm();
    render();
  }

  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("lostpointercapture", () => { if (drag) endDrag(); });

  canvas.addEventListener("keydown", (e) => {
    if (!image) return;
    if ((e.key === "Backspace" || e.key === "Delete") && selected()) {
      e.preventDefault();
      deleteSelected();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      undo();
      return;
    }
    const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const dir = keys[e.key];
    if (!dir || !selected()) return;
    e.preventDefault();
    moveSelected(dir[0], dir[1], e.shiftKey ? 12 : 2);
  });

  const areaList = $("bi-areas-list");
  if (areaList) {
    areaList.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn || !areaList.contains(btn)) return;
      const id = Number(btn.getAttribute("data-area-id"));
      if (!id) return;
      if (btn.getAttribute("data-area-btn") === "del") {
        selectedId = id;
        deleteSelected();
        return;
      }
      selectArea(id, true);
    });
    areaList.addEventListener("keydown", (e) => {
      const btn = e.target.closest("button");
      if (!btn || !areaList.contains(btn) || !image) return;
      const id = Number(btn.getAttribute("data-area-id"));
      if (!id) return;
      if ((e.key === "Backspace" || e.key === "Delete")) {
        e.preventDefault();
        selectedId = id;
        deleteSelected();
        return;
      }
      if (btn.getAttribute("data-area-btn") !== "pick") return;
      const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const dir = keys[e.key];
      if (!dir) return;
      e.preventDefault();
      if (selectedId !== id) selectArea(id, true);
      moveSelected(dir[0], dir[1], e.shiftKey ? 12 : 2);
    });
  }

  form.addEventListener("input", (e) => {
    const t = e.target;
    if (!t) return;
    const area = selected();
    const target = area || defaults;
    if (t.id === "bi-strength" || t.id === "bi-block") {
      if (!sliderHist) { pushHistory(); sliderHist = true; }
    }
    readFormInto(target);
    if (area) readFormInto(defaults);
    syncForm();
    schedule();
  });
  form.addEventListener("change", () => {
    const area = selected();
    const target = area || defaults;
    if (area) pushHistory();
    readFormInto(target);
    if (area) readFormInto(defaults);
    sliderHist = false;
    syncForm();
    render();
  });
  ["bi-strength", "bi-block"].forEach((id) => {
    $(id).addEventListener("pointerdown", () => { sliderHist = false; });
    $(id).addEventListener("pointerup", () => { sliderHist = false; });
  });

  $("bi-undo").addEventListener("click", undo);
  $("bi-clear").addEventListener("click", clearAll);
  $("bi-delete").addEventListener("click", deleteSelected);

  function closeBitmap(bmp) {
    if (bmp && typeof bmp.close === "function") {
      try { bmp.close(); } catch (e) {}
    }
  }

  async function bitmapFromFile(file) {
    if (typeof createImageBitmap === "function") {
      try { return await createImageBitmap(file); } catch (e) {}
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Could not read this image."));
        el.src = url;
      });
      const bmp = document.createElement("canvas");
      bmp.width = img.naturalWidth || img.width;
      bmp.height = img.naturalHeight || img.height;
      const c = bmp.getContext("2d", { alpha: false });
      c.drawImage(img, 0, 0);
      return bmp;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function demoAreas() {
    return EXAMPLE_AREAS.map((spec) => clampArea({
      id: nextId++,
      x: spec.x,
      y: spec.y,
      w: spec.w,
      h: spec.h,
      effect: spec.effect || "pixelate",
      strength: spec.strength == null ? 50 : spec.strength,
      block: spec.block == null ? 16 : spec.block,
      solid: spec.solid || "black"
    }));
  }

  function applyBitmap(bmp, opts) {
    const w = bmp.width, h = bmp.height;
    sourceCanvas.width = w;
    sourceCanvas.height = h;
    workCanvas.width = w;
    workCanvas.height = h;
    sourceCtx.drawImage(bmp, 0, 0);
    closeBitmap(bmp);
    image = { w, h };
    isDemo = !!(opts && opts.demo);
    fileName = isDemo ? "blur-it-example.png" : ((opts && opts.name) || "image.png").replace(/\.[^.]+$/, "") + "-blur.png";
    areas = isDemo ? demoAreas() : [];
    selectedId = null;
    history = [];
    drag = null;
    syncForm();
    render();
  }

  async function loadFile(file) {
    if (!file) return;
    const type = (file.type || "").toLowerCase();
    if (type && !type.startsWith("image/")) {
      say("Please choose an image file.");
      return;
    }
    const gen = ++loadGen;
    let bmp;
    try {
      bmp = await bitmapFromFile(file);
    } catch (e) {
      say("Sorry, this image could not be opened. Try a PNG, JPG or WebP.");
      return;
    }
    if (gen !== loadGen) {
      closeBitmap(bmp);
      return;
    }
    const w = bmp.width, h = bmp.height;
    if (!w || !h) {
      closeBitmap(bmp);
      say("Sorry, this image could not be opened.");
      return;
    }
    applyBitmap(bmp, { name: file.name || "image.png", demo: false });
    say("Image opened, " + w + " by " + h + " pixels. It stays in your browser. Drag to draw a box.");
  }

  async function loadExampleBitmap() {
    let lastError;
    for (const name of EXAMPLE_FILES) {
      const url = "/blur/" + name + "?v=20261205-areas";
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error("HTTP " + res.status);
        const blob = await res.blob();
        if (typeof createImageBitmap === "function") {
          try { return await createImageBitmap(blob); } catch (e) { lastError = e; continue; }
        }
        const file = new File([blob], name, { type: blob.type || "image/webp" });
        return await bitmapFromFile(file);
      } catch (e) {
        lastError = e;
      }
    }
    throw lastError || new Error("Could not load the example.");
  }

  async function showExample() {
    const gen = ++loadGen;
    try {
      const bmp = await loadExampleBitmap();
      if (gen !== loadGen) {
        closeBitmap(bmp);
        return;
      }
      applyBitmap(bmp, { demo: true });
      say("This is an example with made-up data. Try the boxes, or open your own screenshot to start.");
    } catch (e) {
      if (gen !== loadGen) return;
      isDemo = false;
      image = null;
      areas = [];
      selectedId = null;
      syncForm();
      say("Sorry, the example could not be loaded. Open your own screenshot to start.");
    }
  }

  function onFiles(files) {
    const file = files && files[0];
    if (file) loadFile(file);
  }

  $("bi-file").addEventListener("change", (e) => { onFiles(e.target.files); e.target.value = ""; });
  $("bi-file-more").addEventListener("change", (e) => { onFiles(e.target.files); e.target.value = ""; });

  function bindDrop(el) {
    el.addEventListener("dragover", (e) => {
      e.preventDefault();
      el.classList.add("is-drop");
    });
    el.addEventListener("dragleave", () => el.classList.remove("is-drop"));
    el.addEventListener("drop", (e) => {
      e.preventDefault();
      el.classList.remove("is-drop");
      const files = e.dataTransfer && e.dataTransfer.files;
      onFiles(files);
    });
  }
  bindDrop(empty);
  bindDrop(preview);
  document.addEventListener("dragover", (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) e.preventDefault();
  });
  document.addEventListener("drop", (e) => {
    if (e.target === empty || e.target === preview || preview.contains(e.target) || empty.contains(e.target)) return;
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      e.preventDefault();
      onFiles(e.dataTransfer.files);
    }
  });

  document.addEventListener("paste", (e) => {
    const cd = e.clipboardData;
    if (!cd) return;
    const files = [];
    if (cd.files && cd.files.length) files.push(...cd.files);
    if (!files.length && cd.items) {
      for (const item of cd.items) {
        if (item.kind === "file" && item.type && item.type.startsWith("image/")) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
    }
    const imageFile = files.find((f) => !f.type || f.type.startsWith("image/"));
    if (imageFile) {
      e.preventDefault();
      loadFile(imageFile);
    }
  });

  function exportBlob() {
    return new Promise((resolve, reject) => {
      if (!image) { reject(new Error("No image")); return; }
      bakeWork();
      workCanvas.toBlob((blob) => {
        if (!blob) reject(new Error("Could not create the PNG."));
        else resolve(blob);
      }, "image/png");
    });
  }

  $("bi-download").addEventListener("click", async () => {
    try {
      const blob = await exportBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName || "blur-it.png";
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      say("Downloaded " + (fileName || "blur-it.png") + ", " + image.w + " by " + image.h + " pixels.");
    } catch (err) {
      say("Sorry, your browser could not create the PNG.");
    }
  });

  const canClipboard = !!(navigator.clipboard && window.ClipboardItem);
  if (canClipboard) $("bi-copy").hidden = false;

  $("bi-copy").addEventListener("click", async () => {
    try {
      const blobPromise = exportBlob();
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blobPromise })]);
      say("Copied the image.");
    } catch (err) {
      try {
        const blob = await exportBlob();
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        say("Copied the image.");
      } catch (e2) {
        say("Copy is not available in this browser. Download the PNG instead.");
      }
    }
  });

  const canShare = typeof navigator.share === "function";
  if (canShare) $("bi-share").hidden = false;

  $("bi-share").addEventListener("click", async () => {
    try {
      const blob = await exportBlob();
      const file = new File([blob], fileName || "blur-it.png", { type: "image/png" });
      const data = { files: [file], title: "Blur It" };
      if (navigator.canShare && !navigator.canShare(data)) {
        say("Sharing a file is not available in this browser. Download the PNG instead.");
        return;
      }
      await navigator.share(data);
    } catch (err) {
      if (err && err.name === "AbortError") return;
      say("Sharing is not available in this browser. Download the PNG instead.");
    }
  });

  $("bi-remove").addEventListener("click", () => {
    loadGen += 1;
    isDemo = false;
    image = null;
    areas = [];
    selectedId = null;
    history = [];
    drag = null;
    sourceCanvas.width = workCanvas.width = 1;
    sourceCanvas.height = workCanvas.height = 1;
    syncForm();
    say("Image removed. It was only on this device.");
    $("bi-file").focus();
  });

  function onShowExample(e) {
    if (e) e.preventDefault();
    showExample();
  }
  $("bi-show-example").addEventListener("click", onShowExample);
  $("bi-show-example-empty").addEventListener("click", onShowExample);

  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => { if (image) schedule(); }).observe(preview);
  }
  window.addEventListener("resize", () => { if (image) schedule(); });

  syncForm();
  showExample();

  window.__blurIt = {
    loadFile,
    showExample,
    isDemo: () => isDemo,
    async loadUrl(url, name) {
      const res = await fetch(url);
      const blob = await res.blob();
      const file = new File([blob], name || "sample.png", { type: blob.type || "image/png" });
      await loadFile(file);
    },
    setAreas(list) {
      pushHistory();
      areas = (list || []).map((a) => clampArea({
        id: nextId++,
        x: a.x, y: a.y, w: a.w, h: a.h,
        effect: a.effect || "pixelate",
        strength: a.strength == null ? 50 : a.strength,
        block: a.block == null ? 16 : a.block,
        solid: a.solid || "black"
      }));
      selectedId = areas.length ? areas[areas.length - 1].id : null;
      if (selected()) rememberSettings(selected());
      syncForm();
      render();
    },
    addBox(x, y, w, h) {
      pushHistory();
      const a = newArea(x, y, w, h);
      clampArea(a);
      syncForm();
      render();
      return { ...a };
    },
    select(id) {
      return !!selectArea(id, false);
    },
    getAreas: () => areas.map((a) => ({ ...a })),
    render,
    exportPng: () => {
      bakeWork();
      return workCanvas.toDataURL("image/png");
    },
    size: () => image ? { w: image.w, h: image.h } : null
  };
})();
