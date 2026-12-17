alter table settings
  alter column widget_order set default '["today","bots","flagged"]'::jsonb;

update settings
set widget_order = '["today","bots","flagged"]'::jsonb,
    updated_at = now()
where widget_order = '["today","flagged","bots"]'::jsonb;
