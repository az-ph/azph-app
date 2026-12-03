-- Dati: 8 Matrimoni chiusi con la memory box consegnata nel foglio (colonna MB) ma senza importo
-- (colonna MEMORY BOX vuota). All'epoca era inclusa di default: omaggio a 0 e consegnata.
-- L'importazione aveva scartato la spunta (consegnata senza memory box nel pacchetto non è ammessa).
insert into public.importo (matrimonio_id, voce, importo)
select id, 'memory_box', 0 from public.matrimonio
where codice_id in ('2025-001','2025-002','2025-003','2026-016','2026-017','2026-018','2026-019','2026-020')
on conflict (matrimonio_id, voce) do nothing;

update public.matrimonio set memory_box_consegnata = true
where codice_id in ('2025-001','2025-002','2025-003','2026-016','2026-017','2026-018','2026-019','2026-020');
