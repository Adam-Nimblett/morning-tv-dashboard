alter table board_state add column if not exists commute jsonb;
alter table board_state add column if not exists alerts jsonb not null default '[]'::jsonb;

alter table bot_updates add column if not exists detail text;

alter table settings add column if not exists night_dim boolean not null default true;
alter table settings add column if not exists night_dim_hour integer not null default 21;
alter table settings add column if not exists night_dim_until integer not null default 6;

alter table settings drop constraint if exists settings_backdrop_check;
alter table settings add constraint settings_backdrop_check
  check (backdrop in ('predawn', 'slate', 'dusk', 'midnight', 'mountains', 'skyline'));

alter table settings drop constraint if exists settings_night_dim_hour_check;
alter table settings add constraint settings_night_dim_hour_check
  check (night_dim_hour >= 0 and night_dim_hour <= 23);

alter table settings drop constraint if exists settings_night_dim_until_check;
alter table settings add constraint settings_night_dim_until_check
  check (night_dim_until >= 0 and night_dim_until <= 23);
