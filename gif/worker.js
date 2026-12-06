/* GIF Maker worker: receives frames from the page, encodes them off the main thread, sends back the GIF bytes. Nothing leaves the device. */
import { encodeGif } from "./encode.js?v=20261206-gif";

var frames = [], opts = null;
self.onmessage = async function (e) {
  var m = e.data;
  if (m.type === "start") { frames = []; opts = m; }
  else if (m.type === "frame") frames.push({ data: new Uint8ClampedArray(m.buf), delay: m.delay });
  else if (m.type === "end") {
    try {
      var bytes = await encodeGif(frames, opts, function (done, total) { self.postMessage({ type: "progress", done: done, total: total }); });
      self.postMessage({ type: "done", bytes: bytes }, [bytes.buffer]);
    } catch (err) {
      self.postMessage({ type: "error", message: String((err && err.message) || err) });
    }
    frames = [];
  }
};
