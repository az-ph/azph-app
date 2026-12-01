import { ImageResponse } from "next/og";
import { svgIcona } from "@/lib/icona";

export const revalidate = 86400;

/** Icona PNG 180×180 per la schermata Home di iPhone (apple-touch-icon non accetta SVG). */
export async function GET(req: Request) {
  const svg = await svgIcona(new URL(req.url).origin);
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  // eslint-disable-next-line @next/next/no-img-element
  return new ImageResponse(<img src={src} width={180} height={180} alt="" />, {
    width: 180, height: 180, headers: { "cache-control": "public, max-age=86400" },
  });
}
