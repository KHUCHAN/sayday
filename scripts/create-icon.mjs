import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
await mkdir("build/sayday.iconset", { recursive: true });
for (const size of [16, 32, 128, 256, 512]) {
  execFileSync(
    "/usr/bin/sips",
    [
      "-s",
      "format",
      "png",
      "-z",
      String(size),
      String(size),
      "public/assets/app-icon.png",
      "--out",
      `build/sayday.iconset/icon_${size}x${size}.png`,
    ],
    { stdio: "ignore" },
  );
  execFileSync(
    "/usr/bin/sips",
    [
      "-s",
      "format",
      "png",
      "-z",
      String(size * 2),
      String(size * 2),
      "public/assets/app-icon.png",
      "--out",
      `build/sayday.iconset/icon_${size}x${size}@2x.png`,
    ],
    { stdio: "ignore" },
  );
}
// ICNS PNG representations avoid depending on iconutil's platform-specific decoder.
const chunks = [];
for (const [type, name] of [
  ["icp4", "16x16"],
  ["icp5", "32x32"],
  ["icp6", "32x32@2x"],
  ["ic07", "128x128"],
  ["ic08", "256x256"],
  ["ic09", "512x512"],
  ["ic10", "512x512@2x"],
]) {
  const png = await readFile(`build/sayday.iconset/icon_${name}.png`);
  const header = Buffer.alloc(8);
  header.write(type);
  header.writeUInt32BE(png.length + 8, 4);
  chunks.push(header, png);
}
const header = Buffer.alloc(8);
header.write("icns");
header.writeUInt32BE(8 + chunks.reduce((sum, b) => sum + b.length, 0), 4);
await writeFile("build/sayday.icns", Buffer.concat([header, ...chunks]));
