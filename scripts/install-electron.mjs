import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { existsSync, writeFileSync, mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const root = dirname(require.resolve("electron/package.json"));
const normal = spawnSync(process.execPath, [join(root, "install.js")], {
  stdio: "pipe",
});
if (normal.status !== 0) {
  if (process.platform !== "darwin") {
    process.stderr.write(normal.stderr);
    process.exit(1);
  }
  // Hardened app-bundled Node can reject Electron's native ZIP extractor.
  // Use macOS's system ZIP tool on the same checksum-verified official artifact.
  const electronRequire = createRequire(join(root, "install.js"));
  const { downloadArtifact } = electronRequire("@electron/get");
  const { version } = electronRequire("./package.json");
  const zip = await downloadArtifact({
    version,
    artifactName: "electron",
    platform: "darwin",
    arch: process.arch,
    checksums: electronRequire("./checksums.json"),
  });
  mkdirSync(join(root, "dist"), { recursive: true });
  const extraction = spawnSync(
    "/usr/bin/ditto",
    ["-x", "-k", zip, join(root, "dist")],
    { stdio: "inherit" },
  );
  if (extraction.status !== 0) process.exit(1);
  writeFileSync(join(root, "path.txt"), "Electron.app/Contents/MacOS/Electron");
}
console.log("Electron is ready.");
