-- I preparativi si fanno quasi sempre: previsti di default nei nuovi Matrimoni.
alter table public.matrimonio alter column preparativi set default true;

-- Matrimoni aperti o in trattativa che hanno i preparativi in timeline ma non la spunta.
update public.matrimonio m set preparativi = true
where not coalesce(m.preparativi, false)
  and m.anonimizzato_il is null
  and (m.stato::text like 'qte_%' or m.stato::text = 'wdg_confermato')
  and exists (select 1 from public.timeline t where t.matrimonio_id = m.id and not t.nota_privata and t.fase ~* '^\s*preparativi');
