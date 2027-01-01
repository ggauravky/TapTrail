import { revalidatePath } from "next/cache";
import { createImageLink, type ImageState } from "@/lib/images/create";
import { IMAGE_BYTES, imagesOn } from "@/lib/images/limits";
import { actingSpace } from "@/lib/teams/space";
import { currentUserId } from "@/lib/auth";

const say = (state: ImageState, status = 200) =>
  Response.json({ ...state, at: Date.now() }, { status, headers: { "Cache-Control": "no-store" } });

/** Makes a link from a picture. The browser has shrunk it, and here it is checked again. */
export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return say({ message: "Not allowed" }, 403);
  if (!(await currentUserId())) return say({ message: "Sign in again, then try once more." }, 401);
  if (!imagesOn()) return say({ message: "Image links are switched off." }, 503);
  // Refused before the body is read. The other fields need far less than this.
  if (Number(request.headers.get("content-length") ?? Infinity) > IMAGE_BYTES + 64 * 1024) {
    return say({ errors: { image: "Use a picture of up to 4 MB." } }, 413);
  }
  const data = await request.formData().catch(() => null);
  if (!data) return say({ message: "The picture did not arrive. Try again." }, 400);
  const space = await actingSpace("edit", data.get("space"));
  if ("refused" in space) return say({ message: space.refused }, 403);
  const state = await createImageLink(space, data);
  if (state.ok) revalidatePath("/dashboard", "layout");
  return say(state);
}
