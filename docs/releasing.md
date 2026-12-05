# Releasing

The initial release is an Apple Silicon community build. It is not Apple notarized. No developer certificate is included in this repository.

1. Use Node 24 LTS and the pinned pnpm version. `pnpm install --frozen-lockfile` and `pnpm setup:desktop`.
2. Run `pnpm test`, `pnpm test:integration`, and inspect screenshots and the accessibility output.
3. On macOS, regenerate the icon if the selected source changes: `node scripts/create-icon.mjs`.
4. `pnpm dist:mac`. This produces the app, DMG and ZIP under `release/`.
5. Launch and operate the packaged app. Verify microphone usage description, native example voice, import/playback, persistence, and settings.
6. Publish source and test evidence, then attach distribution artifacts and SHA-256 checksums to a GitHub release. Never commit `release/`, personal practice data, a signing certificate, or API credentials.

For broad consumer distribution, replace `build.mac.identity: null` with a configured Developer ID identity in a private release environment, enable hardened runtime/entitlements as appropriate, and notarize/staple with your own Apple account. Verify OS permission prompts and Keychain continuity on the signed release. Apple credentials belong in private CI secrets, not the app or repository.

Live assessment smoke test, once a valid user-owned Azure resource is available: enter endpoint/key in the app, enable consent, import a known short sentence, request feedback, verify aggregate and phoneme scores, disable consent, verify no upload occurs, then remove the key. Contract fixtures do not replace this live check.
