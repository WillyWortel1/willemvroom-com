# Third-party code and assets

Everything on willemvroom.com is written by Willem Vroom unless listed below. Files listed here are vendored (self-hosted) and keep their own licences. Nothing is loaded from a third-party CDN.

| Component | Version | Licence | Where | Licence text |
|---|---|---|---|---|
| gifenc (Matt DesLauriers) | 1.0.3 | MIT | `/gif/vendor/gifenc.esm.js`, also used by `/before-after/` and `/video-frame/` through `/gif/worker.js` | `/gif/vendor/LICENSE-gifenc.txt` |
| Anton font (Vernon Adams) | latin subset | SIL Open Font License 1.1 | `/meme/Anton-Regular-latin.woff2` | `/meme/OFL-Anton.txt` |
| MediaPipe Tasks Vision (Google) | 0.10.21 | Apache-2.0 | `/faceblur/vendor/vision_bundle.mjs`, `/faceblur/vendor/wasm/*` | `/faceblur/vendor/LICENSE-mediapipe.txt` |
| BlazeFace short-range face detector model (Google, MediaPipe) | float16 v1 | Apache-2.0 | `/faceblur/vendor/blaze_face_short_range.tflite` | `/faceblur/vendor/LICENSE-mediapipe.txt` |
| MediaPipe selfie segmenter model (Google) | float16, latest | Apache-2.0 | `/cutout/vendor/selfie_segmenter.tflite`, used by `/cutout/` and `/sticker/` with the runtime in `/faceblur/vendor/` | `/faceblur/vendor/LICENSE-mediapipe.txt` |
| MediaPipe interactive segmenter model, magic_touch (Google) | float32, latest | Apache-2.0 | `/cutout/vendor/magic_touch.tflite`, used by `/cutout/` and `/sticker/` | `/faceblur/vendor/LICENSE-mediapipe.txt` |
| Prism (Lea Verou and contributors) | 1.30.0 | MIT | `/code/vendor/prism.js` (core plus selected language components) | `/code/vendor/LICENSE-prism.txt` |
| GSAP and ScrollTrigger (GreenSock) | 3.15.1 | GSAP Standard "no charge" license | `/vendor/gsap/gsap.min.js`, `/vendor/gsap/ScrollTrigger.min.js`, used by `/motion.js` on the homepage | https://gsap.com/standard-license (licence header kept in each file) |

## Modifications

- `faceblur/vendor/vision_bundle.mjs`: the trailing `//# sourceMappingURL=` comment was removed, because the source map is not shipped. No other changes.
- `code/vendor/prism.js`: Prism core and language components concatenated unmodified, with a one-line header and `Prism.manual = true` set before the core so it does not auto-highlight the page.
- `meme/Anton-Regular-latin.woff2`: latin subset of the original font, as allowed by the OFL.

## Notes

- Background scenes in `/cutout/` (Soft studio, Blurred office, Sky, Beach, City night, Nature, Abstract, Brick wall) are drawn in the browser by `/cutout/scenes.js`. They are original to this site, contain no photographs, people, brands or logos, and are not third-party assets. No scene files are loaded from a CDN.

- The MediaPipe npm package 0.10.21 ships without a LICENSE file. The Apache-2.0 text included here comes from the same project's published package (1.3.0 line) and matches the Apache-2.0 licence declared in its package.json.
- Example images (`*/example-*`) are made for this site: synthetic or AI-generated, showing no real people.
