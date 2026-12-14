import { describe, expect, it } from "vitest";
import { eventoDaRiprendere, eventoMatrimonio, type DatiEvento } from "./evento-matrimonio";

const base: DatiEvento = {
  codice: "2026-044", stato: "wdg_confermato", fonte: "WEB", nomi: "Silvia e Andrea", dataInizio: "2026-12-12", dataFine: null,
  oraInizio: null, oraFine: null, luogo: "Castello San Lorenzo", scheda: "https://x/admin/matrimoni/1",
  telefoni: [{ nome: "Silvia", telefono: "+39 333 1" }, { nome: "Andrea", telefono: "" }],
  timeline: [{ giorno: 1, ora: "08:00:00" }, { giorno: 1, ora: null }, { giorno: 1, ora: "19:00:00" }],
};

describe("evento del Matrimonio", () => {
  it("titolo, orari dalla timeline, telefoni e scheda", () => {
    expect(eventoMatrimonio(base)).toEqual({
      titolo: "[WDG][WEB] Silvia e Andrea", luogo: "Castello San Lorenzo",
      descrizione: "Silvia: +39 333 1\nScheda 2026-044: https://x/admin/matrimoni/1",
      inizio: "2026-12-12T08:00", minuti: 660,
    });
  });
  it("videomaker confermato nella descrizione", () => {
    expect(eventoMatrimonio({ ...base, video: "Mattia Batalocco" })?.descrizione).toBe("Silvia: +39 333 1\nVideo: Mattia Batalocco\nScheda 2026-044: https://x/admin/matrimoni/1");
  });
  it("dopo mezzanotte, giornata intera senza orari, stati senza evento", () => {
    const notte = eventoMatrimonio({ ...base, timeline: [{ giorno: 1, ora: "16:00" }, { giorno: 2, ora: "01:30" }] });
    expect(notte).toMatchObject({ inizio: "2026-12-12T16:00", minuti: 570 });
    expect(eventoMatrimonio({ ...base, oraInizio: "16:00", oraFine: "01:00" })).toMatchObject({ minuti: 540 });
    expect(eventoMatrimonio({ ...base, timeline: [] })).toMatchObject({ giorni: { dal: "2026-12-12", al: "2026-12-12" } });
    expect(eventoMatrimonio({ ...base, stato: "qte_quote", fonte: null })?.titolo).toBe("[QTE] Silvia e Andrea");
    expect(eventoMatrimonio({ ...base, stato: "clo_lost" })).toBeNull();
    expect(eventoMatrimonio({ ...base, stato: "qte_to_contact" })).toBeNull();
    expect(eventoMatrimonio({ ...base, dataInizio: null })).toBeNull();
    expect(eventoMatrimonio({ ...base, oraInizio: "00:00:00" })).toMatchObject({ inizio: "2026-12-12T08:00" });
    expect(eventoMatrimonio({ ...base, timeline: [], dataFine: "2026-12-01" })).toMatchObject({ giorni: { dal: "2026-12-12", al: "2026-12-12" } });
  });
  it("riprende l'evento del foglio solo se ce n'è uno con gli stessi nomi", () => {
    const ev = [{ id: "a", titolo: "[WDG][WEB] Silvia e Andrea" }, { id: "b", titolo: "Battesimo" }, { id: "c", titolo: "[QTE][MAT] Sara e Luca" }];
    expect(eventoDaRiprendere(ev, "Silvia e Andrea")).toBe("a");
    expect(eventoDaRiprendere(ev, "Sara")).toBeNull();
    expect(eventoDaRiprendere([...ev, { id: "d", titolo: "[WDG] silvia e andrea" }], "Silvia e Andrea")).toBeNull();
  });
});

import { linkPercorso, luoghiDellaGiornata, cercaMaps } from "./evento-matrimonio";
describe("luoghi della giornata", () => {
  it("ordina, toglie ripetizioni, note private e TBD", () => {
    const t = luoghiDellaGiornata([
      { giorno: 1, ora: "07:45:00", ordine: 1, luogo: "Casa privata - San Lorenzo De' Picenardi CR" },
      { giorno: 1, ora: "08:45:00", ordine: 2, luogo: "Casa privata - San Lorenzo De' Picenardi CR" },
      { giorno: 1, ora: "09:00:00", ordine: 3, luogo: "Hotel X", nota_privata: true },
      { giorno: 1, ora: "10:15:00", ordine: 4, luogo: "Santuario - Grazie MN" },
      { giorno: 1, ora: "10:30:00", ordine: 5, luogo: null },
      { giorno: 1, ora: "13:00:00", ordine: 6, luogo: "Castello San Lorenzo - San Lorenzo De' Picenardi CR" },
      { giorno: 1, ora: "19:00:00", ordine: 7, luogo: "TBD" },
    ]);
    expect(t.map((x) => x.luogo)).toEqual(["Casa privata - San Lorenzo De' Picenardi CR", "Santuario - Grazie MN", "Castello San Lorenzo - San Lorenzo De' Picenardi CR"]);
    expect(t[0].ora).toBe("07:45");
  });
  it("Maps: senza la parte generica; percorso con tappe intermedie", () => {
    expect(cercaMaps("Casa - Via Roma 3, 26030 Cremona CR")).toBe("Via Roma 3, 26030 Cremona CR");
    const u = new URL(linkPercorso(["Casa privata - A", "B", "C"]));
    expect(u.searchParams.get("origin")).toBe("A");
    expect(u.searchParams.get("waypoints")).toBe("B");
    expect(u.searchParams.get("destination")).toBe("C");
  });
});
