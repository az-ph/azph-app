-- Recensione da non chiedere ("Salta"): sparisce dal controllo delle recensioni mancanti.
-- Colonna nuova su matrimonio: valgono i grant e le policy della tabella.
alter table public.matrimonio
  add column recensione_saltata boolean not null default false,
  add constraint recensione_saltata_o_ricevuta check (not (recensione_saltata and recensione_ricevuta));
