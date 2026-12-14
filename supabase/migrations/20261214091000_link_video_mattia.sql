-- Sezione Video della pagina Sposi: il pulsante del real video porta alla pagina dei link di Mattia.
update public.blocco_pagina
set dati = jsonb_set(dati, '{link}', (
  select jsonb_agg(case when l->>1 = 'https://www.mattiabatalocco.com/s/YHX6x9EKCq6eqDm'
                        then jsonb_build_array(l->>0, 'https://hellolink.pro/mattiabatalocco') else l end)
  from jsonb_array_elements(dati->'link') l))
where chiave = 'video' and dati ? 'link';
