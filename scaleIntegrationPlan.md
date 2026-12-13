# Weighing Scale Auto-Fill Integration Plan

Goal: read live weight from the client's gold weighing scale and auto-fill the
weight field in LabelM, with no native app / installer.

## Decisions (confirmed with maintainer)

| Topic | Decision |
| --- | --- |
| Integration tech | **Web Serial API** in the existing web app |
| Client environment | **Windows PC + Chrome/Edge** at the counter |
| Weight entry UX | **Continuous live reading (red/amber → green) + auto-fill on stable + pause toggle** |
| Scale hardware | **Identified: Adhir Dutt AB-610** (Sana International, Kolkata) — 600 g × 0.01 g, RS-232 DB9 port confirmed in photos (see below) |
| Baud | Default **9600**, dropdown for 1200/2400/4800/9600/19200 + **Auto-detect** button |
| Simulator | **Dev builds only** (`?scale=mock`), mock module lazy-loaded, never in production bundle |
| Fallback | None in v1. RS-232 + USB-serial adapter is the guaranteed path |

Why Web Serial: zero install, works over the already-HTTPS Netlify deployment,
permission persists per origin, and it is a proven approach for scales (Odoo IoT
Web Serial scale module, `serial-nci-scale`, `webapp-hardware-bridge`).

Constraints of Web Serial:

- Chrome / Edge / Opera **desktop** (89+); Firefox 151+ (2026). Not Safari, not
  iPad/Android.
- Requires HTTPS (`localhost` exempt). Netlify deployment already qualifies.
- First connection must be user-initiated (`navigator.serial.requestPort()`);
  afterwards `navigator.serial.getPorts()` returns the granted port so reconnect
  can be automatic.
- Windows must expose the device as a COM port. Web Serial does **not** bypass
  driver requirements.

---

## RS-232 vs USB — what each thing does

The weight data is identical either way: ASCII frames such as
`ST,GS,+00123.45 g\r\n` (ST = stable, GS = gross). The only difference is where
the serial-to-USB conversion happens.

### Path 1: Scale with RS-232 (DB9) port

```
Scale (DB9) ──RS-232 cable──> USB-serial adapter (CH340/FTDI) ──USB──> PC
                                                                        │
                                        Windows creates a virtual COM port
                                                                        │
                                        Chrome Web Serial reads that port
```

- Modern PCs have no DB9 port; the adapter is the translator (RS-232 signals → USB).
- Separate ₹300–1000 cable. CH340 may need a small Windows driver; FTDI usually auto.
- Works with every brand regardless of how their USB is implemented.

### Path 2: Scale with USB port

The translator may already be inside the scale, so no external adapter. But
"USB port" can mean three things:

| USB type | What's inside | Windows sees | Works with this plan? |
| --- | --- | --- | --- |
| USB serial ("USB for computer interface", most common) | Internal CH340/CP210x/FTDI | COM port | **Yes — same as RS-232 path, plain USB cable only** |
| USB HID | Keyboard emulation | Keyboard | No Web Serial; keyboard-capture path (fragile, focus-dependent) |
| USB storage / printer | Pen-drive export or printer | Disk drive / printer | No — not a live interface |

**Summary:** RS-232 + adapter and USB-serial are the *same* pipeline from the
app's perspective — only the location of the conversion chip differs. The
30-second check on the client's PC: plug the scale in, open Device Manager →
**Ports (COM & LPT)**. New COM port = ready; Keyboard/input device = HID; disk =
storage. If no COM port appears, use RS-232 + adapter.

---

## Client scale — identified from photos (received 2026-12-12)

| Item | Detail |
| --- | --- |
| Brand / maker | Adhir Dutt (label: Sana International, Kolkata – 700 006) |
| Model | AB-610 (AB Series) |
| Capacity / readability | 600 g max, d = 10 mg (0.01 g), e = 10 mg, Class II |
| Serial number | AD250874 |
| Interface | **RS-232 via DB9 (D-Sub 9) port — physically present and already cabled** |
| Display / keys | 6-digit LED, grams (shows e.g. 18.10 g); PRINT + comm keys on keypad |
| Power | 9 V / 1 A adapter |
| Manual | Not available online (local rebadged balance) |

Verdict: **compatible** — this is exactly the RS-232 path in this plan. The only extra
hardware is a USB-to-RS-232 adapter (CH340/FTDI, ~₹300–1000). Readability is 0.01 g
(10 mg), not 0.001 g — sufficient for gold jewellery; the app will still accept up to
3 decimals for future 1 mg scales.

Open items for this unit:

- Baud rate and frame format unknown (likely 9600 8N1; 2400/4800 possible). Plan:
  connect adapter, sniff at 9600 → 4800 → 2400, log raw frames, add parser.
- Confirm what the currently attached serial cable connects to (printer/PC?).
- Ask the vendor for the manual or a print sample.
- Set the scale to continuous output if a setup menu exists; otherwise capture
  PRINT-key frames or auto-send-on-stable frames.

---

## Hardware findings (India)

- Jewellery balances sold in India — Essae AX/JX, Contech EMFC, A&D FZ/FX/GX,
  Mettler Toledo JE/JP, Nitiraj, Excell — almost all offer **RS-232 (DB9)**,
  optional USB, at 0.001 g (gold) or 0.01 g readability.
- Typical serial settings: 2400/4800/9600 baud; Essae 9600 8N1, Contech 4800/9600
  8N1, A&D 2400 7E1. Config must be selectable in our settings UI.
- Known ASCII frame formats to support:
  - Essae/GEC/Excell: `ST,GS,+00123.45 g`, `US,NT,-002485 lb`
  - Contech: `+000085.12 g`
  - A&D: `ST,+00123.45 g`
  - Overload/underload frames (`OL`, blank, dashes) must be ignored.
  - Mettler Toledo continuous/SICS: add profile later from the raw-frame log.
- One-time scale menu setup: **continuous output, grams, stable flag on**.
- Caveat: some cheap "USB" ports are printer/pendrive only — Device Manager check
  decides.

---

## Input mode & capture policy (decided)

Scale modes confirmed: **continuous/stream**, **send-on-stable (auto-print)**,
**manual PRINT/key mode**, plus poll/request on some balances. The app pipeline
does not need to know the mode — modes are different frame arrival patterns.

Default (confirmed): **continuous live + auto-fill on stable.**

- Live chip at the weight field: gray = no data, amber/red = settling/unstable,
  green = stable.
- Auto-fill only when green is sustained **~300 ms**, value changed by
  **≥ 0.01 g** since last fill, and weight **> 0**.
- Return-to-zero resets the gate, so the next item captures even at the same weight.
- Typing in the field pauses auto-fill; explicit **Pause** toggle + manual
  **Use weight** button + manual entry always available.
- `OL`, negative, and unstable frames are shown live but never captured.
- Stable-only frames naturally fill on arrival; PRINT-mode frames are intentional
  by definition (verbose print frames need an extraction profile later).

## Simulator (dev builds only)

A browser cannot fake a COM port, so the simulator runs inside the app behind the
same transport interface as Web Serial; only the byte source differs.

```
ScaleSimulatorPanel (dev) ──> MockTransport ──raw frames──> line buffer ──> parser ──> capture gate ──> weight field
Real device               ──> SerialTransport ──bytes───> same pipeline
```

- Enabled with `?scale=mock` in dev builds; mock module is lazy-imported so it is
  excluded from production bundles. Panel toggle included.
- In `npm run dev`, a floating **Scale simulator** launcher is always visible
  (bottom-right); clicking it enables the simulator. It never appears in
  production builds or `npm run preview`.
- Same parser/capture logic as real hardware — no separate code path.

Panel controls:

- Virtual weight input + presets, Place/Remove, settle ramp (~0.8 s) with
  unstable jitter → stable.
- Mode: **continuous / on-stable / print** (with "Press PRINT" button).
- Profile: Essae `ST,GS,+00018.10 g`, Contech `+000018.10 g`,
  A&D `ST,+00018.10 g`, numeric-only.
- Simulated device baud vs selected app baud → mismatch emits garbage bytes;
  match emits valid frames (so auto-detect can be exercised).
- Faults: `OL`, unstable, zero, negative; raw frame log + counters.
- Deterministic mode for unit/Playwright tests.

---

## Fit with the current codebase

- One weight concept only: grams. Entry points:
  - `src/pages/create.tsx:298` — Total Weight (g), currently `step="0.01"`
  - `src/components/labels/LabelEditDialog.tsx:159` — Weight (g), `step="0.001"`
- DB already stores `numeric(10,3)` (`supabase/migrations/20260917023949_labels.sql`),
  so 1 mg precision needs no migration.
- Amount = `round2(weight * rate)` in `src/services/labels.ts`; unchanged.
- Weight display uses `formatAmount` (always 2 decimals) in
  `LabelPrintCard.tsx:214,241` and `documentPdf.ts:177`; add `formatWeight`
  (up to 3 decimals) so 0.001 g labels print correctly.
- Settings page has section-based cards (`LabelPrintingSection` pattern) — scale
  settings card fits the same pattern.
- No Electron/Tauri/serial code exists today. State: Redux draft slice for create,
  local `useState` for dialogs, TanStack Query for server state.

---

## Implementation steps

### 0. Hardware discovery — mostly done

Scale identified (see section above): Adhir Dutt AB-610 with RS-232 DB9 port.
Remaining: buy a DB9→USB adapter (CH340/FTDI), confirm baud/frame format by
sniffing, set the scale to continuous output, and obtain the vendor manual or a
sample printout.

### 1. Serial core — new `src/lib/scale/`

| File | Purpose |
| --- | --- |
| `types.ts` | `ScaleReading`, `SerialConfig`, `ScaleProfile`, `ScaleTransport`, transport status |
| `profiles.ts` | Frame regexes per protocol (Essae/GEC, Contech numeric, A&D, generic auto) |
| `parse.ts` | Line parsing, ST/US + GS/NT flags, unit conversion (kg/ct→g), round to 3 decimals |
| `capture.ts` | Pure capture gate: stable debounce (300 ms), min change (0.01 g), zero reset |
| `transport.ts` | `ScaleTransport` interface shared by serial and mock |
| `serial.ts` | Web Serial singleton: `getPorts()` reuse → `requestPort()`, read loop, `probe()` for baud scan, unplug events, port-busy errors |
| `mockTransport.ts` | Simulated scale engine: modes, profiles, baud mismatch, settling/jitter, faults |
| `baudDetect.ts` | Candidate scan (9600 → 4800 → 2400 → 19200 → 1200, 8N1; 2400 7E1 fallback) |
| `settings.ts` | Per-device localStorage: baud/data/parity/stop, profile, auto-fill, settle time |
| `store.ts` | Module-scope state + subscribers (status, live reading, capture events) shared across routes |
| `src/types/web-serial.d.ts` | Ambient Web Serial types (TS lib.dom lacks `SerialPort`; avoids new dependency) |

Notes:

- Buffer reads and split on `\r\n | \n | \r`.
- Stability: prefer `ST` flag; fallback = same value unchanged ~0.7 s (configurable).
- Ignore near-zero, overload, and duplicate frames.
- Keep one connection across route changes (module-scope singleton + hook subscription).

### 2. React layer

| File | Purpose |
| --- | --- |
| `src/hooks/useWeighingScale.ts` | status, live reading, connect/disconnect, pause, capture events (subscribe to store) |
| `src/components/scale/ScaleStatusChip.tsx` | live red/amber/green chip + pause/use controls |
| `src/components/scale/ScaleSettingsCard.tsx` | Settings section: browser check, connect, live readout, baud select + Auto-detect, profile, auto-fill toggle, raw log |
| `src/components/scale/ScaleSimulatorPanel.tsx` | dev-only simulator panel (weight, mode, profile, device baud, PRINT, faults, log) |
| `src/pages/settings.tsx` | mount the new card |

### 3. Weight field integration

- `src/pages/create.tsx`
  - chip + pause control in the weight field container
  - `step` 0.01 → **0.001**, placeholder `0.000`
  - summary `weight.toFixed(2)` → 3 decimals
  - auto-fill dispatches existing `update({ weight })`
- `src/components/labels/LabelEditDialog.tsx`
  - same chip/capture integration, `form.weight` updated locally
- Capture gate: apply when `stable && weight > 0 && weight !== lastApplied`;
  a return-to-zero reading resets `lastApplied`.
- Auto-pause while the operator is typing; explicit pause toggle always available.
- `src/lib/format.ts`: add `formatWeight` (up to 3 decimals), use in
  `LabelPrintCard.tsx` and `documentPdf.ts` weight rows.

No Supabase schema or service changes required.

### 4. Robustness / failure modes

- Browser unsupported or insecure context → clear message ("Use Chrome/Edge on
  desktop over HTTPS"), hide capture controls.
- Adapter unplugged → status disconnected, auto-reconnect on `navigator.serial`
  connect event / manual retry.
- Connected but no frames for ~3 s → hint to check scale output mode / baud.
- Port busy (another program owns it) → actionable error.
- First-time permission per PC/browser profile → one-time Connect + port picker.

### 5. Verification

- Unit tests: parser frames captured from the client's actual scale (via raw log);
  capture-gate logic (stable, zero reset, pause, duplicate suppression).
- Mock-scale dev mode for UI work.
- `npm run lint`, `npm test`, `npm run build`.
- On-site hardware checklist: 1 g / 5 g / 10 g item → live value matches display →
  stable fills field → amount correct → label print shows 3 decimals.

---

## Client setup checklist

1. Plug the scale (adapter if RS-232); install CH340 driver only if Windows does
   not auto-detect.
2. Scale menu → continuous output, grams, correct baud, stable output on.
3. Open LabelM in Chrome/Edge → Settings → Weighing Scale → Connect → pick COM port.
4. Place item → verify live weight + stable state → weight auto-fills.

---

## Risks

| Risk | Mitigation |
| --- | --- |
| Unknown scale model/protocol | Raw-frame log + profile system; exact model only changes one regex |
| Chrome/Edge desktop only | Confirmed client environment; Safari/tablet would need a local bridge app |
| Port busy (other software) | Clear error; Web Serial cannot share a port |
| Adapter/driver quirks | Recommend FTDI/CH340 with known drivers |
| One-time permission per PC/browser profile | Documented setup step + reconnect button |

## Out of scope (v1)

- Tare/zero commands from the app (easy to add later via raw-frame log)
- Bluetooth scales
- Multiple scales per PC
- Local bridge app for Safari/iPad or unattended auto-start
- Camera/OCR fallback if the scale has no PC port

## Open items

- Baud rate + frame format for the AB-610 → sniff raw frames through the adapter.
- Confirm what the currently attached serial cable connects to (printer/PC).
- Vendor manual or sample printout, if obtainable.

---

## Build status (implemented 2026-12-12)

Landed:

- `src/lib/scale/` — types, parser/profiles (Essae/GEC, Contech numeric, A&D,
  overload), capture gate, Web Serial transport, baud auto-detect, per-device
  settings, global store, mock transport/simulator engine.
- `src/types/web-serial.d.ts` — ambient Web Serial types (no new dependency).
- `src/hooks/useWeighingScale.ts` — store subscription + actions.
- `src/components/scale/` — live status chip (red/amber/green + pause/use),
  Settings "Weighing scale" card (baud dropdown default 9600, frame format,
  auto-detect, auto-fill toggle, raw log, dev simulator toggle), dev simulator
  panel (weight presets, continuous/on-stable/print modes, profile + device baud,
  PRINT, overload).
- Weight entry wired on `src/pages/create.tsx` (auto-fill + manual use + pause +
  0.001 step + 3-decimal summary) and `LabelEditDialog.tsx`.
- `formatWeight` added and used in label/invoice print cards and PDF
  (2–3 decimal weight display).
- Simulator activates with `?scale=mock` in dev builds (lazy-loaded; excluded from
  the production bundle).

Verification:

- 44 scale unit/integration tests: parser formats, unit conversion, overload,
  capture gate (debounce, single-frame modes, zero reset, duplicate suppression),
  baud scan, simulator modes, store + mock end-to-end.
- Full suite: 377 passed, 2 skipped. `tsc -b`, `oxlint`, `npm run build` clean.
- Live browser smoke (Chromium, dev server, stubbed auth): auto-fill 18.1 g from
  continuous mode; on-stable capture; PRINT capture; pause + manual Use;
  auto-detect found a simulated 4800-baud device and connected.

Deferred (hardware week): verify AB-610 real baud/frame with the client's unit,
add Mettler/verbose-print profiles from raw captures, optional tare/zero commands.
