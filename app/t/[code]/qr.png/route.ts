import QRCode from "qrcode";
import { isTicketCode, normalizeCode, ticketUrl } from "@/lib/tickets";

/**
 * GET /t/{code}/qr.png — the ticket's QR code as a PNG. It encodes the full ticket URL, so any phone camera
 * opens /t/{code}. Hosted (not a data: URI) because Gmail strips inline base64 images. It reveals nothing
 * beyond the URL itself, so it doesn't look the booking up.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = normalizeCode((await params).code);
  if (!isTicketCode(code)) return new Response("Not found", { status: 404 });
  const png = await QRCode.toBuffer(ticketUrl(code), { type: "png", errorCorrectionLevel: "M", margin: 2, width: 480, color: { dark: "#0F0D0C", light: "#FFFFFF" } });
  return new Response(new Uint8Array(png), {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=31536000, immutable" },
  });
}
