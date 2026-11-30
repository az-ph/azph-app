/** Legge tutte le righe a pagine da 1.000 (il limite del database per richiesta). */
export async function aPagine<T>(pagina: (da: number, a: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<{ data: T[]; error: unknown }> {
  const tutte: T[] = [];
  for (let da = 0; ; da += 1000) {
    const p = await pagina(da, da + 999);
    if (p.error) return { data: tutte, error: p.error };
    tutte.push(...(p.data ?? []));
    if ((p.data ?? []).length < 1000) return { data: tutte, error: null };
  }
}
