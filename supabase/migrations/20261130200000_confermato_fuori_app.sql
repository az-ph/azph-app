-- Preventivo confermato fuori dall'app (vecchia pagina del foglio, a voce…): niente accettazione nell'app,
-- la traccia del contratto resta dove è avvenuta. Serve a distinguerlo nella scheda.
alter table public.preventivo add column if not exists confermato_fuori text;
comment on column public.preventivo.confermato_fuori is 'Dove è stato confermato, se non dalla pagina Sposi dell''app (es. "foglio")';
