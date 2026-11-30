import { PROVINCE, dividiIndirizzo } from "@/lib/sposi/indirizzo";

/** Campi dei moduli admin (stile uniforme). */
export function Campo({ etichetta, children, largo }: { etichetta: string; children: React.ReactNode; largo?: boolean }) {
  return (
    <label className={`flex flex-col gap-1.5 text-sm ${largo ? "sm:col-span-2" : ""}`}>
      <span className="text-tenue font-medium text-[0.8125rem]">{etichetta}</span>
      {children}
    </label>
  );
}
export const inp = "f-inp";
export function Spunta({ nome, etichetta, attiva }: { nome: string; etichetta: string; attiva?: boolean | null }) {
  return (
    <label className="flex items-center gap-2.5 text-sm cursor-pointer">
      <input type="checkbox" name={nome} defaultChecked={!!attiva} className="size-4" />
      {etichetta}
    </label>
  );
}
/** Riquadro con titolo, per raggruppare i campi. */
export function Riquadro({ titolo, children, className = "", azione }: { titolo?: React.ReactNode; children: React.ReactNode; className?: string; azione?: React.ReactNode }) {
  return (
    <section className={`f-carta p-5 sm:p-6 ${className}`}>
      {(titolo || azione) && (
        <div className="flex items-center justify-between gap-3 mb-4">
          {titolo && <h2 className="text-[0.9375rem] font-semibold">{titolo}</h2>}
          {azione}
        </div>
      )}
      {children}
    </section>
  );
}

/** Indirizzo in quattro caselle, come nel modulo degli Sposi: via e civico, CAP, località, provincia. */
export function CampiIndirizzo({ etichetta, nome, valore, nota }: { etichetta: string; nome: string; valore: string | null; nota?: string }) {
  const v = dividiIndirizzo(valore ?? "");
  return (
    <fieldset className="sm:col-span-2 flex flex-col gap-1.5 text-sm">
      <legend className="text-tenue font-medium text-[0.8125rem] mb-1.5">{etichetta}</legend>
      <div className="grid grid-cols-[1fr_6rem] sm:grid-cols-[1fr_6rem_1fr_6rem] gap-2">
        <input name={`${nome}_via`} defaultValue={v.via} placeholder="Via e numero civico" aria-label={`${etichetta}: via e numero civico`} className="f-inp col-span-2 sm:col-span-1" autoComplete="off" />
        <input name={`${nome}_cap`} defaultValue={v.cap} placeholder="CAP" inputMode="numeric" maxLength={5} aria-label={`${etichetta}: CAP`} className="f-inp" autoComplete="off" />
        <input name={`${nome}_loc`} defaultValue={v.loc} placeholder="Località" aria-label={`${etichetta}: località`} className="f-inp" autoComplete="off" />
        <select name={`${nome}_prov`} defaultValue={v.prov} aria-label={`${etichetta}: provincia`} className="f-inp">
          <option value="">Prov.</option>{PROVINCE.map((p) => <option key={p}>{p}</option>)}<option value="EE">Estero</option>
        </select>
      </div>
      {nota && <small className="text-xs text-tenue">{nota}</small>}
    </fieldset>
  );
}
