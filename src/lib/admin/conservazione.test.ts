import { describe, expect, it } from "vitest";
import { daAnonimizzare, limiteConservazione } from "./conservazione";

const r = (x: Partial<Parameters<typeof daAnonimizzare>[0][number]>) => ({
  id: "1", stato: "clo_lost", data_inizio: "2024-10-01", created_at: "2023-05-01T10:00:00Z", anonimizzato_il: null, confermato: false, ...x,
});

describe("conservazione", () => {
  it("limite a 24 mesi", () => { expect(limiteConservazione("2026-11-29")).toBe("2024-11-29"); });
  it("solo non confermati oltre il limite", () => {
    expect(daAnonimizzare([r({})], "2026-11-29")).toEqual(["1"]);
    expect(daAnonimizzare([r({ data_inizio: "2025-01-10" })], "2026-11-29")).toEqual([]);
    expect(daAnonimizzare([r({ stato: "clo_completed" })], "2026-11-29")).toEqual([]);
    expect(daAnonimizzare([r({ confermato: true })], "2026-11-29")).toEqual([]);
    expect(daAnonimizzare([r({ anonimizzato_il: "2026-01-01" })], "2026-11-29")).toEqual([]);
    expect(daAnonimizzare([r({ stato: "clo_no_answer", data_inizio: null })], "2026-11-29")).toEqual(["1"]);
  });
});
