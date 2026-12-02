import { describe, expect, it } from "vitest";
import { CampiRichiesta, erroriRichiesta, fonteDa, locationDa, notaRichiesta } from "./richiesta";

const base = CampiRichiesta.parse({
  nome1: "Giorgia", cognome1: "Rossi", telefono1: "333 1234567", email1: "g@x.it", nome2: "Luca", cognome2: "Bianchi",
  privacy: "on", data: "2027-10-10", rito: "Simbolico", cerimonia: "in location", ora_rito: "11:00",
  ricevimento: "Agriturismo L'Albero del Latte, Bagnolo", interessi: "Album, Video", conosciuto: "Instagram", note: "Circa 40 invitati,\nmolto semplice",
});

describe("richiesta dal sito", () => {
  it("controlla i campi obbligatori del form pubblico", () => {
    expect(erroriRichiesta(base)).toBeNull();
    expect(erroriRichiesta({ ...base, cognome2: "" })).toContain("nome e cognome");
    expect(erroriRichiesta({ ...base, email1: "nonvalida" })).toContain("email");
    expect(erroriRichiesta({ ...base, privacy: "" })).toContain("privacy");
  });
  it("fonte dal \"come mi avete conosciuto\", altrimenti quella del sito", () => {
    const fonti = [{ codice: "IGR", nome: "Instagram" }, { codice: "MAT", nome: "Matrimonio.com" }, { codice: "WEB", nome: "Internet" }];
    expect(fonteDa("Instagram", fonti)).toBe("IGR");
    expect(fonteDa("Matrimonio.com", fonti)).toBe("MAT");
    expect(fonteDa("Una location", fonti)).toBe("WEB");
    expect(fonteDa("", [])).toBeNull();
  });
  it("riconosce la location solo se il testo ne nomina una sola", () => {
    const loc = [{ id: "a", nome: "Agriturismo L'Albero del Latte" }, { id: "b", nome: "Villa dei Mulini" }, { id: "c", nome: "TBD" }];
    expect(locationDa("Agriturismo L’Albero del Latte, Bagnolo", loc)).toBe("a");
    expect(locationDa("non so, forse villa dei mulini o l'albero del latte", [...loc, { id: "d", nome: "L'Albero del Latte" }])).toBeNull();
    expect(locationDa("in zona Mantova", loc)).toBeNull();
  });
  it("mette tutto nelle note private, su una riga", () => {
    expect(notaRichiesta(base, "2026-12-02")).toBe(
      "Richiesta dal form del sito (02/12/2026). Data 10/10/2027. Rito simbolico – in location, ore 11.00. Ricevimento: Agriturismo L'Albero del Latte, Bagnolo. Interessi: album, video. Conosciuto tramite: Instagram. Note: \"Circa 40 invitati, molto semplice\"");
    expect(notaRichiesta({ ...base, data: "", rito: "", cerimonia: "", ora_rito: "" }, "2026-12-02")).toContain("Data da definire.");
  });
});
