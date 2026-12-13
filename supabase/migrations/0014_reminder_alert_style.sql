-- 0014: a per-reminder alert style (call-like or normal). Adds one column and its check only; nothing is dropped or changed.
-- Empty (null) means the reminder follows Settings > Alerts > Reminders, which is call-like unless changed, so every existing reminder becomes call-like.
-- Owner said OK on 13 Dec 2026 (10:17 UTC).
begin;

alter table public.reminders
  add column if not exists alert_style text;

alter table public.reminders
  add constraint reminders_alert_style_check check (alert_style is null or alert_style in ('call', 'normal'));

commit;
