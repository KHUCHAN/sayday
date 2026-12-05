import { spawn } from "node:child_process";
import { build } from "esbuild";
await import("./build-electron.mjs");
const vite = spawn(process.execPath, ["node_modules/vite/bin/vite.js"], {
  stdio: "inherit",
});
let desktop;
const cleanup = () => {
  desktop?.kill();
  vite.kill();
};
process.on("SIGINT", cleanup);
process.on("SIGTERM", cleanup);
for (let tries = 0; tries < 80; tries++) {
  try {
    await fetch("http://127.0.0.1:5173");
    break;
  } catch {
    await new Promise((r) => setTimeout(r, 150));
  }
}
const { default: electron } = await import("electron");
desktop = spawn(electron, ["."], {
  stdio: "inherit",
  env: { ...process.env, SAYDAY_DEV_URL: "http://127.0.0.1:5173" },
});
desktop.on("exit", () => {
  cleanup();
  process.exit();
});
