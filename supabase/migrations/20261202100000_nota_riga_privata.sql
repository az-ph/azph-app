-- La nota della riga può essere privata (solo per l'admin): niente più righe separate per le note private.
alter table public.timeline add column if not exists nota_riservata boolean not null default false;
comment on column public.timeline.nota_riservata is 'La nota della riga è solo per l''admin: mai agli Sposi.';

-- Le righe-nota private esistenti vanno nella nota della riga sopra (stesso Matrimonio e giorno, ordine precedente).
with private as (
  select p.id, p.fase, (
    select r.id from public.timeline r
    where r.matrimonio_id = p.matrimonio_id and not r.nota_privata
      and (r.giorno, r.ordine) < (p.giorno, p.ordine)
    order by r.giorno desc, r.ordine desc limit 1
  ) as sopra
  from public.timeline p where p.nota_privata
), unite as (
  update public.timeline r set
    nota = concat_ws(' · ', nullif(r.nota, ''), x.testi),
    nota_riservata = true
  from (select sopra, string_agg(fase, ' · ') as testi from private where sopra is not null group by sopra) x
  where r.id = x.sopra
  returning r.id
)
delete from public.timeline t using private p
where t.id = p.id and p.sopra is not null and exists (select 1 from unite);

create or replace function public.admin_salva_timeline(mid uuid, righe jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not privato.is_admin() then
    raise exception 'Solo l''admin con verifica in due passaggi';
  end if;
  delete from public.timeline where matrimonio_id = mid;
  insert into public.timeline (matrimonio_id, giorno, ordine, ora, fase, luogo, nota, nota_riservata, nota_privata)
  select mid, giorno, ordine, ora, fase, luogo, nota, coalesce(nota_riservata, false), coalesce(nota_privata, false)
  from jsonb_to_recordset(coalesce(righe, '[]'::jsonb))
    as x(giorno smallint, ordine int, ora time, fase text, luogo text, nota text, nota_riservata boolean, nota_privata boolean);
end;
$$;
revoke all on function public.admin_salva_timeline(uuid, jsonb) from public, anon;
grant execute on function public.admin_salva_timeline(uuid, jsonb) to authenticated;
