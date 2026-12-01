-- Lo stesso nome può esistere in comuni diversi (es. "Chiesa di Sant'Antonio"): è unica la coppia nome + comune.
create unique index if not exists location_nome_comune_unico
  on public.location (lower(nome), lower(coalesce(comune, '')));
