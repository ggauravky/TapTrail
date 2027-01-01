import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { deliveryUrl, destroyImage, fetchImage, imageCredits, ImageError, publicIdFor, uploadImage } from "@/lib/images/cloudinary";
import { inspectImage } from "@/lib/images/inspect";
import { imagesOn } from "@/lib/images/limits";
import { jpg } from "./image-kit";

const name = publicIdFor(`test-${randomUUID()}`);

/** Asks the real service, with one tiny picture that is removed again. */
describe.skipIf(!imagesOn())("Cloudinary", () => {
  afterAll(() => destroyImage(name));

  it("stores a picture without place, camera or owner, and only opens it with a signature", async () => {
    expect(Buffer.from(jpg).includes("SpyCam")).toBe(true);
    expect(await uploadImage(jpg, name)).toMatchObject({ publicId: name, width: 64, height: 48 });

    const file = Buffer.from(await new Response(await fetchImage(name)).arrayBuffer());
    expect(file.subarray(8, 12).toString()).toBe("WEBP");
    for (const secret of ["SpyCam", "secret-owner", "EXIF", "XMP "]) expect(file.includes(secret)).toBe(false);

    const url = deliveryUrl(name);
    expect((await fetch(url.replace(/s--[^/]+--\//, ""))).status).toBe(401);
    expect((await fetch(url.replace(/s--.{4}/, "s--AAAA"))).status).toBe(401);
    expect((await fetch(url.replace(".webp", ".jpg"))).status).toBe(401);
  });

  it("sends a smaller copy, also only with a signature", async () => {
    const file = new Uint8Array(await new Response(await fetchImage(name, 32)).arrayBuffer());
    expect(inspectImage(file)).toMatchObject({ width: 32, height: 24 });
    const larger = new Uint8Array(await new Response(await fetchImage(name, 480)).arrayBuffer());
    expect(inspectImage(larger)).toMatchObject({ width: 64, height: 48 });
    expect((await fetch(deliveryUrl(name, 32).replace("w_32", "w_33"))).status).toBe(401);
  });

  it("cuts the photo of a bio page to a square", async () => {
    const photo = `${name}-photo`;
    expect(await uploadImage(jpg, photo, "c_fill,h_480,w_480")).toMatchObject({ width: 480, height: 480 });
    await destroyImage(photo);
  });

  it("refuses a file that only starts like a picture", async () => {
    await expect(uploadImage(jpg.slice(0, 200), `${name}-broken`)).rejects.toThrow(ImageError);
  });

  it("reports how much of the plan is used", async () => {
    const { used, limit } = await imageCredits();
    expect(used).toBeGreaterThanOrEqual(0);
    expect(limit).toBeGreaterThan(0);
    console.log(`PLAN ${used} of ${limit}`);
  });

  it("erases, and says so again when asked twice", async () => {
    await destroyImage(name);
    await destroyImage(name);
    // Its delivery servers forget the file a little later. Nobody else has this address.
    const start = Date.now();
    await expect.poll(async () => (await fetch(deliveryUrl(name))).status, { timeout: 90_000, interval: 2000 }).toBe(404);
    await expect.poll(async () => (await fetch(deliveryUrl(name, 32))).status, { timeout: 60_000, interval: 2000 }).toBe(404);
    console.log(`GONE after ${Math.round((Date.now() - start) / 1000)} s`);
  }, 100_000);
});
