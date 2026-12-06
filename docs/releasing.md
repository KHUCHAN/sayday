# Release the free offline app

1. Use Node 24, pnpm 11.25.0 and Python 3.13 on macOS 14+.
2. Run `pnpm install --frozen-lockfile`, `pnpm setup:desktop`, `pnpm setup:model`, and `pnpm build:model`.
3. Run `pnpm test` and `pnpm test:integration`. Real local inference must run; do not substitute fixtures or pass a missing model.
4. `pnpm dist:mac` bundles engine, Python, weights and licenses. Packaging refuses to proceed without the runtime.
5. `pnpm test:packaged` operates the actual app, including local word/phoneme feedback and restart persistence.
6. Publish DMG, ZIP and SHA-256 checksums. Keep private dataset audio, model caches and runtime build directories out of Git. The runtime ships inside the app distribution.

The Apple Silicon community build is not Developer ID signed or notarized. Those need a privately configured Apple Developer identity. No credentials are included. PyInstaller signs its local worker ad hoc. Verify signed upgrades and microphone prompts before broad signed distribution.
