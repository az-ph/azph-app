-- Messaggio "Anteprima album": avvisa gli Sposi che l'impaginazione è pronta nella loro pagina.
-- Testo modificabile poi dall'app; se esiste già non si tocca.
insert into public.modello_messaggio (chiave, oggetto, corpo_mail)
values ('album_anteprima', 'Il vostro Album - L''anteprima è pronta', 'Ciao {NOMI},
l''anteprima del vostro Album è pronta!

La trovate nella vostra pagina: sfogliatela con calma e, quando siete convinti, approvatela. Se volete cambiare qualcosa, scrivetemi le modifiche direttamente dalla pagina con «Chiedo delle modifiche».
Da telefono toccate «Apri a tutto schermo» per sfogliarla tutta.

[!Guarda l''anteprima]({LINK_ALBUM})

Per qualsiasi dubbio scrivetemi pure.

A presto
{FIRMA}')
on conflict (chiave) do nothing;
