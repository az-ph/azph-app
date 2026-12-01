-- Timeline a righe: una nota per riga (visibile agli Sposi) e le scalette tipo nelle impostazioni dell'istanza.
alter table public.timeline add column if not exists nota text;
comment on column public.timeline.nota is 'Indicazioni della riga (es. ingresso, chi porta le fedi): visibili agli Sposi. Le note private sono righe con nota_privata.';

alter table public.impostazioni add column if not exists scalette_timeline jsonb not null default '[]'::jsonb;
comment on column public.impostazioni.scalette_timeline is 'Scalette tipo della timeline: [{nome, formule: [parti del codice formula], righe: [{fase, luogo}]}]. Segnaposto: {sposo1} {sposo2} {casa1} {casa2} {location} {rito}.';

-- Valori iniziali (modificabili): due scalette, religiosa e civile/simbolica.
update public.impostazioni set scalette_timeline = '[{"nome": "Religiosa", "formule": ["REL"], "righe": [{"fase": "Preparativi di {sposo1}", "luogo": "{casa1}"}, {"fase": "Preparativi di {sposo2}", "luogo": "{casa2}"}, {"fase": "Accoglienza invitati", "luogo": ""}, {"fase": "Rito {rito}", "luogo": ""}, {"fase": "Scatti di complicità di {sposo1} e {sposo2}", "luogo": ""}, {"fase": "Aperitivo", "luogo": "{location}"}, {"fase": "Cena", "luogo": ""}, {"fase": "Taglio torta", "luogo": ""}, {"fase": "Balli e festa finale", "luogo": ""}, {"fase": "Termine presunto del servizio", "luogo": ""}]}, {"nome": "Civile o simbolica", "formule": ["CIV", "SIM"], "righe": [{"fase": "Preparativi di {sposo1}", "luogo": "{casa1}"}, {"fase": "Preparativi di {sposo2}", "luogo": "{casa2}"}, {"fase": "Accoglienza invitati", "luogo": "{location}"}, {"fase": "Rito {rito}", "luogo": ""}, {"fase": "Scatti di complicità di {sposo1} e {sposo2}", "luogo": ""}, {"fase": "Aperitivo", "luogo": ""}, {"fase": "Cena", "luogo": ""}, {"fase": "Taglio torta", "luogo": ""}, {"fase": "Balli e festa finale", "luogo": ""}, {"fase": "Termine presunto del servizio", "luogo": ""}]}]'::jsonb
where id and scalette_timeline = '[]'::jsonb;

create or replace function public.admin_salva_timeline(mid uuid, righe jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not privato.is_admin() then
    raise exception 'Solo l''admin con verifica in due passaggi';
  end if;
  delete from public.timeline where matrimonio_id = mid;
  insert into public.timeline (matrimonio_id, giorno, ordine, ora, fase, luogo, nota, nota_privata)
  select mid, giorno, ordine, ora, fase, luogo, nota, nota_privata
  from jsonb_to_recordset(coalesce(righe, '[]'::jsonb))
    as x(giorno smallint, ordine int, ora time, fase text, luogo text, nota text, nota_privata boolean);
end;
$$;
revoke all on function public.admin_salva_timeline(uuid, jsonb) from public, anon;
grant execute on function public.admin_salva_timeline(uuid, jsonb) to authenticated;

-- L'istanza può portare le sue scalette (istanze/<nome>/impostazioni.json).
create or replace function public.importa_istanza(dati jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not privato.is_admin() then
    raise exception 'Solo l''admin con verifica in due passaggi';
  end if;
  update public.impostazioni set
    marchio = coalesce(dati -> 'impostazioni' -> 'marchio', marchio),
    colori = coalesce(dati -> 'impostazioni' -> 'colori', colori),
    zone = coalesce(array(select jsonb_array_elements_text(dati -> 'impostazioni' -> 'zone')), zone),
    url_recensioni = coalesce(dati -> 'impostazioni' ->> 'url_recensioni', url_recensioni),
    condizioni_pagamento = coalesce(dati -> 'impostazioni' ->> 'condizioni_pagamento', condizioni_pagamento),
    firma = coalesce(dati -> 'impostazioni' -> 'marchio' ->> 'firma', firma),
    fonti = coalesce(dati -> 'impostazioni' -> 'fonti', fonti),
    scalette_timeline = coalesce(dati -> 'impostazioni' -> 'scalette_timeline', scalette_timeline)
  where id;

  insert into public.blocco_pagina (chiave, ordine, quando, dati)
  select b ->> 'chiave', coalesce((b ->> 'ordine')::int, 0), b ->> 'quando', b - 'chiave' - 'ordine' - 'quando'
  from jsonb_array_elements(dati -> 'blocchi') as b
  on conflict (chiave) do update set ordine = excluded.ordine, quando = excluded.quando, dati = excluded.dati;

  insert into public.modello_messaggio (chiave, oggetto, corpo_mail, corpo_whatsapp)
  select m ->> 'chiave', m ->> 'oggetto', m ->> 'corpo_mail', m ->> 'corpo_whatsapp'
  from jsonb_array_elements(coalesce(dati -> 'messaggi', '[]'::jsonb)) as m
  on conflict (chiave) do update set oggetto = excluded.oggetto, corpo_mail = excluded.corpo_mail,
    corpo_whatsapp = excluded.corpo_whatsapp;

  update public.collaboratore c set
    email = coalesce(x ->> 'email', c.email),
    telefono = coalesce(x ->> 'telefono', c.telefono)
  from jsonb_array_elements(coalesce(dati -> 'collaboratori', '[]'::jsonb)) as x
  where c.codice = x ->> 'codice';

  if dati ? 'contratto' and not exists (select 1 from public.contratto_versione) then
    insert into public.contratto_versione (testo) values (dati ->> 'contratto');
  end if;
end;
$$;
revoke all on function public.importa_istanza(jsonb) from public, anon;
grant execute on function public.importa_istanza(jsonb) to authenticated;
