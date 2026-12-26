import { MARGIN, type Drawing, type Paint } from "@/lib/qr/draw";

/**
 * One-page PDFs of exactly the printed size, with codes as sharp outlines
 * instead of pixels. They are written here by hand (ISO 32000-1): a page, a few
 * paths, two kinds of gradient and some pictures need no library, which would
 * add several hundred kilobytes to the page.
 */

export type Pixels = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };

export const POINTS_PER_MM = 72 / 25.4;
export const n = (value: number) => String(Math.round(value * 10_000) / 10_000);
export const rgb = (hex: string) => [1, 3, 5].map((at) => n(parseInt(hex.slice(at, at + 2), 16) / 255)).join(" ");

const operators: Record<string, string> = { M: "m", L: "l", C: "c", Z: "h" };
export const toPdfPath = (d: string) =>
  d.replace(/([MLCZ])([^MLCZ]*)/g, (_, command: string, numbers: string) => `${numbers} ${operators[command]}\n`);

function shading(paint: Exclude<Paint, string>): string {
  const [from, to] = paint.from.map(rgb);
  const fade = `/Function << /FunctionType 2 /Domain [0 1] /C0 [${from}] /C1 [${to}] /N 1 >> /Extend [true true]`;
  const shape =
    "line" in paint
      ? `/ShadingType 2 /Coords [${paint.line.map(n).join(" ")}]`
      : `/ShadingType 3 /Coords [${[paint.circle[0], paint.circle[1], 0, ...paint.circle].map(n).join(" ")}]`;
  return `<< ${shape} /ColorSpace /DeviceRGB ${fade} >>`;
}

async function deflate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The shapes of a code, one module as one unit. Its gradients are named /S0, /S1 and so on. */
export const codeOperators = ({ shapes }: Drawing) =>
  shapes
    .map(({ d, paint }, index) =>
      typeof paint === "string" ? `${rgb(paint)} rg\n${toPdfPath(d)}f*` : `q\n${toPdfPath(d)}W* n /S${index} sh Q`,
    )
    .join("\n");

const shadings = ({ shapes }: Drawing) =>
  shapes.flatMap(({ paint }, index) => (typeof paint === "string" ? [] : [`/S${index} ${shading(paint)}`]));

/** Turns pixels into the colours and the see-through parts of a picture. */
export function pictureOf(name: string, { width, height, data }: Pixels): Picture {
  const count = width * height;
  const colors = new Uint8Array(count * 3);
  const alpha = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    colors.set(data.subarray(i * 4, i * 4 + 3), i * 3);
    alpha[i] = data[i * 4 + 3];
  }
  return { name, colors: { width, height, bytes: colors }, alpha: { width, height, bytes: alpha } };
}

type Bytes = { width: number; height: number; bytes: Uint8Array<ArrayBuffer> };
/** A picture fills the unit square, like every picture in a PDF. The two parts may differ in size. */
export type Picture = { name: string; colors: Bytes; alpha: Bytes };

export async function toPdf(drawing: Drawing, logo: Pixels | null, millimetres: number): Promise<Uint8Array<ArrayBuffer>> {
  const side = millimetres * POINTS_PER_MM;
  const unit = side / drawing.size;
  const { background, logo: area } = drawing;
  // PDF counts from the bottom, so the page is flipped once.
  const content = [
    background && `${rgb(background)} rg 0 0 ${n(side)} ${n(side)} re f`,
    `q ${n(unit)} 0 0 ${n(-unit)} ${n(MARGIN * unit)} ${n(side - MARGIN * unit)} cm`,
    codeOperators(drawing),
    logo && area && `q ${n(area.width)} 0 0 ${n(-area.height)} ${n(area.x)} ${n(area.y + area.height)} cm /Logo Do Q`,
    "Q",
  ]
    .filter(Boolean)
    .join("\n");
  return writePdf({
    title: "QR code",
    width: side,
    height: side,
    content,
    drawing,
    pictures: logo && area ? [pictureOf("Logo", logo)] : [],
  });
}

/** Sizes are in points. `bleed` is extra colour around the page that a print shop cuts off. */
export async function writePdf({
  title,
  width,
  height,
  bleed = 0,
  content,
  drawing,
  pictures,
}: {
  title: string;
  width: number;
  height: number;
  bleed?: number;
  content: string;
  /** The code on the page, for its gradients. */
  drawing: Drawing;
  pictures: Picture[];
}): Promise<Uint8Array<ArrayBuffer>> {
  const text = new TextEncoder();
  const objects: { dictionary: string; stream?: Uint8Array<ArrayBuffer> }[] = [];
  const add = (dictionary: string, stream?: Uint8Array<ArrayBuffer>) => objects.push({ dictionary, stream });
  const fades = shadings(drawing);
  const FIRST_PICTURE = 6;

  add("/Type /Catalog /Pages 2 0 R");
  add("/Type /Pages /Kids [3 0 R] /Count 1");
  const media = `[0 0 ${n(width + 2 * bleed)} ${n(height + 2 * bleed)}]`;
  const trim = `[${n(bleed)} ${n(bleed)} ${n(bleed + width)} ${n(bleed + height)}]`;
  const names = pictures.map(({ name }, index) => `/${name} ${FIRST_PICTURE + 2 * index} 0 R`);
  add(
    `/Type /Page /Parent 2 0 R /MediaBox ${media} /BleedBox ${media} /TrimBox ${trim} /Contents 4 0 R /Resources << ` +
      (fades.length ? `/Shading << ${fades.join(" ")} >> ` : "") +
      (names.length ? `/XObject << ${names.join(" ")} >> ` : "") +
      ">>",
  );
  add("/Filter /FlateDecode", await deflate(text.encode(content)));
  add(`/Title (${title}) /Producer (TapTrail)`);
  const image = (part: Bytes) =>
    `/Type /XObject /Subtype /Image /Width ${part.width} /Height ${part.height} /BitsPerComponent 8 /Filter /FlateDecode`;
  for (const { colors, alpha } of pictures) {
    add(`${image(colors)} /ColorSpace /DeviceRGB /SMask ${objects.length + 2} 0 R`, await deflate(colors.bytes));
    add(`${image(alpha)} /ColorSpace /DeviceGray`, await deflate(alpha.bytes));
  }

  const parts: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  const write = (part: string | Uint8Array<ArrayBuffer>) => {
    const bytes = typeof part === "string" ? text.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  // The second line marks the file as binary, so nothing changes its line ends.
  write("%PDF-1.4\n");
  write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const offsets = objects.map(({ dictionary, stream }, index) => {
    const offset = length;
    write(`${index + 1} 0 obj\n<< ${dictionary}${stream ? ` /Length ${stream.length}` : ""} >>\n`);
    if (stream) {
      write("stream\n");
      write(stream);
      write("\nendstream\n");
    }
    write("endobj\n");
    return offset;
  });
  const table = length;
  write(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (const offset of offsets) write(`${String(offset).padStart(10, "0")} 00000 n \n`);
  write(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${table}\n%%EOF\n`);

  const file = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    file.set(part, at);
    at += part.length;
  }
  return file;
}
