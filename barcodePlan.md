# Label Barcode + Year-Based Serial Numbering — Plan

Status: **Planned** (not built yet)
Feature owner request: print a barcode on labels, encode the label serial number, and support scanning it in the app.
Scope decision: **one identifier** — the serial number. There is no separate "label code" field; the barcode is the machine-readable form of the serial.

Related existing code:

- `supabase/migrations/20260920130000_counters.sql` — `counters` table + `next_document_number` RPC
- `supabase/migrations/20260917023949_labels.sql` — `labels.sl_no text not null unique`
- `supabase/migrations/20260928120000_company_settings_and_bulk_print.sql` — latest `generate_invoice_for_customer`, `app_settings`
- `src/services/labels.ts` — label creation + serial allocation
- `src/components/labels/LabelPrintCard.tsx` — shared label markup (preview, dashboard print, bulk print, settings preview)
- `src/lib/documentPdf.ts` — label + invoice PDF export
- `src/components/settings/LabelPrintingSection.tsx` — label options
- `src/components/layout/AppLayout.tsx` — authenticated app shell (scan listener mount point)
- `src/pages/dashboard.tsx` — label search + list
- `src/components/invoices/InvoicePrintCard.tsx`, `src/lib/documentPdf.ts` — invoice line items show label serials

---

## Decisions (confirmed)

| Topic | Decision |
| --- | --- |
| Barcode purpose | Print on labels **and** scan in the app to find/open a label |
| Barcode symbology | **Code 128** |
| Identifier model | **Single identifier**: the serial number. No second "label code" |
| Serial format | `LBL-2026-0001` (labels), `INV-2026-0001` (invoices) |
| Prefix | Fixed `LBL` / `INV`; remove the editable prefix settings |
| Year type | Calendar year (Jan–Dec) |
| Year source | Labels: selected `label_date`. Invoices: issue/generation date in **IST** |
| Counter reset | Per document type **and year** (`label:2026`, `invoice:2026`), starts at `0001` |
| Current year start | Start the current year's bucket at `0001`; existing old-format numbers are untouched |
| Numbering scope | Labels **and** invoices |
| Label placement | Replace the old "SL No." text block with a full-width Code 128 band + human-readable serial |
| Barcode default | `showBarcode = true`, independent of `showSlNo` |
| Scanner type | USB/keyboard-wedge scanner with an **Enter** suffix (assumption) |

---

## 1. Current state and critical finding

Current label numbering:

1. `labelService.create` reads `app_settings.label_prefix` (fallback `LBL`).
2. Calls `next_document_number('label', prefix, 4)`.
3. The RPC increments `counters.kind = 'label'` and returns `LBL-0001`.
4. The label is inserted with `sl_no` (unique).

What is solid:

- The counter upsert (`insert ... on conflict do update`) takes a row lock, so concurrent label creation serializes.
- `labels.sl_no` is `unique` and immutable (billed labels cannot be updated/deleted; the update path never touches `sl_no`).
- A barcode derived from `sl_no` is therefore stable forever.
- Gaps caused by failed inserts after number allocation are normal for serial numbers.

### 1.1 Critical bug: `lpad` truncates after the pad width

PostgreSQL `lpad(string, length, fill)` **truncates** when `string` is longer than `length`:

```sql
lpad('9999', 4, '0')   -> '9999'
lpad('10000', 4, '0')  -> '1000'
lpad('123456', 4, '0') -> '1234'
```

The current function returns `p_prefix || '-' || lpad(next_value::text, p_digits, '0')`.

Consequences:

- The 10,000th label becomes `LBL-1000`, which collides with the existing `sl_no`.
- The insert fails on the unique constraint; every later attempt also collides.
- Label creation is permanently broken from 9,999 labels onward until fixed.
- Invoice numbering has the same bug at 9,999 invoices (`p_digits = 4` in the invoice RPCs).

**Fix is required regardless of the year scheme:**

```sql
lpad(next_value::text, greatest(p_digits, length(next_value::text)), '0')
```

Treat `p_digits` as a **minimum** width, not a cap.

### 1.2 Live counter check (pre-flight)

Before applying the migration, inspect the app's Supabase project:

```sql
select kind, last_value from public.counters order by kind;
select max(sl_no) from public.labels;
```

If `last_value > 9999`, label/invoice creation may already be failing; the fix is urgent. Do not reset counters or rewrite existing numbers — gaps are acceptable and the fix resumes from the current value.

The Supabase project connected to this session did not contain `public.counters`; verify against the actual LabelM project.

---

## 2. Phase 1 — Year-based serial numbering

Implemented first because the barcode layout/payload depends on the final serial format.

### 2.1 SQL migration

New migration (apply order matters; copy the **latest** invoice function body, not an older one):

1. **Fix the legacy function** (keep the signature for transition):

```sql
create or replace function public.next_document_number(
  p_kind text,
  p_prefix text default 'LBL',
  p_digits integer default 4
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  next_value bigint;
begin
  insert into public.counters (kind, last_value)
  values (p_kind, 1)
  on conflict (kind)
  do update set last_value = public.counters.last_value + 1
  returning last_value into next_value;

  return p_prefix || '-' ||
    lpad(next_value::text, greatest(p_digits, length(next_value::text)), '0');
end;
$$;
```

2. **Add the year-aware function**:

```sql
create or replace function public.next_document_number_for_date(
  p_kind text,
  p_prefix text,
  p_effective_date date,
  p_min_digits integer default 4
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year text;
  v_key text;
  v_next bigint;
  v_seq text;
begin
  if p_effective_date is null then
    raise exception 'effective date is required' using errcode = '22023';
  end if;

  v_year := to_char(p_effective_date, 'YYYY');
  v_key := p_kind || ':' || v_year;

  insert into public.counters (kind, last_value)
  values (v_key, 1)
  on conflict (kind)
  do update set last_value = public.counters.last_value + 1
  returning last_value into v_next;

  v_seq := lpad(v_next::text, greatest(p_min_digits, length(v_next::text)), '0');
  return p_prefix || '-' || v_year || '-' || v_seq;
end;
$$;

revoke execute on function public.next_document_number_for_date(text, text, date, integer)
  from public, anon;
grant execute on function public.next_document_number_for_date(text, text, date, integer)
  to authenticated;
```

Notes:

- Counter keys are `label:2026`, `invoice:2026`; `counters.kind` is `text primary key`, so no schema change.
- Old `label`/`invoice` counter rows remain frozen; the new keys start at 1.
- The upsert remains atomic, so concurrent callers in the same year serialize.
- Different years use different rows, so a year rollover does not block or collide.
- Backdated labels can reopen a prior year's bucket (intended; the label date decides).

3. **Recreate `generate_invoice_for_customer`** from the latest definition (`20260928120000_company_settings_and_bulk_print.sql`) with two changes:
   - Remove the `app_settings.invoice_prefix` lookup and `v_invoice_prefix`.
   - Allocate the number with:

```sql
v_invoice_number := public.next_document_number_for_date(
  'invoice',
  'INV',
  (now() at time zone 'Asia/Kolkata')::date,
  4
);
```

Keep everything else: period overlap guard, label lock, company/customer snapshots, due date, return shape, grants. The bulk function `generate_invoices_for_period` calls this function and needs no change.

The old `next_document_number` remains available during the frontend rollout, so an unrefreshed client can still create old-format labels. Remove it in a later cleanup once no client uses it.

### 2.2 Label service

In `src/services/labels.ts`:

- Remove the `app_settings.label_prefix` query.
- Call:

```ts
const { data: slNo, error: slErr } = await supabase.rpc('next_document_number_for_date', {
  p_kind: 'label',
  p_prefix: 'LBL',
  p_effective_date: input.date,
  p_min_digits: 4,
})
```

- Keep the insert unchanged (`sl_no: slNo`, date, weight, rate, amount).

### 2.3 Settings cleanup

- Remove `labelPrefix` / `invoicePrefix` from `AppSettings` and `AppSettingsInput` (`src/lib/types.ts`).
- Remove them from `settingsService` row mapping, `SETTINGS_COLUMNS`, and the upsert (`src/services/settings.ts`).
- Keep the DB columns `app_settings.label_prefix` / `invoice_prefix` unused for backward compatibility; do not drop them in this change.
- Remove the two prefix inputs from `LabelPrintingSection` and replace the summary tiles with read-only format hints, e.g.:
  - `Label no. format: LBL-YYYY-####`
  - `Invoice no. format: INV-YYYY-####`
- Update the create-label summary hint in `src/pages/create.tsx`:
  - `Auto (LBL-YYYY-####)`
- Update the settings service tests and any component tests.

### 2.4 Layout for the longer serial

The serial grows from `LBL-0127` (8 chars) to `LBL-2026-0001` (13 chars). Update:

- **Dashboard SL column** (`src/pages/dashboard.tsx` row grid):
  - `lg`: `6rem` -> `7rem`; `xl`: `7rem` -> `8rem` (or allow a controlled wrap). Verify `#LBL-2026-0001` does not overflow.
- **Invoice print card** (`src/components/invoices/InvoicePrintCard.tsx`):
  - `Sl No` header is `w-12`; widen it (e.g. `w-28`/`w-32`) and verify the other columns.
- **Invoice PDF** (`src/lib/documentPdf.ts`, `drawInvoice`):
  - The SL column currently starts at `left` and DATE starts at `left + 20` (20mm).
  - Widen the SL/date columns (e.g. SL ~30-32mm, then rebalance DATE/WEIGHT/RATE/AMOUNT) and verify the totals/right alignment on A4.
- **Label card serial text** already fits: 13 chars at the mono label font is ~17mm inside the 40mm printable width.
- Update `src/components/labels/labelDummyData.ts` to `LBL-2026-0865`.

### 2.5 Phase 1 tests

- **SQL boundary checks** (run in a transaction and roll back):

```sql
begin;
select public.next_document_number_for_date('label', 'LBL', '2026-12-31', 4); -- LBL-2026-0001
select public.next_document_number_for_date('label', 'LBL', '2026-12-31', 4); -- LBL-2026-0002
select public.next_document_number_for_date('label', 'LBL', '2027-01-01', 4); -- LBL-2027-0001
select public.next_document_number_for_date('label', 'LBL', '2025-06-01', 4); -- LBL-2025-0001 (backdated)
rollback;
```

```sql
begin;
update public.counters set last_value = 9998 where kind = 'label:2026';
select public.next_document_number_for_date('label', 'LBL', '2026-12-31', 4); -- LBL-2026-9999
select public.next_document_number_for_date('label', 'LBL', '2026-12-31', 4); -- LBL-2026-10000
rollback;
```

Repeat the overflow check for `invoice:2026` and verify the legacy function with the same `lpad` fix.

- **Unit tests**:
  - `labels.test.ts`: create calls `next_document_number_for_date` with `p_kind`, `p_prefix`, `p_effective_date`, `p_min_digits`; no app-settings prefix fetch.
  - `settings.test.ts`: modified row shape/mapping/upsert without the prefix fields.
  - Component tests: create-page hint, settings summary.
- **E2E**:
  - Created label matches `/^LBL-\d{4}-\d{4}$/` with the selected date's year.
  - Generated invoice matches `/^INV-\d{4}-\d{4}$/`.
  - Existing `/LBL-/` selectors continue to work.

---

## 3. Phase 2 — Barcode rendering + scan

### 3.1 Dependency and helpers

- Add `jsbarcode` (3.12.x; ships its own TypeScript types).
- New `src/lib/barcode.ts`:
  - `BARCODE_FORMAT = 'CODE128'`.
  - Validation: `^[A-Za-z0-9-]{1,32}$` (Code 128 supports letters, digits and hyphen).
  - `barcodeSvgMarkup(value, opts)`:
    - Creates a detached SVG with `document.createElementNS`.
    - Calls `JsBarcode(svg, value, { format: 'CODE128', displayValue: false, margin, width, height })`.
    - Sets a `viewBox`, removes fixed width/height, sets `preserveAspectRatio`, returns `svg.outerHTML`.
    - Synchronous — important because bulk print renders a hidden area and calls `window.print()` immediately after the state commit.
  - `barcodePngDataUrl(value, opts)`:
    - Offscreen canvas -> `JsBarcode` -> `canvas.toDataURL('image/png')`.
    - Returns `{ dataUrl, widthPx, heightPx }` so the PDF can preserve the aspect ratio.
  - Invalid values return `null`; callers fall back to the human-readable serial text.
- New `src/components/labels/LabelBarcode.tsx`:
  - Props: `value`, optional `className`.
  - Renders the generated SVG markup in a wrapper with `role="img"` and an accessible label.
  - Degrades to nothing when the value is invalid; `LabelPrintCard` then shows the old serial text block.
- No new database column; the barcode is always derived from `sl_no`.

### 3.2 Label options and settings

- Add `showBarcode: boolean` to `LabelOptions` (`src/lib/types.ts`).
- `DEFAULT_LABEL_OPTIONS` sets it to `true`.
- `resolveLabelOptions` inherits it from defaults for existing JSONB rows — no migration needed for the toggle.
- Barcode and SL No are independent toggles:
  - Any combination of the two can be enabled, including barcode-only.
  - Render gate for the barcode is `showBarcode && valid value`.
  - The human-readable serial under the barcode and the standalone serial box are gated by `showSlNo`.
- Add `{ key: 'showBarcode', label: 'Barcode' }` to `LABEL_TOGGLES` in `LabelPrintingSection`.
- `ScaledLabelPreview` uses `LabelPrintCard`, so the settings preview shows the barcode automatically.
- Existing labels start printing barcodes once deployed because `showBarcode` defaults to true. Confirm with the client before rollout.

### 3.3 Label layout

`LabelPrintCard` is shared by preview, dashboard one-click print, bulk print, settings preview, and label PDF export.

- When barcode is enabled:
  - Remove the old serial box from the customer row.
  - Render a full-width band containing the Code 128 barcode + human-readable serial underneath (mono, same/slightly smaller than the old serial style).
- Square/portrait layout:
  - Add the barcode band below the customer row.
  - Compact the header and metric spacing for 50x50mm. Do not reserve empty phone/address slots in barcode mode; the barcode is a new layout variant.
  - Verify the 50x50mm default still fits without clipping.
- Landscape layout:
  - Convert the outer layout to a column: existing two-column row + full-width barcode band underneath.
  - Remove the `SL:` text from the left-column footer; keep the date there.
- When barcode is disabled or the value is invalid:
  - Keep the current serial text box exactly as today.
- Print CSS:
  - SVG bars use `fill`, not `color`, so the existing `#area * { color: #000 !important }` rule does not break the barcode.
  - The synchronous SVG render avoids the hidden-print-area timing problem.
- Barcode width check:
  - `LBL-2026-0001` (13 chars) fits about 36mm at a 0.25mm module including quiet zones, inside the 40mm printable width of a 50x50mm label.
  - Code 128 auto-mode compresses digit runs (subset C), so 5-8 digit counters stay compact.

### 3.4 Label PDF

`src/lib/documentPdf.ts`, `drawLabel`:

- When barcode is enabled, replace the serial box with a barcode zone:
  - Generate the PNG once per label via `barcodePngDataUrl`.
  - Draw with `doc.addImage(..., 'PNG', x, y, w, h)` preserving the image aspect ratio.
  - Draw the human-readable serial under the barcode.
- Adjust the fixed zone heights/gaps so 50x50mm remains one page:
  - Starting point: header ~8.5s, customer ~5.5s, barcode ~7.5s, metrics ~10.2s, total ~6.2s; verify against the existing gap calculation.
- If barcode is disabled, keep the current PDF layout exactly.
- In unit tests, mock `barcodePngDataUrl` (jsdom canvas is not implemented) and assert `addImage` is called only when the barcode is enabled.

### 3.5 Scan-to-open

- `src/services/labels.ts`: add `getBySlNo(slNo)`:
  - `select(LABEL_COLUMNS).eq('sl_no', slNo).maybeSingle()`.
  - Return `Label | null`.
- New `src/hooks/useBarcodeScanner.ts`:
  - Listens on `window` for `keydown`.
  - Ignores modifier keys, composition events, and focused text inputs/textarea/select/contentEditable.
  - Buffers printable characters; resets on an inter-key gap (e.g. >100ms) or total duration (>1s).
  - On `Enter`, if the buffer is at least 4 chars, calls `onScan(buffer)`, clears the buffer and prevents the default action.
  - Duplicate guard: ignore the same value within ~1.5s.
  - Cleans up the listener on unmount.
- New listener in `src/components/layout/AppLayout.tsx`:
  - `useBarcodeScanner(async (value) => { const label = await labelService.getBySlNo(value); if (label) navigate('/preview/' + label.id); else toast.error(...) })`.
  - Covers the whole authenticated app, not just the dashboard.
- Dashboard search (`src/pages/dashboard.tsx`):
  - On `Enter`, try an exact `getBySlNo(query)` lookup first and navigate if found; otherwise leave normal search behavior.
  - This also makes scanning into the focused search field work, while the global listener covers body focus.
- Limitation to document: a scan while another input (e.g. weight) is focused is ignored; a dedicated scan modal can be added later if the client needs scanning from any field.
- Assumption: the scanner emits **Enter** after the barcode. If it emits Tab or another terminator, adjust the hook.

### 3.6 Phase 2 tests

- Unit:
  - `barcode.test.ts`: validation, SVG markup contains bars, invalid values return null, PNG helper returns dimensions (mock jsbarcode/canvas as needed).
  - `LabelBarcode.test.tsx`: renders `role="img"`, fallback behavior.
  - `documentOptions.test.ts`: `showBarcode` default/merge.
  - `LabelPrintCard.test.tsx`: barcode on/off, independent `showSlNo` combinations, landscape variant, invalid serial fallback, human-readable serial.
  - `documentPdf.test.ts`: `addImage` when enabled, none when disabled; serial text still present.
  - `labels.test.ts`: `getBySlNo` exact lookup mapping.
  - `useBarcodeScanner.test.tsx`: rapid buffer + Enter, ignores inputs, ignores slow typing, duplicate guard.
  - Dashboard test: Enter on exact serial navigates.
  - Update `LabelOptions` fixtures that now need `showBarcode`.
- E2E (`e2e/barcode.spec.ts`):
  - Create a label through the UI; assert the preview shows the barcode and `LBL-YYYY-####`.
  - Simulate rapid keyboard input + Enter on the dashboard; assert `/preview/:id`.
  - Assert the existing print flows still render the barcode (DOM presence in the hidden print area).
- Manual:
  - Print a 50x50mm label on the real Zebra printer.
  - Scan it with the real scanner; confirm the correct label opens.
  - Repeat from the downloaded PDF.
  - Verify `LBL-2026-0001` is scannable; if the module becomes too dense, reduce the serial length or require a larger label.

---

## 4. Rollout

1. Check the app's hosted `public.counters` and `labels` data (see 1.2).
2. Apply the Phase 1 migration:
   - old `next_document_number` lpad fix
   - new `next_document_number_for_date`
   - recreates `generate_invoice_for_customer` with the new invoice format
3. Deploy the frontend:
   - labels call the new RPC
   - settings prefix fields removed
   - layout updates
   - barcode + scan
4. Verify:
   - create a label -> `LBL-YYYY-####`
   - generate an invoice -> `INV-YYYY-####`
   - old labels/invoices still display and search correctly
   - print + scan on real hardware
5. Later cleanup: remove the legacy `next_document_number` once no unrefreshed client can call it; optionally drop the unused `app_settings` prefix columns.

Existing data is not rewritten. Old `LBL-0127` / `INV-0057` numbers remain valid. New-format numbers start at 0001 for the current calendar year. Today (Dec 2026) means the 2026 bucket only runs for a few weeks before `LBL-2027-0001`.

---

## 5. Assumptions / risks / out of scope

Assumptions:

- Single workspace/single tenant; one global counter per document type per year.
- Calendar year, not Indian financial year. IST is used for the invoice issue date.
- USB keyboard-wedge scanner with an Enter suffix.
- The client's printer can render a 0.25mm Code 128 module at 203dpi (2 dots). The real print/scan test is the final gate.

Risks:

- 50x50mm layout is tight with the barcode; compact header/metrics and verify on the real printer.
- Longer serials can overflow the dashboard/invoice tables; the layout updates are mandatory.
- If a year produces a very large counter (7+ digits), the barcode module narrows; dynamic fitting plus testing covers normal volume.
- Backdated labels reopen a prior year's counter by design.
- Scanning while a text input is focused is ignored (safety), except the dashboard search field.

Out of scope:

- A separate "label code" identifier alongside the serial.
- QR / Code 39 / 2D codes.
- Barcodes on invoices (only label serials appear in invoice line items).
- Native ZPL barcode printing.
- Per-customer or per-batch serial sequences.
- Rewriting historical label/invoice numbers.

---

## 6. Files

New:

- `supabase/migrations/YYYYMMDDHHMMSS_year_serial_numbering.sql`
- `src/lib/barcode.ts`
- `src/components/labels/LabelBarcode.tsx`
- `src/hooks/useBarcodeScanner.ts`
- Tests: `src/lib/__tests__/barcode.test.ts`, `src/components/labels/__tests__/LabelBarcode.test.tsx`, `src/hooks/__tests__/useBarcodeScanner.test.tsx`, `e2e/barcode.spec.ts`

Modified:

- `package.json`, `package-lock.json` (`jsbarcode`)
- `supabase/migrations/...` latest invoice function recreation
- `src/lib/types.ts`, `src/lib/documentOptions.ts`, `src/lib/documentPdf.ts`
- `src/services/labels.ts`, `src/services/settings.ts`
- `src/components/labels/LabelPrintCard.tsx`, `src/components/labels/labelDummyData.ts`
- `src/components/settings/LabelPrintingSection.tsx`
- `src/components/layout/AppLayout.tsx`
- `src/pages/dashboard.tsx`, `src/pages/create.tsx`
- `src/components/invoices/InvoicePrintCard.tsx`
- Tests: `documentOptions.test.ts`, `documentPdf.test.ts`, `LabelPrintCard.test.tsx`, `labels.test.ts`, `settings.test.ts`, dashboard tests

Verification commands:

```bash
npm test
npm run lint
npm run build
npm run test:e2e
```
