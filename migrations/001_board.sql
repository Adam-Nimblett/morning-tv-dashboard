create table if not exists board_state (
  id integer primary key check (id = 1),
  timezone text not null default 'America/New_York',
  weather jsonb not null,
  day_type jsonb not null,
  schedule jsonb not null,
  flagged_emails jsonb not null,
  is_sample boolean not null default true,
  last_synced_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists bot_updates (
  id text primary key,
  bot text not null,
  summary text not null,
  needs_attention boolean not null default false,
  status_label text,
  timestamp timestamptz not null,
  expires_at timestamptz,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists custom_widgets (
  id text primary key,
  type text not null check (type in ('list', 'metrics', 'text')),
  title text not null,
  subtitle text,
  items jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists settings (
  id integer primary key check (id = 1),
  temp_unit text not null default 'c' check (temp_unit in ('c', 'f')),
  refresh_seconds integer not null default 300 check (refresh_seconds in (60, 300, 900)),
  backdrop text not null default 'predawn' check (backdrop in ('predawn', 'slate', 'dusk', 'midnight')),
  widget_order jsonb not null default '["today","bots","flagged"]'::jsonb,
  hidden_widgets jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

insert into board_state (id, timezone, weather, day_type, schedule, flagged_emails, is_sample, last_synced_at)
values (
  1,
  'America/New_York',
  '{"location":"Tampa","condition":"Partly Cloudy","icon":"partly-cloudy","tempC":22,"highC":26,"lowC":17}'::jsonb,
  '{"name":"Haven Design","mode":"Onsite"}'::jsonb,
  '[
    {"time":"9:00","title":"Company Meeting","flag":"optional"},
    {"time":"10:30","title":"Haven Design Onsite — Content Review","flag":null},
    {"time":"2:00","title":"Studio Shoot Prep","flag":"hard-block"},
    {"time":"4:30","title":"Wrap / Sync","flag":null}
  ]'::jsonb,
  '[
    {"sender":"Steve McClure","source":"Outlook","subject":"Shoot call sheet — confirm crew by noon"},
    {"sender":"Haven Design","source":"Gmail","subject":"Revised homepage assets for review"},
    {"sender":"TriNet","source":"Outlook","subject":"PTO request approved — Dec 18"}
  ]'::jsonb,
  true,
  '2026-12-17T07:55:00-05:00'
)
on conflict (id) do nothing;

insert into bot_updates (id, bot, summary, needs_attention, status_label, timestamp, expires_at, position, created_at)
values
  (
    'reed-seo',
    'Reed',
    '2 dealership SEO blogs ready for review before upload',
    true,
    'Needs OK',
    '2026-12-17T07:45:00-05:00',
    null,
    1,
    '2026-12-17T07:45:00-05:00'
  ),
  (
    'dino-greenway',
    'Dino',
    'Friday Greenway inventory scrape pre-check passed',
    false,
    null,
    '2026-12-17T07:30:00-05:00',
    null,
    2,
    '2026-12-17T07:30:10-05:00'
  ),
  (
    'grronkao-brief',
    'Grronkão',
    'Morning briefing synced · 3 flagged, 4 events',
    false,
    null,
    '2026-12-17T07:55:00-05:00',
    null,
    3,
    '2026-12-17T07:55:10-05:00'
  ),
  (
    'davi-overnight',
    'Davi',
    'Overnight check complete — nothing waiting on you',
    false,
    null,
    '2026-12-17T06:10:00-05:00',
    null,
    4,
    '2026-12-17T06:10:10-05:00'
  )
on conflict (id) do nothing;

insert into settings (id, temp_unit, refresh_seconds, backdrop, widget_order, hidden_widgets)
values (
  1,
  'c',
  300,
  'predawn',
  '["today","bots","flagged"]'::jsonb,
  '[]'::jsonb
)
on conflict (id) do nothing;
