(function () {
  var root = document.documentElement;
  var holder = document.getElementById("viewer");
  var started = false;
  function fallback() {
    if (root.classList.contains("dp-fallback")) return;
    root.classList.remove("dp-ready");
    root.classList.add("dp-fallback");
    holder.removeAttribute("role");
    holder.removeAttribute("tabindex");
    document.getElementById("loading").hidden = true;
    document.getElementById("fallback-message").hidden = false;
    var canvas = holder.querySelector("canvas");
    if (canvas) canvas.remove();
    document.getElementById("renders").open = true;
    window.__viewerReady = false;
  }
  window.__dpFallback = fallback;

  function start() {
    if (started) return;
    started = true;
    try {
      var test = document.createElement("canvas");
      var gl = test.getContext("webgl2");
      if (!gl || typeof WebAssembly !== "object") { fallback(); return; }
      var ext = gl.getExtension("WEBGL_lose_context");
      if (ext) ext.loseContext();
    } catch (e) { fallback(); return; }
    document.getElementById("loading").hidden = false;
    import(holder.dataset.base + "viewer.js?v=20270102-3d").catch(fallback);
  }

  function observe() {
    var save = navigator.connection && navigator.connection.saveData;
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) return;
        io.disconnect();
        if (save) { document.getElementById("manual-load").hidden = false; return; }
        if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 1200 });
        else setTimeout(start, 100);
      }, { rootMargin: "200px" });
      io.observe(holder);
    } else if (save) {
      document.getElementById("manual-load").hidden = false;
    } else {
      start();
    }
  }
  document.getElementById("manual-load").addEventListener("click", function () {
    this.hidden = true;
    start();
  });
  // Give the initial page and poster time to paint before fetching the 3D assets.
  function later() { setTimeout(observe, 300); }
  if (document.readyState === "complete") later();
  else window.addEventListener("load", later, { once: true });
})();
