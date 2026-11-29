import type { MetadataRoute } from "next";

// Nessuna pagina dell'app va nei motori di ricerca.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
