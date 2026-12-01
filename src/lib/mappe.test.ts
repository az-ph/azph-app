import { describe, expect, it } from "vitest";
import { linkLuogo, luogoNoto, tappaPercorso } from "./mappe";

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
