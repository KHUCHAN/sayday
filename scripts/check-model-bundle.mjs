import { access } from "node:fs/promises";
try {
  await access("model-runtime/sayday-model/sayday-model");
  await access("model-runtime/sayday-model/_internal/model-cache/models");
} catch {
  throw new Error(
    "The free offline model must be bundled. Run pnpm setup:model and pnpm build:model before packaging.",
  );
}
