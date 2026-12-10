import { validAvatarId } from "../../../cont/avatar";
import { downloadAvatar } from "../../../cont/avatar-storage.server";
import { hasCompetitionAvatar } from "../../../concurs/auth.server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!validAvatarId(id)) return new Response(null, { status: 404 });

  try {
    if (!await hasCompetitionAvatar(id)) return new Response(null, { status: 404 });
    const image = await downloadAvatar(id);
    if (!image) return new Response(null, { status: 404 });
    return new Response(Uint8Array.from(image), { headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=60",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
