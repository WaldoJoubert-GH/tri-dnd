# tri-dnd

A desktop app on the same stack as tri-code: Tauri 2 (Rust), SolidJS, TypeScript, Vite and Bun. For now it is a blank window with saved state, self-update and an in-app changelog.

## Development

```
bun install
bun run tauri dev     # the app, with hot reload
bun run typecheck
bun run test
cargo test --manifest-path src-tauri/Cargo.toml
```

The dev server uses port 1440, so it runs beside tri-code's (1420).

## State

`src/shared/state/state.ts` holds one Solid store. Any change is saved, debounced, to `state.json` in the app's config folder (`state.dev.json` in dev builds). To save something new, add it to `Persisted`, `defaults` and `migrate` in `src/shared/state/migrate.ts`; anything `migrate` doesn't return is dropped.

`src-tauri/src/shared/store.rs` writes the file so that a power cut can't tear it, keeps a backup, and moves an unreadable file aside instead of overwriting it.

## Releases and updates

Pushing a `v*` tag runs `.github/workflows/release.yml`, which builds the Windows installers and the macOS apps (Apple Silicon and Intel), signs the update bundles and publishes a GitHub Release. The version lives only in `package.json`.

First add a `## <version>` section to `CHANGELOG.md`: it becomes the release notes, and the release fails without it. Commit it, then:

```
bun pm version patch          # or minor, major, or 1.2.3; commits and tags v<version>
git push --follow-tags
```

The first release is already version 0.1.0, so tag it directly: `git tag -a v0.1.0 -m v0.1.0`.

Installed copies check the latest release's `latest.json` at startup and every 6 hours, download a newer version in the background, and show "↻ Restart to update" in the bottom corner. Click the version there to check now and read the changelog. Dev builds never update.

This needs:

- A **public** repository at `WaldoJoubert-GH/tri-dnd` (the endpoint in `tauri.conf.json`); installed copies can't read a private one's releases.
- `main` as the default branch, which the CI and cache workflows run on.
- The `TAURI_SIGNING_PRIVATE_KEY` repository secret: the contents of `~/.tauri/tri-dnd.key`, on the machine that made it. It has no password. Back it up: if it is lost, installed copies can't verify new releases and must be reinstalled by hand.

The macOS builds are ad-hoc signed but not notarized, so Gatekeeper blocks the first launch: System Settings → Privacy & Security → Open Anyway.
