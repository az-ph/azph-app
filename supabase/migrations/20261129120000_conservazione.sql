-- Conservazione: le richieste non confermate (Perso, Nessuna risposta) si anonimizzano 24 mesi dopo la data del Matrimonio.
-- Restano codice, stato, fonte, data, location e importi (statistiche); spariscono Sposi, contatti, invii, note e link.
-- La colonna esiste già dallo schema iniziale: "if not exists" evita l'errore.
alter table public.matrimonio add column if not exists anonimizzato_il timestamptz;

-- Il controllo giornaliero (service role) cancella i contatti delle richieste anonimizzate.
grant delete on public.contatto to service_role;
