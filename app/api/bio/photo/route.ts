import { revalidatePath } from "next/cache";
import { currentUserId } from "@/lib/auth";
import { storePhoto, type PhotoReply } from "@/lib/bio/photo";
import { IMAGE_BYTES, imagesOn } from "@/lib/images/limits";

const say = (reply: PhotoReply, status = 200) => Response.json(reply, { status, headers: { "Cache-Control": "no-store" } });

/** Takes the photo of a bio page. The browser has shrunk it, and here it is checked again. */
export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return say({ message: "Not allowed" }, 403);
  const userId = await currentUserId();
  if (!userId) return say({ message: "Sign in again, then try once more." }, 401);
  if (!imagesOn()) return say({ message: "Photos are switched off." }, 503);
  if (Number(request.headers.get("content-length") ?? Infinity) > IMAGE_BYTES + 64 * 1024) {
    return say({ message: "Use a picture of up to 4 MB." }, 413);
  }
  const data = await request.formData().catch(() => null);
  if (!data) return say({ message: "The picture did not arrive. Try again." }, 400);
  const reply = await storePhoto(userId, data.get("image"));
  if (reply.id) revalidatePath("/dashboard/bio");
  return say(reply);
}
