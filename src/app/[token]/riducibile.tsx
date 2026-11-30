"use client";

import { useState } from "react";

/** Sul telefono mostra l'inizio del testo e "Leggi tutto"; su schermi larghi è sempre aperto. */
export function Riducibile({ children }: { children: React.ReactNode }) {
  const [aperto, setAperto] = useState(false);
  return (
    <div className={`riducibile${aperto ? " aperto" : ""}`}>
      <div className="riducibile-corpo">{children}</div>
      {!aperto && <button type="button" className="leggi-tutto" onClick={() => setAperto(true)}>Leggi tutto</button>}
    </div>
  );
}
