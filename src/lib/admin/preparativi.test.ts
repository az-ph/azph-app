import { describe, expect, it } from "vitest";
import { luoghiPreparativi } from "./preparativi";

describe("luoghiPreparativi", () => {
  const sposi = [
    { nome: "Silvia Rossi", indirizzo_preparativi: "Via Roma 3 - 26030 San Lorenzo De' Picenardi CR" },
    { nome: "Andrea Bianchi", indirizzo_preparativi: "Corte Costavecchia" },
  ];
  it("sostituisce i luoghi generici con l'indirizzo completo dello Sposo/a nominato (non un nome di location)", () => {
    expect(luoghiPreparativi([
      { id: "1", fase: "Preparativi di Andrea", luogo: "Casa privata - San Lorenzo De' Picenardi CR" },
      { id: "2", fase: "Preparativi di Silvia", luogo: "Casa privata - San Lorenzo De' Picenardi CR" },
      { id: "3", fase: "Preparativi di Silvia", luogo: "Hotel Roma - Cremona CR" },
      { id: "4", fase: "Accoglienza invitati", luogo: "Casa privata - X" },
      { id: "5", fase: "Preparativi", luogo: "Casa privata - X" },
    ], sposi)).toEqual([
      { id: "2", luogo: "Casa - Via Roma 3, 26030 San Lorenzo De' Picenardi CR" },
    ]);
  });
  it("aggiorna un indirizzo già scritto se cambia, e non riscrive se è uguale", () => {
    expect(luoghiPreparativi([{ id: "1", fase: "Preparativi di Silvia", luogo: "Casa - Via Vecchia 1, 26030 San Lorenzo De' Picenardi CR" }], sposi))
      .toEqual([{ id: "1", luogo: "Casa - Via Roma 3, 26030 San Lorenzo De' Picenardi CR" }]);
    expect(luoghiPreparativi([{ id: "1", fase: "Preparativi di Silvia", luogo: "Casa - Via Roma 3, 26030 San Lorenzo De' Picenardi CR" }], sposi)).toEqual([]);
  });
});
