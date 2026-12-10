import { describe, expect, it } from "vitest";
import { giorniEvento, grigliaMese, meseDa, meseVicino, perGiorno, tipoLavoro } from "./agenda";

describe("agenda", () => {
  it("mese dal parametro", () => {
    expect(meseDa("2027-02", "2026-12-10")).toBe("2027-02");
    expect(meseDa("2027-13", "2026-12-10")).toBe("2026-12");
    expect(meseDa(undefined, "2026-12-10")).toBe("2026-12");
    expect(meseVicino("2026-12", 1)).toBe("2027-01");
    expect(meseVicino("2027-01", -1)).toBe("2026-12");
  });
  it("griglia da lunedì", () => {
    const g = grigliaMese("2026-12"); // 1 dicembre 2026 è martedì
    expect(g[0][0]).toBe("2026-11-30");
    expect(g.at(-1)!.at(-1)).toBe("2027-01-03");
    expect(g.length).toBe(5);
  });
  it("giorni di un evento", () => {
    expect(giorniEvento({ inizio: "2026-12-12T13:00", fine: "2026-12-13T01:00", tuttoIlGiorno: false })).toEqual(["2026-12-12"]);
    expect(giorniEvento({ inizio: "2026-12-12T13:00", fine: "2026-12-13T10:00", tuttoIlGiorno: false })).toEqual(["2026-12-12", "2026-12-13"]);
    expect(giorniEvento({ inizio: "2026-12-24", fine: "2026-12-26", tuttoIlGiorno: true })).toEqual(["2026-12-24", "2026-12-25", "2026-12-26"]);
  });
  it("ordine nel giorno e tipo", () => {
    const m = perGiorno([
      { inizio: "2026-12-12T15:00", fine: "2026-12-12T16:00", tuttoIlGiorno: false, t: "b" },
      { inizio: "2026-12-12", fine: "2026-12-12", tuttoIlGiorno: true, t: "a" },
      { inizio: "2026-12-12T09:00", fine: "2026-12-12T10:00", tuttoIlGiorno: false, t: "c" },
    ]);
    expect(m.get("2026-12-12")!.map((x) => x.t)).toEqual(["a", "c", "b"]);
    expect(tipoLavoro("[WDG][WEB] Silvia e Andrea")).toBe("WDG");
    expect(tipoLavoro("Pallavolo")).toBeNull();
  });
});
