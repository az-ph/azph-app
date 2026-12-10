import { describe, expect, it } from "vitest";
import { linkLuogo, luogoNoto, luogoNuovo, tappaPercorso } from "./mappe";

describe("luoghi dell'anagrafica", () => {
  const noti = [
    { nome: "Santuario BV Maria delle Grazie", comune: "Curtatone", indirizzo: "Via Francesco Gonzaga 6, 46010", maps_url: null },
    { nome: "Chiesa di San Pietro", comune: "Mantova", indirizzo: null, maps_url: "https://maps.app.goo.gl/abc" },
    { nome: "Chiesa di San Pietro", comune: "Verona", indirizzo: null, maps_url: "https://maps.app.goo.gl/xyz" },
  ];
  it("abbina per nome e, con omonimi, per comune", () => {
    expect(luogoNoto("Santuario BV Maria delle Grazie - Grazie MN", noti)?.comune).toBe("Curtatone");
    expect(linkLuogo("Chiesa di San Pietro - Verona VR", noti)).toBe("https://maps.app.goo.gl/xyz");
    expect(luogoNoto("Chiesa di San Pietro - Brescia BS", noti)).toBeNull();
  });
  it("senza link usa l'indirizzo; senza scheda il testo", () => {
    expect(linkLuogo("Santuario BV Maria delle Grazie - Grazie MN", noti)).toContain(encodeURIComponent("Via Francesco Gonzaga 6"));
    expect(tappaPercorso("Castello - X", noti)).toBe("Castello - X");
  });
});

describe("casa privata senza indirizzo", () => {
  it("nessun link per una casa con solo il paese, sì con via o CAP", async () => {
    const { casaSenzaIndirizzo, linkLuogo } = await import("./mappe");
    expect(casaSenzaIndirizzo("Casa privata - Porto Mantovano MN")).toBe(true);
    expect(casaSenzaIndirizzo("Case private - Cerese e Marmirolo MN")).toBe(true);
    expect(casaSenzaIndirizzo("Casa privata")).toBe(true);
    expect(casaSenzaIndirizzo("Casa")).toBe(true);
    expect(casaSenzaIndirizzo("Casale Le Rose - Goito MN")).toBe(false);
    expect(casaSenzaIndirizzo("Casa - Via Roma 3, 46014 Castellucchio MN")).toBe(false);
    expect(casaSenzaIndirizzo("Villa dei Mulini - Volta Mantovana MN")).toBe(false);
    expect(linkLuogo("Casa privata - Porto Mantovano MN", [])).toBeNull();
    expect(linkLuogo("Casa - Via Roma 3, 46014 Castellucchio MN", [])).toContain("Via%20Roma%203");
  });
});

describe("luogo da definire", () => {
  it("niente link e non conta come luogo nuovo", () => {
    expect(linkLuogo("Location da definire", [])).toBeNull();
    expect(linkLuogo("Chiesa da definire - Garda VR", [])).toBeNull();
    expect(linkLuogo("TBD", [])).toBeNull();
    expect(luogoNuovo("Location da definire", "Chiesa - Garda VR")).toBe(false);
    expect(linkLuogo("Villa Rossi - Garda VR", [])).not.toBeNull();
  });
});

describe("stesso nome, comune diverso", () => {
  const sermide = { nome: "Chiesa dei Santi Pietro e Paolo", comune: "Sermide e Felonica", provincia: "MN", maps_url: "SERMIDE" };
  it("non usa la scheda di un altro paese", () => {
    expect(luogoNoto("Chiesa dei Santi Pietro e Paolo - Torri del Benaco VR", [sermide])).toBeNull();
    expect(linkLuogo("Chiesa dei Santi Pietro e Paolo - Torri del Benaco VR", [sermide])).not.toBe("SERMIDE");
    expect(luogoNoto("Chiesa dei Santi Pietro e Paolo - Sermide e Felonica MN", [sermide])?.maps_url).toBe("SERMIDE");
    expect(luogoNoto("Chiesa dei Santi Pietro e Paolo", [sermide])?.maps_url).toBe("SERMIDE");
    expect(luogoNoto("Chiesa dei Santi Pietro e Paolo - Felonica MN", [sermide])?.maps_url).toBe("SERMIDE");
  });
});
