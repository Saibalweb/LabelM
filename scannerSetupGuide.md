# Barcode Scanner — Desktop Setup & Test Guide

Scope: connect a USB barcode scanner to a desktop, configure it for LabelM, and verify scanning both on screen and from printed labels.

The app expects a **USB keyboard-wedge/HID scanner** that sends the full serial number followed by **Enter (CR)**. The barcode on each label encodes the stored `labels.sl_no` value exactly, including the prefix (e.g. `LBL-0127`).

---

## 1. Connect and configure the scanner

1. Use a USB **keyboard-wedge/HID** barcode scanner that supports **Code 128**. Do not use “USB virtual COM/serial” mode.
2. Plug it into the desktop USB port. Windows/macOS/Linux recognize it as a keyboard; no driver is normally required.
3. Configure it with the scanner’s manual/config barcodes or vendor configuration tool:
   - Mode: **USB HID Keyboard / Keyboard Wedge**
   - Keyboard layout: **US English**
   - Code 128: **enabled**
   - Prefix: **none**
   - Suffix/terminator: **Enter (CR)**
   - Character delay: default/none
4. Open a plain text editor (Notepad/TextEdit) and scan any label.
   - Expected: the full serial appears, e.g. `LBL-0127`
   - Expected: the scanner immediately sends Enter/newline

If this works, the scanner is correctly configured.

---

## 2. Test in the desktop app

5. Start the app and keep the browser tab focused:

   ```bash
   npm run dev
   ```

6. Log in and open the **Dashboard / Recent Labels** page.
7. **Search-box test:** click the search bar, then scan a label. The exact SL No is filled and Enter opens the label preview.
8. **Scan-from-anywhere test:** click a blank part of the page (not an input), then scan. The matching label opens automatically.
9. If it does not open:
   - Confirm the scanned value exactly matches the stored `sl_no`, including prefix and hyphens.
   - Confirm the scanner suffix is Enter/CR, not Tab or nothing.
   - Make sure the browser tab is focused.
   - Make sure focus is not inside another input such as weight/customer search. Global scanning is intentionally ignored in editable fields.
   - Scans slower than 100 ms between characters or longer than 1 second total do not trigger the global listener. The dashboard search box still works at any typing speed.
   - Repeated scans of the same value within 1.5 seconds are ignored by design.

---

## 3. Test printed and PDF labels

10. Create a label, open its preview, and print it on the real Zebra printer at the configured size (e.g. 50×50 mm).
11. Scan the printed label into Notepad first — verify the serial matches exactly.
12. Scan it inside the app and confirm the correct preview opens.
13. Download the label PDF, print it, and repeat the scan test.
14. If printed scans fail:
   - Increase the label size or barcode height/module width.
   - Verify the barcode is Code 128 and the quiet zones are intact.
   - Check print quality/darkness and avoid browser “fit to page” scaling.
   - Confirm the label is not clipped.

---

## Notes

- No code changes are required for a standard USB keyboard-wedge scanner using an Enter/CR suffix.
- The scanner must be connected and the LabelM browser tab focused; scans go to whichever desktop application has focus.
- Because the prefix is part of the stored serial, changing the numbering prefix later does not break old labels or their barcodes.
- Typing only the numeric part (e.g. `0127`) in the dashboard search still finds `LBL-0127` through normal partial filtering, but Enter will only auto-open on an exact serial match.
