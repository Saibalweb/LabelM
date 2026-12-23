# Real-Scale Test Runbook — Adhir Dutt AB-610

Verification guide for the weighing-scale auto-fill feature using the real
balance connected over RS-232 / USB-serial.

- Related plan: [scaleIntegrationPlan.md](./scaleIntegrationPlan.md)
- App pipeline: `src/lib/scale/` (parser → capture gate → weight field)
- No code changes are needed for this run. Serial access is local to the PC;
  Cloudflare/prod only supplies the HTTPS page.

## A. Before you start (hardware)

1. Connect DB9 → USB-RS-232 adapter (CH340/FTDI). Plug directly into the PC,
   not through a hub.
2. Confirm the OS sees a serial port:
   - Windows: Device Manager → **Ports (COM & LPT)** → e.g. `COM3`. Install the
     CH340 driver only if it does not appear.
   - Linux: `ls /dev/ttyUSB* /dev/ttyACM*`; add yourself to `dialout`
     (`sudo usermod -aG dialout $USER`, then re-login) and remove port grabbers
     (Ubuntu's `brltty` is a common culprit).
3. Close vendor scale software, print utilities, and any other tab/app that may
   hold the port — Web Serial cannot share it.
4. Power the scale, level it, press **zero/tare** with an empty pan, and confirm
   the unit is **g**.
5. Have test weights ready: 1 g, 5 g, 10 g, 18.1 g (or known jewellery pieces).

## B. Scale menu configuration

1. Enable PC/communication output. Preferred: **continuous stream**;
   alternatives: send-on-stable or manual **PRINT** key mode (both supported).
2. Set **9600 baud, 8N1** first (AB-610 default is unknown; fallbacks
   4800 / 2400 / 19200 / 1200).
3. Enable the **stable flag** (ST) if the menu has it; unit **grams**.
4. Without a manual, skip ahead — the app's raw log reveals the actual frame
   format and baud.

## C. App setup

- [ ] Use **Chrome or Edge desktop** at `npm run dev` (localhost) or the HTTPS
      deployment.
- [ ] Turn **off** the simulator: Settings → Weighing scale → **Scale simulator**
      switch off; remove `?scale=mock` from the URL (it persists in
      `localStorage` otherwise).
- [ ] Open **Settings → Weighing scale**.
- [ ] Click **Connect scale** → select the COM port in the browser dialog
      (first-time manual step; permission is remembered per origin).
- [ ] Frame format: try **Auto-detect format**; then **Auto-detect baud** if no
      frames arrive.
- [ ] Confirm **Auto-fill when stable** is on and **Connect automatically on
      Create** is on (default).
- [ ] Keep the **Raw serial log** open — main diagnostic.

Success looks like lines such as `ST,GS,+00018.10 g` (Essae),
`ST,+00018.10 g` (A&D), or `+00018.10 g` (numeric), with the chip going
gray → amber **Weighing…** → green **Stable**.

## D. Create-page functional tests

- [ ] Create → pick a customer with a rate.
- [ ] Place 1 g → live value matches the scale display → field auto-fills after
      ~300 ms stable → Amount = weight × rate.
- [ ] Remove the item → **weight field stays** (intended). Place the same weight
      again → it refills (zero reset works).
- [ ] Place a different weight → field updates; repeated stable frames of the
      same value do not spam the field.
- [ ] **Pause** → place a new weight → field unchanged; click **Use** → current
      live reading is applied; resume auto-fill.
- [ ] Overload the pan → chip shows **Overload OL**, Use disabled; remove →
      normal capture resumes.
- [ ] Click into the weight field and type → auto-fill pauses while focused;
      blur → resumes.
- [ ] **Generate Label** → preview shows weight (up to 3 decimals) and correct
      amount → print label/PDF → verify WEIGHT and SL No.
- [ ] Repeat via **Edit weight** on an existing label (dialog also supports
      scale auto-fill).
- [ ] Reload the app, navigate to **Create** → with a previously granted port
      and the toggle on, it reconnects with no click (auto-connect). Turn the
      toggle off → reload → stays disconnected.

## E. Accuracy and edge cases

- Compare app vs scale display at 1 / 5 / 10 / 18.1 g: expect exact match
  (scale resolution 0.01 g; the app accepts 0.001 g).
- `OL`, negative, and unstable frames are shown live but never captured — verify
  they do not change the field.
- Changes smaller than 0.01 g are intentionally ignored (`minDeltaG`).
- Multiple granted ports: the app picks the first one; if wrong, revoke extra
  serial permissions (Chrome `chrome://settings/content/serialPorts`) or use a
  dedicated browser profile.
- If frames are garbled or absent: baud/parity mismatch or the scale is not in
  PC mode. If lines differ from all three profiles, copy raw log lines — a new
  parser profile is a small code change.

## F. Troubleshooting quick map

| Symptom | Cause / fix |
| --- | --- |
| No **Connect scale** button | Firefox/Safari or non-HTTPS (use Chrome/Edge, HTTPS or localhost) |
| No COM port in picker | Adapter driver missing / bad cable (`ls /dev/ttyUSB*` on Linux) |
| `NotFoundError` | Port picker dismissed without selection |
| `InvalidStateError` / port busy | Another app/tab owns the port — close it, retry |
| Connected, no data | Scale not streaming, wrong baud, wrong mode (press PRINT for key mode) |
| `Weighing…` never goes green | Scale does not send ST, or stream is too slow; try PRINT/on-stable mode |
| Wrong magnitude | Unit mismatch (`kg` vs `g`) or wrong frame profile |

## G. Safety for prod testing

- Genuine labels/amounts will be written to the production DB — use a test
  customer or coordinate cleanup with the owner. Weight only leaves the PC when
  you click Generate.
- Do one dry run on staging/local first. The on-site pass should be:
  1 g / 5 g / 10 g item → live value matches → stable fills → amount correct →
  label prints 3-decimal weight (`scaleIntegrationPlan.md` acceptance checklist).

## H. Evidence to capture if something fails

1. Raw serial log lines (copy from the app).
2. Chip state (gray / amber / green / overload).
3. Chosen baud and frame profile.
4. Scale output mode (continuous / on-stable / PRINT).
5. Browser + OS + adapter model (CH340/FTDI).

That is enough to diagnose or add a profile without further hardware guesswork.
