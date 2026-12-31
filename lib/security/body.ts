/** Reads no more than the limit, whatever the Content-Length says. Null means too long. */
export async function readBody(request: Request, max: number): Promise<Buffer<ArrayBuffer> | null> {
  if (Number(request.headers.get("content-length")) > max) return null;
  const reader = (request.body as ReadableStream<Uint8Array> | null)?.getReader();
  if (!reader) return Buffer.alloc(0);
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(parts);
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
}

/** The fields of a form. An empty one when it is not a form at all, null when it is too long. */
export async function readForm(request: Request, max: number): Promise<FormData | null> {
  const body = await readBody(request, max);
  if (!body) return null;
  const type = request.headers.get("content-type") ?? "";
  return new Response(body, { headers: { "Content-Type": type } }).formData().catch(() => new FormData());
}
