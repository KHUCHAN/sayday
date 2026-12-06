import { build } from "esbuild";
import { mkdir, copyFile } from "node:fs/promises";
await build({
  entryPoints: ["electron/main.ts"],
  outfile: "dist-electron/main.cjs",
  bundle: true,
  platform: "node",
  target: "node24",
  format: "cjs",
  external: ["electron"],
});
await build({
  entryPoints: ["electron/preload.ts"],
  outfile: "dist-electron/preload.cjs",
  bundle: true,
  platform: "node",
  target: "node24",
  format: "cjs",
  external: ["electron"],
});
await mkdir("dist/licenses", { recursive: true });
for (const [source, name] of [
  ["LICENSE", "Sayday-MIT.txt"],
  ["THIRD_PARTY_NOTICES.md", "THIRD_PARTY_NOTICES.md"],
  ["node_modules/@fontsource-variable/nunito/LICENSE", "Nunito-OFL.txt"],
  ["node_modules/@fontsource-variable/dm-sans/LICENSE", "DM-Sans-OFL.txt"],
  ["node_modules/@fontsource/noto-sans-kr/LICENSE", "Noto-Sans-KR-OFL.txt"],
  ["model/licenses/Pronunciada-LICENSE.txt", "Pronunciada-Apache-2.0.txt"],
  ["model/licenses/Pronunciada-NOTICE.txt", "Pronunciada-NOTICE.txt"],
])
  await copyFile(source, `dist/licenses/${name}`);
