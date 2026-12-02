-- Richieste dal form del sito: il server dell'app (service role) crea il Matrimonio "Da contattare".
-- Stessa logica di admin_nuovo_matrimonio, senza la verifica dell'admin: la chiama solo il server, mai il browser.
create or replace function public.richiesta_dal_sito(dati jsonb)
returns table (id uuid, codice text)
language plpgsql
security definer
set search_path = public
as $$
declare
  mid uuid;
  cod text;
  anno int := extract(year from (now() at time zone 'Europe/Rome'))::int;
begin
  insert into public.matrimonio (codice_id, stato, fonte, data_inizio, location_id, preparativi, note_private)
  values (public.nuovo_codice_matrimonio(anno), 'qte_to_contact', nullif(dati ->> 'fonte', ''),
          nullif(dati ->> 'data_inizio', '')::date, nullif(dati ->> 'location_id', '')::uuid, true,
          nullif(dati ->> 'note_private', ''))
  returning matrimonio.id, matrimonio.codice_id into mid, cod;

  insert into public.sposo (matrimonio_id, ordine, nome, telefono, email)
  select mid, x.ordine, nullif(x.nome, ''), nullif(x.telefono, ''), nullif(x.email, '')
  from jsonb_to_recordset(coalesce(dati -> 'sposi', '[]'::jsonb)) as x(ordine int, nome text, telefono text, email text)
  where coalesce(x.nome, '') <> '' or coalesce(x.email, '') <> '' or coalesce(x.telefono, '') <> '';

  insert into public.link_sposi (matrimonio_id, token) values (mid, dati ->> 'token');
  insert into public.preventivo (matrimonio_id, versione) values (mid, 1);
  return query select mid, cod;
end;
$$;
revoke all on function public.richiesta_dal_sito(jsonb) from public, anon, authenticated;
grant execute on function public.richiesta_dal_sito(jsonb) to service_role;

-- Mail di ricevuta alla coppia (solo dal form pubblico). Testo iniziale, modificabile; se manca il modello non parte nulla.
insert into public.modello_messaggio (chiave, oggetto, corpo_mail)
values ('richiesta_ricevuta', 'Abbiamo ricevuto la vostra richiesta', 'Ciao {NOMI},
grazie per avermi scritto e per avermi raccontato il vostro Matrimonio.

Vi preparo il preventivo e ve lo invio via email e WhatsApp nei prossimi giorni.

Se nel frattempo volete aggiungere qualcosa, rispondete pure a questa mail.

A presto
{FIRMA}')
on conflict (chiave) do nothing;
