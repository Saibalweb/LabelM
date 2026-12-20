-- LabelM — label serial numbering: YY + 6-digit sequence (no prefix, no hyphen).
--
-- Design
--   * Labels use `26000001` (2-digit calendar year from the label date +
--     6-digit zero-padded sequence). The counter key is `label:YYYY` (full
--     year) so a year rollover starts a fresh bucket and a 2-digit display
--     year cannot collide with an earlier century in the counters table.
--   * p_min_digits is a minimum width: lpad grows instead of truncating, so
--     the 1,000,000th label in a year becomes `261000000` (9 chars) instead
--     of colliding with `26000001`.
--   * Invoices are unchanged: `next_document_number` keeps its signature and
--     output format (`INV-0001` with the configured invoice prefix). It only
--     gains the same lpad-overflow fix so crossing 9,999 no longer truncates
--     the sequence back onto existing numbers.
--   * Existing label numbers (LBL-####) are untouched. Existing `label` and
--     `invoice` counter rows stay frozen.

-- ---------------------------------------------------------------------------
-- Fix lpad truncation in the legacy document counter (invoice numbering path)
-- ---------------------------------------------------------------------------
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
    lpad(
      next_value::text,
      greatest(coalesce(p_digits, 4), length(next_value::text)),
      '0'
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: next_label_number(p_label_date, p_min_digits)
--   Returns YY + zero-padded sequence, e.g. '26000001' for a 2026 label.
--   Year bucket comes from the label's own date, so backdated labels reopen
--   their year's counter.
-- ---------------------------------------------------------------------------
create or replace function public.next_label_number(
  p_label_date date,
  p_min_digits integer default 6
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year     text;
  v_yy       text;
  v_key      text;
  v_min      integer;
  v_next     bigint;
begin
  if p_label_date is null then
    raise exception 'label date is required' using errcode = '22023';
  end if;

  v_year := to_char(p_label_date, 'YYYY');
  v_yy := to_char(p_label_date, 'YY');
  v_key := 'label:' || v_year;
  v_min := greatest(coalesce(p_min_digits, 6), 1);

  insert into public.counters (kind, last_value)
  values (v_key, 1)
  on conflict (kind)
  do update set last_value = public.counters.last_value + 1
  returning last_value into v_next;

  return v_yy || lpad(v_next::text, greatest(v_min, length(v_next::text)), '0');
end;
$$;

revoke execute on function public.next_label_number(date, integer) from public, anon;
grant execute on function public.next_label_number(date, integer) to authenticated;

notify pgrst, 'reload schema';
-