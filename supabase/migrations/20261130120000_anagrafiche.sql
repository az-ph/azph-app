-- Anagrafica fornitori modificabile dall'app (sostituisce i fogli "Fornitori" e "Dati" del foglio Matrimoni).
-- Il fornitore ha un profilo Instagram (senza @) e un sito; la categoria dell'anagrafica è facoltativa,
-- quella che conta per i crediti è il ruolo nel singolo Matrimonio (matrimonio_fornitore.ruolo).
-- Le tabelle esistono già con RLS, grant e policy (schema iniziale): qui solo colonne nuove.

alter table public.fornitore add column if not exists instagram text;
alter table public.fornitore add column if not exists sito text;
alter table public.fornitore alter column categoria drop not null;

-- Profilo dal vecchio campo social ("Flower @papaveriepaperemn" → "papaveriepaperemn")
update public.fornitore
set instagram = substring(social from '@([A-Za-z0-9._]+)')
where instagram is null and social ~ '@[A-Za-z0-9._]+';

comment on column public.fornitore.instagram is 'Profilo Instagram senza @';
comment on column public.fornitore.categoria is 'Categoria abituale (facoltativa): il ruolo vero è in matrimonio_fornitore.ruolo';

-- Ordine dei fornitori nel Matrimonio (come nei crediti del portfolio)
alter table public.matrimonio_fornitore add column if not exists ordine integer not null default 0;

-- Profilo Instagram degli Sposi (per i social e i crediti): solo area admin, mai sulla pagina Sposi
alter table public.sposo add column if not exists instagram text;
comment on column public.sposo.instagram is 'Profilo Instagram senza @, se gli Sposi lo danno: solo uso interno (social)';
