-- Vecchi link del preventivo: il reindirizzamento vale solo con il link completo (codice, nomi e codice di 4 caratteri),
-- non con i soli 4 caratteri, che si potrebbero indovinare provando. Senza slug il vecchio link non porta più alla pagina.
alter table public.codice_legacy add column slug text unique check (slug ~ '^[0-9a-z-]{8,120}$');
