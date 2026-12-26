import { MARGIN, type Drawing, type Paint } from "@/lib/qr/draw";

/**
 * A one-page PDF of exactly the printed size, with the code as sharp outlines
 * instead of pixels. It is written here by hand (ISO 32000-1): a page, a few
 * paths, two kinds of gradient and one picture need no library, which would
 * add several hundred kilobytes to the page.
 */

export type Pixels = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };

const POINTS_PER_MM = 72 / 25.4;
const n = (value: number) => String(Math.round(value * 10_000) / 10_000);
const rgb = (hex: string) => [1, 3, 5].map((at) => n(parseInt(hex.slice(at, at + 2), 16) / 255)).join(" ");

const operators: Record<string, string> = { M: "m", L: "l", C: "c", Z: "h" };
const toPdfPath = (d: string) =>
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

export async function toPdf(drawing: Drawing, logo: Pixels | null, millimetres: number): Promise<Uint8Array<ArrayBuffer>> {
  const text = new TextEncoder();
  const objects: { dictionary: string; stream?: Uint8Array<ArrayBuffer> }[] = [];
  const add = (dictionary: string, stream?: Uint8Array<ArrayBuffer>) => objects.push({ dictionary, stream });

  const side = millimetres * POINTS_PER_MM;
  const unit = side / drawing.size;
  const { background, shapes, logo: area } = drawing;
  const shadings = shapes.flatMap(({ paint }, index) =>
    typeof paint === "string" ? [] : [`/S${index} ${shading(paint)}`],
  );

  // PDF counts from the bottom, so the page is flipped once.
  const content = [
    background && `${rgb(background)} rg 0 0 ${n(side)} ${n(side)} re f`,
    `q ${n(unit)} 0 0 ${n(-unit)} ${n(MARGIN * unit)} ${n(side - MARGIN * unit)} cm`,
    ...shapes.map(({ d, paint }, index) =>
      typeof paint === "string" ? `${rgb(paint)} rg\n${toPdfPath(d)}f*` : `q\n${toPdfPath(d)}W* n /S${index} sh Q`,
    ),
    logo && area && `q ${n(area.width)} 0 0 ${n(-area.height)} ${n(area.x)} ${n(area.y + area.height)} cm /Logo Do Q`,
    "Q",
  ]
    .filter(Boolean)
    .join("\n");

  add("/Type /Catalog /Pages 2 0 R");
  add("/Type /Pages /Kids [3 0 R] /Count 1");
  const page = `[0 0 ${n(side)} ${n(side)}]`;
  add(
    `/Type /Page /Parent 2 0 R /MediaBox ${page} /TrimBox ${page} /Contents 4 0 R /Resources << ` +
      (shadings.length ? `/Shading << ${shadings.join(" ")} >> ` : "") +
      (logo && area ? "/XObject << /Logo 6 0 R >> " : "") +
      ">>",
  );
  add("/Filter /FlateDecode", await deflate(text.encode(content)));
  add("/Title (QR code) /Producer (TapTrail)");
  if (logo && area) {
    const count = logo.width * logo.height;
    const colors = new Uint8Array(count * 3);
    const alpha = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      colors.set(logo.data.subarray(i * 4, i * 4 + 3), i * 3);
      alpha[i] = logo.data[i * 4 + 3];
    }
    const image = `/Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /BitsPerComponent 8 /Filter /FlateDecode`;
    add(`${image} /ColorSpace /DeviceRGB /SMask 7 0 R`, await deflate(colors));
    add(`${image} /ColorSpace /DeviceGray`, await deflate(alpha));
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
