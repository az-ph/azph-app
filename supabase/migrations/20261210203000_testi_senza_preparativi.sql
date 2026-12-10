-- Testi dell'alternativa senza preparativi: la copertura arriva comunque alla festa finale,
-- e senza preparativi il fotografo è sul luogo del rito 30 minuti prima.
update public.blocco_pagina
set dati = dati || '{"corpo": "Per il vostro Matrimonio vi propongo **due possibilità**: con i preparativi oppure a partire dalla cerimonia. In tutte e due vi seguo fino alla festa finale; gli opzionali e l''album qui sotto restano gli stessi.", "voce_alternativa": "Dalla cerimonia alla festa", "lista": ["Arrivo sul luogo del **rito 30 minuti prima** dell''inizio e vi seguo fino alla **festa finale**, senza i preparativi. Stessa cura nella selezione e nella post-produzione."]}'::jsonb
where chiave = 'servizio-senza-preparativi';
