-- Dati: toglie l'album di prova del Matrimonio di esempio 2026-089 (anteprima caricata il 28.11 per i test).
-- Il file nel bucket album-anteprime si cancella a parte (Storage), perché il database non elimina i file.
delete from public.album
where matrimonio_id = (select id from public.matrimonio where codice_id = '2026-089' and esempio);
