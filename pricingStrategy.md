# LabelM (Maira Cam 3D) — Pricing & Negotiation Strategy

Status: working strategy
Context: one-off bespoke build; client in Kolkata; competitor quoting ₹50k with
"1 year free"; infra burn ₹40–50k/yr; first freelance project — reference value
is high.

---

## 1. Situation read

- **₹50k + "1 year free" is an anchor, not a price.** A competitor (or a
  friend-of-a-friend) dropped a number with no written scope — a common
  negotiating tactic. Their offer is either a template missing the hard parts
  (scale RS-232 integration, DLT SMS, invoice/dues ledger, staff roles) or a
  price that jumps in year 2.
- **Do not price this app off the infra bill.** ₹40–50k is the *fixed platform
  cost*, not this client's cost. Cost-plus pricing for one client = zero profit.
  Price on value; ensure annual revenue > infra + support time.
- **What was built is not a "label app".** Weight → barcode label → invoice →
  dues → SMS → staff roles is the entire counter workflow. Switching costs after
  go-live are high (re-labeling stock, retraining staff, migrating data). That is
  real value, and it means the client must evaluate carefully *now*.

### Positioning statement

> "LabelM isn't a label printer — it's your counter workflow in one pass: live
> weight from your AB-610 scale, a barcode label in seconds, an invoice that
> updates dues automatically, and an SMS invoice to the customer. Your staff get
> role-based access, your data is backed up daily, and one person owns the whole
> system — hardware, software, and SMS compliance."

Differentiators a ₹50k project cannot credibly cover:

1. **Weighing-scale integration** — Web Serial, baud auto-detect, stable-weight
   auto-fill. This is the hard part and the reason to trust a specialist over a
   template shop.
2. **DLT-compliant SMS + invoice flow.**
3. **Invoice / dues / partial-payment ledger + bulk operations.**
4. **Roles, invites, RLS-safe access** for staff.
5. **Data migration + training + post-launch support** — one throat to choke.

---

## 2. Revised pricing (one-off bespoke build)

Two packaging options that land at the same money — pick whichever closes the
client. **Option A** collects year 1 upfront; **Option B** lowers the upfront
and spreads the AMC monthly.

### Option A — All-inclusive year 1 + annual AMC (full upfront)

| Item | Ask | Launch / reference price | Floor |
| --- | --- | --- | --- |
| One-time build (SLNO + SMS/invoice integration, scale, branding, data import, training, 12 months hosting + support) | **₹1,45,000** | **₹1,15,000** | **₹90,000** |
| Year 2+ AMC (hosting, backups, support, minor changes) | ₹54,000/yr, +5%/yr | ₹48,000/yr | ₹48,000/yr |
| SMS | Prepaid wallet, cost + 20–25% | same | same |
| DLT registration | ₹5,000 pass-through, one-time | same | same |

- **Payment schedule:** 40% on signing / 40% on UAT acceptance at go-live / 20%
  after 30 days live.
- **Quote validity:** 10 working days.
- **GST:** add 18% on top if registered.
- **Why not below ₹90k:** infra alone is ~₹30k/yr even after rightsizing; a ₹50k
  total means months of free work and a loss on support.

### Option B — Build fee + monthly AMC (lower upfront)

Same totals, split cash flow. A good closing tool for an SME, but structure it
as **project fee + monthly AMC** — never "pay everything monthly."

| Component | Ask | Launch / reference | Floor |
| --- | --- | --- | --- |
| One-time build fee (scale, SLNO, SMS/invoice setup, migration, training) | **₹95,000** | **₹75,000** | **₹65,000** |
| AMC — monthly (hosting, backups, support, minor changes) | **₹4,000/mo** | **₹3,500/mo** | **₹3,500/mo** |
| **Year-1 total (build + 12 months AMC)** | **₹1,43,000** | **₹1,17,000** | **₹1,07,000** |
| Year 2+ | ₹4,000/mo +5%/yr | ₹3,500/mo +5%/yr | ₹3,500/mo +5%/yr |

- **Build fee schedule:** 40% on signing / 40% on UAT acceptance at go-live / 20%
  after 30 days live — this is the upfront money.
- **AMC starts after go-live + 30-day warranty** (no "free year"); first invoice
  in month 2.
- **SMS:** prepaid wallet (pass-through + 20–25%); **DLT:** ₹5,000 one-time
  pass-through.
- **Annual prepay option:** pay 12 months for the price of ~11 (~10% off) — many
  clients take it; if they choose monthly, you still win.
- **Quote validity:** 10 working days. **GST:** +18% on top if registered.

#### Safeguards for the monthly model

1. **Never roll the build fee into monthly payments.** Build work happens before
   go-live; if the build is unpaid monthly, the client has the app and the
   leverage flips to them.
2. **12-month minimum AMC term**, signed, with **UPI Autopay / standing
   instruction or 12 post-dated cheques**. No autopay → bill **quarterly in
   advance** instead.
3. **Keep hosting in your account in year 1** so non-payment has a remedy
   (suspend after notice). Put the suspension clause in the contract.
4. **AMC scope frozen in writing:** bug fixes, hosting, support, 2–4 hrs/month
   minor changes. New features = change order. Monthly payers are the most prone
   to "since I pay every month, can you just add X."
5. **Do not advertise only "₹3,500/month"** — it invites comparison with generic
   billing apps. Always present the one-time build + monthly service as two
   separate things.
6. **The reference discount still applies to the build fee** (₹95,000 → ₹75,000)
   in exchange for the same reference package in §3.

#### Script to use

> "The system is a one-time ₹75,000 build — paid 40% to start, 40% when it passes
> your acceptance test on your scale, 20% after 30 days live. The ₹3,500/month is
> only for hosting, backups, support and minor changes, billed monthly with a
> 12-month minimum. If you prefer, pay the AMC annually and get about 10% off."

If they still want to reduce the upfront, **reduce scope** (e.g., defer SMS) —
not the build fee.

### Choosing between A and B

- Prefer **Option A** if the client can pay — more cash upfront, less collection
  risk, one invoice a year.
- Offer **Option B** when the upfront number is the blocker — it lowers the entry
  cost without lowering the total, and reframes the competitor's "₹50k" into a
  monthly comparison you control.
- Both options share the same floor economics; never combine the Option B low
  upfront with a discounted annual AMC.

### Ground rules

- No SaaS tiers — one scope, one product (Option A/B is only payment packaging).
- Never reveal the app is "almost finished." Present it as ready to deploy, with
  the final SLNO + SMS integration included in the delivery timeline.
- Never bundle a "free year." Offer a **launch/reference discount** instead.

---

## 3. The reference package (what the discount buys)

Frame it as **"launch client pricing"**, not charity:

> "You're my first client in this space. I'm giving you a launch price of
> ₹1,15,000 instead of ₹1,45,000 in exchange for a proper reference — that's the
> only reason the discount exists."

Get in writing:

1. Named written testimonial + Google review + LinkedIn recommendation
2. 30–60 sec video testimonial (phone video is fine)
3. Case study rights — screenshots/screens, data redacted, 30-day post-go-live
   embargo
4. Permission to reference them by name/industry in proposals
5. **2 warm introductions** to similar businesses
6. Payment on agreed dates

If they won't agree to the reference package, **remove the discount** — the price
goes back to ₹1,45,000.

---

## 4. Negotiation sequence (in this order)

1. **Demo first — 20 minutes, at their counter, their scale, their product.**
   Print a label, scan it, generate an invoice, show dues update, send one SMS to
   your own number. Price discussion only after this.
2. **Ask for the competitor's scope in writing, once.** Then stop discussing it:
   > "I can't price against a verbal number. Get their written scope — if it
   > includes scale integration, DLT SMS, invoices with partial payments/dues,
   > staff roles, data migration, training, and 12 months support, I'll match it.
   > Otherwise here's what I'm delivering and what it costs."
3. **Use the unknown year-2 price as the client's homework** — it is their
   argument to validate, not ours:
   > "You're buying this for 5+ years, so compare 3-year cost, not year 1. Ask
   > them: What's the annual charge from year 2? Who supports billing if it fails
   > at 8pm? Will they demo on your AB-610 before you pay?"
4. **If they push after the demo:** give terms, not price — extra counter,
   3 months SMS credit, priority support. Never cut the headline twice.
5. **If they stall:** paid pilot — ₹25,000 for 30 days on one counter, fully
   credited to the contract if they sign. Beats the ₹50k bluff without lowering
   the anchor.

### The ₹50k counter-script (verbatim)

> "Before we compare prices, please get their offer in writing. I'll match any
> quote that includes: live weight capture from your AB-610 scale, Code-128
> labels, bulk printing, invoices with partial payments and dues, DLT-compliant
> SMS, staff roles, data migration, training, and 12 months of support. If their
> ₹50k includes all that, take it. But ask them three things: what is their
> annual charge from year 2, who responds when billing stops at 8pm, and will
> they demo on your actual scale before you pay?"

---

## 5. Contract essentials (bespoke, one-off)

- **Scope attached as a written feature list.** Anything outside it is a change
  order (₹1,500–2,500/hr or fixed quote). This is where bespoke projects bleed.
- **AMC scope:** bug fixes against spec, hosting/backups, support, ~2–4 hrs/month
  of minor changes. New features excluded.
- **SLA:** Mon–Sat 10–7, 24–48h response; critical issues same-day best effort.
- **Code ownership:** transfer on full payment is acceptable and expected in
  India — but keep (a) portfolio/case-study rights, (b) no warranty on
  third-party modifications, (c) data export/exit clause.
- **Hosting:** bundled in year 1; from year 2 either bundled AMC or move the
  Supabase/Cloudflare accounts to the client's name and charge support only.
  Decide before signing and put it in writing.
- **Price escalation** 5–8%/yr; late payment → service pause after 15 days.
- **Data:** client owns their data; developer retains portfolio display rights.

---

## 6. Margin reality check

- Drop paid Cloudflare (free plan is enough, saves ~₹6k); domain ₹1.5k; Supabase
  Pro ~₹26k → **real fixed burn ~₹28–30k/yr**.
- Keep DLT one-time and SMS **prepaid / pass-through**. Then ₹48k AMC is
  profitable instead of break-even.
- Year-1 profit is modest by design — the return is the **case study +
  referrals**. Treat the reference package as part of the price and collect it
  after go-live, not months later.

---

## 7. Execution checklist

1. Build a one-page proposal: problem → new workflow → scope
   (included/excluded) → timeline (SLNO + SMS) → price table → reference-package
   clause → terms.
2. Schedule the on-site demo this week, before any price talk.
3. Send the quote the same day as the demo, valid 10 days.
4. Collect 40% on signing; start final integrations only after it lands.
5. On go-live, collect the testimonial and the 2 introductions while goodwill is
   highest (day 1–7).

---

## 8. Bottom line

Ask **₹1,45,000**, close at **₹1,15,000** with a signed reference package, floor
**₹90,000 + ₹48,000/yr AMC** (Option A) — or lower the upfront with Option B:
**₹75,000 build + ₹3,500/month** with a 12-month minimum. Let the live scale demo
kill the ₹50k comparison.
