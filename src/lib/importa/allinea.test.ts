import { describe, expect, it } from "vitest";
import { pianoAllineamento, type DaFoglio, type InApp } from "./allinea";

const f = (o: Partial<DaFoglio>): DaFoglio => ({ codice_id: "2026-001", stato: "qte_quote", data_inizio: "2027-05-01",
  codice_legacy: null, legacy_slug: null, legacy_scade_il: null, foto_consegnate_il: null, album_proposto_il: null, ...o });
const a = (o: Partial<InApp>): InApp => ({ id: "m1", codice_id: "2026-001", stato: "qte_quote", data_inizio: "2027-05-01",
  foto_consegnate_il: null, album_proposto_il: null, esempio: false, ...o });

describe("pianoAllineamento", () => {
  it("aggiunge lo slug mancante e crea il codice vecchio che non c'è", () => {
    const p = pianoAllineamento(
      [f({ codice_legacy: "AB12", legacy_slug: "2026-001-anna-ab12" }), f({ codice_id: "2026-002", codice_legacy: "CD34", legacy_slug: "2026-002-sara-cd34" })],
      [a({}), a({ id: "m2", codice_id: "2026-002" })],
      [{ codice4: "ab12", matrimonio_id: "m1", slug: null }],
    );
    expect(p.legacySlug).toEqual([{ codice4: "ab12", slug: "2026-001-anna-ab12" }]);
    expect(p.legacyNuovi).toEqual([{ codice4: "cd34", matrimonio_id: "m2", slug: "2026-002-sara-cd34", scade_il: null }]);
  });

  it("non tocca slug già presenti né codici di un altro Matrimonio", () => {
    const p = pianoAllineamento(
      [f({ codice_legacy: "AB12", legacy_slug: "2026-001-anna-ab12" })],
      [a({})],
      [{ codice4: "ab12", matrimonio_id: "altro", slug: null }],
    );
    expect(p.legacySlug).toEqual([]);
    expect(p.legacyNuovi).toEqual([]);
  });

  it("date solo se mancano nell'app; differenze di stato e data; Primo contatto equivale", () => {
    const p = pianoAllineamento(
      [f({ foto_consegnate_il: "2026-11-01", album_proposto_il: "2026-11-20", stato: "wdg_invoice", data_inizio: "2027-05-02" }),
        f({ codice_id: "2026-002", stato: "qte_quote" }), f({ codice_id: "2026-003" })],
      [a({ album_proposto_il: "2026-11-15", stato: "wdg_lightroom" }), a({ id: "m2", codice_id: "2026-002", stato: "qte_contatto" }),
        a({ id: "m4", codice_id: "2026-004" }), a({ id: "m5", codice_id: "PROVA", esempio: true })],
      [],
    );
    expect(p.date).toEqual([{ id: "m1", codice_id: "2026-001", agg: { foto_consegnate_il: "2026-11-01" } }]);
    expect(p.differenze).toEqual([
      { codice_id: "2026-001", cosa: "stato", foglio: "wdg_invoice", app: "wdg_lightroom" },
      { codice_id: "2026-001", cosa: "data", foglio: "2027-05-02", app: "2027-05-01" },
    ]);
    expect(p.soloFoglio).toEqual(["2026-003"]);
    expect(p.soloApp).toEqual(["2026-004"]);
  });

  it("voci di listino: solo quelle nuove", () => {
    const p = pianoAllineamento([], [], [], { foglio: [{ codice: "box" }, { codice: "ridotta", categoria: "formula" }], app: ["box"] });
    expect(p.vociNuove).toEqual([{ codice: "ridotta", categoria: "formula" }]);
  });

  it("voci esistenti: solo i campi cambiati", () => {
    const p = pianoAllineamento([], [], [], {
      foglio: [{ codice: "invitati", voce: "Galleria", descrizione: "Prima del Matrimonio", prezzo: 0, attiva: true }],
      app: [{ codice: "invitati", voce: "Galleria", descrizione: "Prima del matrimonio", prezzo: 0, attiva: true, gruppo: null }],
    });
    expect(p.vociModificate).toEqual([{ codice: "invitati", campi: { descrizione: "Prima del Matrimonio" } }]);
  });

  it("collegamenti: gli spazi non contano", () => {
    const p = pianoAllineamento([], [], [], {
      foglio: [{ codice: "rep-prm", collegata_a: "alb-prm, alb-std" }],
      app: [{ codice: "rep-prm", collegata_a: "alb-prm,alb-std" }],
    });
    expect(p.vociModificate).toEqual([]);
  });
});
