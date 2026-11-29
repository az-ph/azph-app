-- Conservazione: le richieste non confermate (Perso, Nessuna risposta) si anonimizzano 24 mesi dopo la data del Matrimonio.
-- Restano codice, stato, fonte, data, location e importi (statistiche); spariscono Sposi, contatti, invii, note e link.
alter table public.matrimonio add column anonimizzato_il timestamptz;

-- Il controllo giornaliero (service role) cancella i contatti delle richieste anonimizzate.
grant delete on public.contatto to service_role;
