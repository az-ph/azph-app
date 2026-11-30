-- Prezzi fissati per Matrimonio: alla scelta della formula il preventivo copia prezzo e prezzo barrato
-- di ogni voce attiva del listino. Da lì un cambio del listino vale solo per i preventivi futuri
-- (o per chi "riallinea al listino"). Le voci assenti dalla copia non vengono proposte.
alter table public.preventivo add column listino_fissato jsonb
  check (listino_fissato is null or jsonb_typeof(listino_fissato) = 'object');

comment on column public.preventivo.listino_fissato is
  'codice voce → {"p": prezzo, "b": prezzo barrato} in centesimi, copiati dal listino alla scelta della formula';

-- I preventivi esistenti partono dal listino di oggi.
update public.preventivo
set listino_fissato = (
  select jsonb_object_agg(codice, jsonb_build_object('p', prezzo, 'b', prezzo_barrato))
  from public.voce_listino where attiva
);
