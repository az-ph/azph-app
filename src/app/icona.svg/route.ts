import { svgIcona } from "@/lib/icona";

export const revalidate = 86400;

export async function GET(req: Request) {
  return new Response(await svgIcona(new URL(req.url).origin), {
    headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400" },
  });
}
