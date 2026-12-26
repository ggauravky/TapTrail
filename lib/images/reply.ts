/** Never kept by a browser or a server in between, so closing a link stops the picture too. */
export const imageReply = (picture: ReadableStream<Uint8Array>) =>
  new Response(picture, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'",
      "Cross-Origin-Resource-Policy": "same-origin",
      "X-Robots-Tag": "noindex, noimageindex",
    },
  });
