import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32 as known } from "node:zlib";
import { expect, it } from "vitest";
import { crc32, uniqueNames, zip } from "@/lib/zip";

it("counts the same checksum as zlib", () => {
  for (const text of ["", "123456789", "ü".repeat(5000)]) expect(crc32(Buffer.from(text))).toBe(known(text));
});

it("gives every file its own name, also where case does not matter", () => {
  expect(uniqueNames(["a-qr", "A-qr", "b-qr", "a-qr"], ".png")).toEqual(["a-qr.png", "A-qr-2.png", "b-qr.png", "a-qr-3.png"]);
});

it("makes a file that another program opens", async () => {
  const files = [
    { name: "one.png", bytes: new Uint8Array([1, 2, 3, 255]) },
    { name: "zwei-ü.svg", bytes: new Uint8Array(Buffer.from("<svg/>")) },
    { name: "empty.png", bytes: new Uint8Array() },
  ];
  const folder = mkdtempSync(join(tmpdir(), "taptrail-zip-"));
  try {
    const path = join(folder, "codes.zip");
    writeFileSync(path, Buffer.from(await zip(files).arrayBuffer()));
    const script =
      "import json,sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(json.dumps([[i.filename,z.read(i).hex()] for i in z.infolist()]))";
    const found = JSON.parse(execFileSync("python", ["-I", "-c", script, path], { encoding: "utf8" }));
    expect(found).toEqual(files.map(({ name, bytes }) => [name, Buffer.from(bytes).toString("hex")]));
  } finally {
    rmSync(folder, { recursive: true });
  }
});
