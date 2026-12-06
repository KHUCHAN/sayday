import { access, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
try {
  await access("model-runtime/sayday-model/sayday-model");
  await access("model-runtime/sayday-model/_internal/model-cache/models");
  const manifest = JSON.parse(
    await readFile("model/accent-manifest.json", "utf8"),
  );
  for (const [name, expected] of Object.entries(manifest.files)) {
    const bytes = await readFile(
      `model-runtime/sayday-model/_internal/model-cache/accent/${name}`,
    );
    if (createHash("sha256").update(bytes).digest("hex") !== expected)
      throw new Error(`Accent model integrity failed: ${name}`);
  }
  await access("model-runtime/sayday-model/_internal/accent-manifest.json");
} catch {
  throw new Error(
    "The free offline model must be bundled. Run pnpm setup:model and pnpm build:model before packaging.",
  );
}
