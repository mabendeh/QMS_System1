# Body vibration check-in

One self-contained page, `index.html`, with no build step. Open it over HTTPS in Safari or Chrome on a phone.

- **Pulse:** fingertip over the back camera, 25 seconds. Frames are reduced to an average colour on the device; no image is stored.
- **Breathing** (and a rough heartbeat if the camera step is skipped): phone resting on the chest, 50 seconds.
- **Hand tremor:** phone held out, 15 seconds.
- **State:** each signal counts as higher, lower or the same, against general adult resting ranges at first and against the person's own median after three readings. Feelings come only from two self-ratings.

Not a medical device, and it does not detect emotions or any "energy" frequency. Tested on simulated signals only.

    node --test body-check/test.mjs
