"use client";

import { useEffect, useRef, useState } from "react";

/** Indice delle sezioni per il telefono: sottolinea la sezione che si sta guardando. */
export function Indice({ voci }: { voci: [string, string][] }) {
  const [attiva, setAttiva] = useState(voci[0]?.[0] ?? "");
  const barra = useRef<HTMLElement>(null);

  useEffect(() => {
    const sezioni = voci.map(([id]) => document.getElementById(id)).filter((s): s is HTMLElement => !!s);
    const aggiorna = () => {
      // la sezione attiva è l'ultima il cui inizio è passato sotto la barra
      const soglia = 120;
      let corrente = sezioni[0]?.id ?? "";
      for (const s of sezioni) if (s.getBoundingClientRect().top <= soglia) corrente = s.id;
      setAttiva((prec) => (prec === corrente ? prec : corrente));
    };
    aggiorna();
    window.addEventListener("scroll", aggiorna, { passive: true });
    return () => window.removeEventListener("scroll", aggiorna);
  }, [voci]);

  // la voce attiva resta visibile nella barra che scorre di lato
  useEffect(() => {
    const a = barra.current?.querySelector<HTMLElement>(`a[href="#${attiva}"]`);
    a?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [attiva]);

  return (
    <nav ref={barra} className="indice" aria-label="Sezioni della pagina">
      {voci.map(([id, etichetta]) => (
        <a key={id} href={`#${id}`} aria-current={attiva === id ? "true" : undefined}>{etichetta}</a>
      ))}
    </nav>
  );
}
