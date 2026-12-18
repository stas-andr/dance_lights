# Dance Lights

DanceLights uses your phone camera to follow a dancer and animate a virtual LED string. Pose detection and motion analysis run in the browser. Camera frames stay on the device.

## Run locally

Use Node.js 22.12+ and run:

```sh
npm ci
npm run dev
```

Open the printed localhost URL. Use the arrows to choose a movement. Select **Start with camera** and allow camera access. Keep your shoulders and hands in the frame.

On desktop, step into frame and follow the character in the center. Each lesson begins with a demonstration. Wait for **Your turn** before copying the movement. Use × to leave the lesson and keep the camera on. Complete each gesture twice to move on automatically. For hips, each repetition includes a step in each direction.

Bring both hands together to send two lights toward the center, then spread your hands to send them toward opposite ends. Keep both wrists visible to the camera. This effect uses pose tracking.

Sweep one hand sideways to send a trail across the lights. The sweep uses wrist motion across the line from the same-side shoulder to the hip, so leaning with your arms still relative to your torso does not send a trail.

Each hand fades in its matching half when raised above shoulder height. Raise both hands to light the whole string. Shift your hips sideways under your shoulders. A golden pulse runs from the center toward the side you shift to. Return to center between movements. If you repeat within 1.6 seconds, you build a combo in the same direction, with a faster pulse on the third shift. At 100% sensitivity, the displacement threshold is 16% of the hip width measured at rest. Keep your shoulders and hips in view. Shoulder gestures are temporarily disabled in the app.

Stretch both arms out and ripple from one wrist through the two elbows to the opposite wrist to launch a rainbow wave that bends the wire and moves the bulbs with it. Keep both elbows and at least one wrist visible.

Use the gear menu to choose Russian, English, or Thai. On the first visit, the app uses a supported browser language and falls back to English. Automatic character selection shows Ded Moroz in Russian and Santa in English and Thai. Changing the language returns the character to Automatic. You can then pick a character directly from the gear menu, where you can also adjust brightness or record a silent video of up to 15 seconds. Recording uses the screen orientation at the start. Tap the scene to finish early.

Bend your knees slightly to dim the whole garland and straighten up to brighten it. Keep both shoulders and either your hips or your face in view. Raise a hand to light the corresponding half.

Pointing is the default camera mode. Use the demo tabs or the mode menu while the camera is active to choose **Light pointer**, **Light ribbon** or **Gestures**. **Start with camera** starts a tour of all three modes beginning with the selected one. A single overhead clap during your turn moves to the next mode. You can also choose a mode directly in the lesson tabs. Close the guide to keep using the camera on your own. In pointing lessons the character has a separate garland that shows the expected response. Aim your forearm toward the garland to light the three nearest bulbs. Aim with both arms to light two groups. Lower your arms to fade the groups out. Clap overhead to cycle through Light pointer → Light ribbon → Gestures → Light pointer. Two chest-level claps within 800 ms cycle the palette in every mode. In Gestures, one clap gathers the lights. Light ribbon fills the bulbs between your hands, or from the opposite end when aiming with one hand.

The local dev server (`npm run dev`) adds **Developer tools** to settings for format previews, fixed-format recording, bulb count, hat height, sensitivity and LED calibration. Production builds omit these controls.

**Gesture sensitivity** adjusts the detection thresholds. Start at 100% and raise it for smaller movements. The app remembers the setting in the browser.

For phone testing, serve the production build over HTTPS. A plain HTTP URL on a laptop's Wi-Fi address does not provide the camera's secure context. In GitHub Settings → Pages, set Source to GitHub Actions once. Each push to `main` runs the tests, builds the site and publishes `dist/` if both steps succeed. To retry manually, select Actions → Deploy Dance Lights → Run workflow on `main`. The build uses relative asset paths for project sites.

Select **Calibrate left / right** to choose where the first LED is from the dancer's position. The simulator displays the LEDs in that orientation so the visible effects follow the gestures. The browser remembers the choice.

## How it works

MediaPipe Pose Landmarker Lite provides one pose per processed frame. Activity comes from joint speed relative to torso size. An independent, smoothed hip-height signal supplies peaks for tempo and phase. The lights respond to activity while a steady series of peaks adds a phase-aligned pulse.

`npm test` exercises motion analysis with synthetic landmarks. The model comes from the [MediaPipe Pose Landmarker model bundle](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker#models). The build serves the model and WASM files alongside the app.

This prototype contains Dance Sync and a virtual light output. Physical WLED control and multiple dancers are future milestones.

## Gesture regression clips

The locally generated gesture gallery (`tests/fixtures/index.html`) shows each synthetic case in its original and mirrored directions, including the two-handed lift starting with either hand. Each clip shows the animated figure, dimmer level, and current lighting response. The tests compare the timing, brightness, and mirrored positions of the effects. The traces start at pose landmarks to isolate motion and lighting from camera detection.

[Gesture regression tests](tests/gesture-regressions.test.ts) cover still arms during a lean, a swipe during a lean, and a trail completing its pass after a short swipe. To generate the gallery and GIFs locally with Pillow installed:

```sh
node --experimental-strip-types scripts/gesture-frames.mjs | python3 scripts/render-gesture-gifs.py
```
