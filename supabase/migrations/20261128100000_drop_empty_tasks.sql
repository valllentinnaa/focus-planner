-- One-off tidy: empty task lines left behind by the old "tap a blank row" flow (an empty item was
-- made first, and on iPhone the cursor often never reached it). They have no text, so nothing is lost.
-- The app no longer makes empty items, and drops one left empty. Safe to run again.
delete from public.tasks where btrim(text) = '' and habit_id is null;
