# Vibration and frequency meter

One self-contained page, `index.html`, with no build step. It measures:

- **Vibration** from a phone's motion sensor: main frequency (Hz and per minute), velocity (mm/s RMS), acceleration (m/s² RMS) and displacement (µm pk-pk).
- **Sound frequency** from the microphone.
- **Recorded data** from a CSV (time plus up to 3 acceleration columns) or an audio file.

Motion and microphone access need HTTPS (or `localhost`). Open it in Safari or Chrome on a phone.

## Limits

- Phones usually report motion about 60 times a second, so vibration above about 30 Hz (1,800 rpm) is not visible and can appear at a false lower frequency. Use sound or a high-rate accelerometer CSV for faster machines.
- In simulation with ±4 ms of sensor timing jitter, frequency stayed within 0.01 Hz, but overall RMS read up to 19% off near 30 Hz (7% at 15 Hz). With ±1 ms it stayed within 3%. A phone's own sensor error comes on top.
- Severity zones use ISO 10816-1 limits but a phone covers only part of the 10 to 1,000 Hz band. Treat them as screening only.
- Sound levels are not calibrated.

## Test

    node --test vibration-meter/test.mjs
