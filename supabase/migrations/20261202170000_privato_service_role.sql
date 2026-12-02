-- Il server (service role) crea i Matrimoni dal form del sito: al commit scatta il controllo differito
-- della memory box (privato.verifica_memory_box_matrimonio → privato.controlla_memory_box), che gira
-- col ruolo della richiesta. Senza accesso allo schema privato il salvataggio falliva ("permission denied for schema privato").
grant usage on schema privato to service_role;
