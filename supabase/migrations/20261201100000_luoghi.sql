-- Anagrafica dei luoghi: location (ricevimento), chiese e altri luoghi della timeline, con indirizzo e link di Google Maps.
-- La tabella esiste già con RLS, grant e policy (schema iniziale): qui solo colonne nuove.
alter table public.location add column if not exists tipo text not null default 'location'
  check (tipo in ('location', 'chiesa', 'altro'));
alter table public.location add column if not exists indirizzo text;
alter table public.location add column if not exists maps_url text
  check (maps_url is null or maps_url ~ '^https://');
comment on column public.location.tipo is 'location = ricevimento (si sceglie nel Matrimonio); chiesa e altro servono solo per la timeline';
comment on column public.location.maps_url is 'Link preciso di Google Maps: vince sulla ricerca per nome';
