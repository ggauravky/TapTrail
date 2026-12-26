import { readQr } from "@/lib/qr/read";

export type ReadJob = { id: number; pictures: { pixels: Uint8ClampedArray<ArrayBuffer>; width: number }[] };
export type ReadReply = { id: number; texts: (string | null)[] };

self.onmessage = ({ data: { id, pictures } }: MessageEvent<ReadJob>) => {
  const reply: ReadReply = { id, texts: pictures.map(({ pixels, width }) => readQr(pixels, width)) };
  self.postMessage(reply);
};
