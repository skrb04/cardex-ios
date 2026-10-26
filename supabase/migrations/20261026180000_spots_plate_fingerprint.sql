-- Lets the scan-save matching logic tell apart two different physical cars
-- of the same make/model/color (e.g. two grey RS6 Avants), which today
-- silently merge into one card since nothing else distinguishes them. Never
-- the raw plate text itself: the edge function hashes a confidently-legible
-- reading before it ever leaves the server, so this column (and anything
-- that reads it) only ever sees an opaque fingerprint, never the plate.
alter table public.spots
  add column if not exists plate_fingerprint text;
