import { useEffect, useRef, useState } from "react";
import type { ReadJob, ReadReply } from "@/lib/qr/read.worker";

/** Once as it is, and once small, as a phone sees it from further away. */
const SIZES = [480, 200];

/** Draws a code, and whatever is around it, on a square canvas. */
export type PaintSquare = (context: CanvasRenderingContext2D, side: number) => void;

function picture(paint: PaintSquare, side: number): ReadJob["pictures"][number] {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("No canvas");
  paint(context, side);
  context.resetTransform();
  // A transparent code is checked as it looks on white.
  context.globalCompositeOperation = "destination-over";
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, side, side);
  return { pixels: context.getImageData(0, 0, side, side).data as Uint8ClampedArray<ArrayBuffer>, width: side };
}

type Reader = (pictures: ReadJob["pictures"]) => Promise<ReadReply["texts"]>;

/** Reads in the background, so moving a slider stays smooth. */
export function startReader(): { read: Reader; stop: () => void } {
  const waiting = new Map<number, { resolve: (texts: ReadReply["texts"]) => void; reject: (error: Error) => void }>();
  const worker = new Worker(new URL("../lib/qr/read.worker.ts", import.meta.url), { type: "module" });
  let last = 0;
  worker.onmessage = ({ data }: MessageEvent<ReadReply>) => {
    waiting.get(data.id)?.resolve(data.texts);
    waiting.delete(data.id);
  };
  worker.onerror = () => {
    for (const { reject } of waiting.values()) reject(new Error("The reader stopped"));
    waiting.clear();
  };
  return {
    read: (pictures) =>
      new Promise((resolve, reject) => {
        const job: ReadJob = { id: ++last, pictures };
        waiting.set(job.id, { resolve, reject });
        worker.postMessage(job, pictures.map(({ pixels }) => pixels.buffer));
      }),
    stop: () => worker.terminate(),
  };
}

export type Check = "checking" | "ok" | "unreadable" | "failed";

export const picturesOf = (paint: PaintSquare) => SIZES.map((side) => picture(paint, side));

/** Reads the drawn code back and compares it with the address it should have. `paint` changes when the drawing does. */
export function useScanCheck(paint: PaintSquare, text: string): Check {
  const reader = useRef<ReturnType<typeof startReader> | null>(null);
  const [result, setResult] = useState<{ paint: PaintSquare; text: string; check: Check } | null>(null);

  useEffect(
    () => () => {
      reader.current?.stop();
      reader.current = null;
    },
    [],
  );

  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      const right = (texts: (string | null)[]): Check => (texts.every((found) => found === text) ? "ok" : "unreadable");
      let check: Check;
      try {
        reader.current ??= startReader();
        check = right(await reader.current.read(picturesOf(paint)));
      } catch {
        reader.current?.stop();
        reader.current = null;
        // Without a worker the page reads the code itself.
        check = await import("@/lib/qr/read").then(
          ({ readQr }) => right(picturesOf(paint).map(({ pixels, width }) => readQr(pixels, width))),
          () => "failed" as const,
        );
      }
      if (current) setResult({ paint, text, check });
    }, 150);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [paint, text]);

  // An answer about an earlier drawing says nothing about this one.
  return result?.paint === paint && result.text === text ? result.check : "checking";
}
