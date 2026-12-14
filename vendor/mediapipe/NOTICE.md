# MediaPipe face detection and gesture recognition (vendored)

Used by the Ambient style to tell whether someone is at the desk and to react to hand
gestures. Runs entirely on the device; nothing is sent anywhere.

- `vision_bundle.mjs`, `vision_wasm_internal.js`, `vision_wasm_internal.wasm`:
  [@mediapipe/tasks-vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) 0.10.21,
  Copyright Google LLC, Apache License 2.0.
- `blaze_face_short_range.tflite`: BlazeFace (short range) face detector model, from
  [MediaPipe models](https://ai.google.dev/edge/mediapipe/solutions/vision/face_detector),
  Copyright Google LLC, Apache License 2.0.
- `gesture_recognizer.task`: hand landmark + gesture classifier models, from
  [MediaPipe models](https://ai.google.dev/edge/mediapipe/solutions/vision/gesture_recognizer),
  Copyright Google LLC, Apache License 2.0.

Apache License 2.0: https://www.apache.org/licenses/LICENSE-2.0
