# Follow a person: credits

GoStream Remote's "Follow a person" (from 1.8.22) uses and adapts the following. Each is used under its own
licence; the Apache License 2.0 text is in LICENSE-Apache-2.0.txt next to this file.

- **Churchfront Video** by Churchfront LLC (https://github.com/Churchfront/churchfront-video), Apache License 2.0.
  The way the follower keeps hold of one person (what they look like, learning only when certain, waiting for
  them after losing sight) and moves the camera like an operator (their real speed plus a gentle pull to the
  mark, eased, dead zone, lead room, edge alarm) is adapted from its auto tracking (Tracker.swift,
  Identity.swift) and rewritten in JavaScript in ui/persontrack.js, with changes: people are found with the
  model below instead of Apple's Vision, the camera's movement is measured from the pictures, and crossings
  hold the shot instead of taking the nearest person.
- **YOLOX-Nano** (yolox_nano.onnx) by Megvii Inc. (https://github.com/Megvii-BaseDetection/YOLOX), Apache
  License 2.0. Finds the people in each picture. Unchanged.
- **MobileNetV2** from the ONNX Model Zoo (https://github.com/onnx/models), Apache License 2.0, originally from
  torchvision (BSD 3-Clause). person_look.onnx is the model up to its pooled features (the classifier removed),
  used as a fingerprint of what a person looks like.
- **ONNX Runtime** (onnxruntime-node) by Microsoft, MIT License. Runs the models.
- **jpeg-js** by Eugene Ware and contributors, BSD 3-Clause License. Reads the camera pictures.
