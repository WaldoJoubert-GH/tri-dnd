# tri-dnd

A desktop app on the same stack as tri-code: Tauri 2 (Rust), SolidJS, TypeScript, Vite and Bun. It keeps D&D character sheets, with saved state, self-update and an in-app changelog.

## Development

```
bun install
bun run tauri dev     # the app, with hot reload
bun run typecheck
bun run test
cargo test --manifest-path src-tauri/Cargo.toml
```

The dev server uses port 1440, so it runs beside tri-code's (1420).

## Characters

`src/modules/characters/` is the sheet: `rules.ts` has the game's sums, `sheet.ts` the open character with its rolls and autosave, `icons.ts` which icon stands for what, and the `.tsx` files the screens.

`src-tauri/src/characters.rs` keeps the characters in SQLite, in the app's data folder (`%APPDATA%\dev.tridnd.desktop` on Windows): `characters.db`, or `characters.dev.db` in dev builds. Tokens and backgrounds are files in `media` beside it (`media.dev`), which `media.rs` keeps and a sheet names; ones no sheet or earlier version names are deleted at startup. A sheet is stored as JSON, so a new field needs no migration: add it to `Character` in `types.ts` and to `blank()` in `starters.ts`, which fills it in for sheets saved before it.

`library.ts` fills a sheet in from a species, class and background, and `LibraryPanel.tsx` is where spells, weapons, gear, feats and features are looked up. Both read `srd.json`, the 2024 free rules from [Open5e](https://open5e.com), which ships with the app so it works offline. To update it, run `bun scripts/open5e.ts`; don't edit it by hand. The script also corrects what Open5e gets wrong, such as which spells roll an attack.

Books the player adds sit beside the free rules in `LibraryPanel.tsx`; `BooksPanel.tsx` manages them and `books.rs` keeps them in the characters' database. `library.ts` doesn't use them: filling a sheet in needs the 2024 rules' classes. They come from two places:

- Files of the [Aurora](https://aurorabuilder.com/documentation/) character builder that the player picks, read by `aurora.ts`. Spells, weapons, gear, magic items and feats are kept; classes, species and backgrounds are skipped. Don't add links to Aurora's content indexes or ship anything from them: they hold the text of books that aren't openly licensed.
- Open5e, for the books in `OFFERS` in `books.ts`, downloaded when the player asks. They aren't shipped because most are under the OGL, whose terms would then apply to the app. `open5e.ts` turns Open5e's answers into entries, for these and for `scripts/open5e.ts`.

The player's own homebrew is a third kind of book, described under Homebrew below.

An entry added to a sheet from one of these ends with the book it's from and its licence, as the licences ask for credit.

`srd.json` is from the System Reference Document 5.2 by Wizards of the Coast LLC, available at [dndbeyond.com/srd](https://www.dndbeyond.com/srd) under the [Creative Commons Attribution 4.0 licence](https://creativecommons.org/licenses/by/4.0/legalcode). Add only content with a licence that allows it: books that aren't in the SRD can't ship with the app.

`PdfPanel.tsx` saves a sheet as a PDF. `PdfPages.tsx` draws it as A4 pages, filled by measuring, and `src-tauri/src/pdf.rs` has the webview print them to a file. Only Windows can do that; elsewhere the system's print window opens, which can save a PDF too. Every PDF has to keep the credit for the free rules on its last page. `prototype/pdf-export/` has the designs it was picked from.

Every roll throws 3D dice over the sheet. `sheet.ts` asks for dice, waits for them to land and adds them up with `score` in `rules.ts`; only one roll runs at a time, and starting another, leaving the sheet or quitting lands it at once. `DiceLayer.tsx` shows the dice and results, `DiceMenu.tsx` is the button at the bottom left, and `DicePanel.tsx` changes how they look.

`src/modules/dice/` is the dice themselves. `physics.ts` tumbles them with [Rapier](https://rapier.rs), and the face that lands up is the roll: nothing is decided beforehand. `tray.ts` draws them with [three.js](https://threejs.org), on `shapes.ts` and `material.ts`. `style.ts` is a character's dice look, saved as `dice` in the sheet; `settings.ts` is what's kept per computer. Both libraries load when a sheet opens. Without WebGL, or for dice that don't exist such as a d3, `pool.ts` rolls plain numbers. Keep the shader in `material.ts` cheap to compile: loops over computed noise froze the window for seconds on Windows. `prototype/dice-v2.html` has the design it was built from.

`story.ts` has who a character is: the people they know, their secrets and their journal's pages. `Roleplay.tsx` is the tab for playing, `Journal.tsx` the page for writing, and `StoryWindows.tsx` the windows both open. A page is private unless it's set to be shared, and sharing with the party never includes secrets. `prototype/roleplay.html` has the designs they were picked from.

`lucide-solid` is pinned to 1.91.0. That release has no types for some icons, such as `trash-2` and `history`; pick another icon when TypeScript can't find one.

A character's look (`look.ts`, `Backdrop.tsx`, `AppearancePanel.tsx`) follows tri-code's project appearance. `src/shared/backdrop.ts`, which draws the effects, and `animated.ts` are copied from there. The effects are ported from [Zeron](https://github.com/zeronsh/zeron) under the MIT licence in that file.

## Homebrew

`src/modules/homebrew/` is for writing books. `model.ts` has the kinds of entries and their fields: a new field there gets its place in the form, and is filled in for books saved before it. A homebrew book is saved as one of the books above, by `books.rs`, with a key that starts with `own:`. What was written is under `own`, and `toBook` works out the spells, weapons, gear, feats and features the rules lookup reads from it. House rules are only there to read: they don't change a sheet's numbers.

`HomebrewPage.tsx` is the books on the first screen, under the characters; `prototype/sheet-books/first-screen.html` has the designs it was picked from. `editor.ts` is the open book and its autosave, `Workshop.tsx` the screen, `TryPanel.tsx` tries an entry out on a copy of a character, and `BookPages.tsx` is the finished book, printed the way a character's PDF is. `Writing.tsx` is the box for Markdown, which shows it rendered until it's clicked. `suggest.ts` lists what the free rules and the other books have in a field, to pick from in the form. `copy.ts` starts an entry from the free rules or another book and keeps the credit, which the finished book has to show. Books can come from other people, so `readDraft` checks everything in a file, and `prose.ts` leaves out links, pictures and anything else that could load or run. `prototype/homebrew.html` has the designs it was picked from.

## Assistant

`src/modules/agent/` is the panel beside a sheet or a homebrew book (Ctrl K) where a player asks things or says what they want, and a model they have an API key for fills it in. It's built on [pi](https://www.npmjs.com/package/@earendil-works/pi-agent-core), and loaded when it's first opened.

- `sheetTools.ts` and `bookTools.ts` are everything it can read and change, and what it's told about its work. A tool works on a plain copy and goes by the same rules as the page: `rules.ts`, `library.ts` and `feats.ts` for a sheet, and the fields in `homebrew/model.ts` for a book, where a new field or kind of entry needs nothing here. It returns the line shown to the player, or throws what's wrong in words the model can act on. Something new to change is a new tool there, with a test. What both share is in `tool.ts`.
- `session.ts` is one conversation. All the changes in a message are tried on a copy, shown on one card, and are made together once the player agrees, or right away with Apply without asking. Undo puts back only what the card changed.
- `chats.ts` keeps one chat for each character and book in the database (`src-tauri/src/chats.rs`), until New chat is pressed.
- `ChangeWindow.tsx` is the window for a change on a card, made from the parameters of its tool. `details` on a tool adds what the model left out, such as the fields of the entry it changes.
- `providers.ts` has the providers, and the model each starts with. A provider with another address also needs it in `src-tauri/capabilities/default.json`, as calls go through Rust: most providers don't let web pages call them.
- `AssistantPanel.tsx` is the panel, and signing in. `SheetAssistant.tsx` and `BookAssistant.tsx` put it beside a sheet and a book.

The API key is kept by the system (Credential Manager on Windows, the keychain on macOS) through `src-tauri/src/assistant.rs`, and never in `state.json`. What the model writes is shown without links or pictures (`prose.ts`), which could carry what it has read elsewhere.

## State

`src/shared/state/state.ts` holds one Solid store for settings. Any change is saved, debounced, to `state.json` in the app's config folder (`state.dev.json` in dev builds). To save something new, add it to `Persisted`, `defaults` and `migrate` in `src/shared/state/migrate.ts`; anything `migrate` doesn't return is dropped.

`src-tauri/src/shared/store.rs` writes the file so that a power cut can't tear it, keeps a backup, and moves an unreadable file aside instead of overwriting it.

## Releases and updates

Pushing a `v*` tag runs `.github/workflows/release.yml`, which builds the Windows installers and the macOS apps (Apple Silicon and Intel), signs the update bundles and publishes a GitHub Release. The version lives only in `package.json`.

First add a `## <version>` section to `CHANGELOG.md`: it becomes the release notes, and the release fails without it. Commit it, then:

```
bun pm version patch          # or minor, major, or 1.2.3; commits and tags v<version>
git push --follow-tags
```

The first release is already version 0.1.0, so tag it directly: `git tag -a v0.1.0 -m v0.1.0`.

Installed copies check the latest release's `latest.json` at startup and every 6 hours, download a newer version in the background, and show "Restart to update" in the bottom corner. Click the version there to check now and read the changelog. Dev builds never update.

This needs:

- A **public** repository at `WaldoJoubert-GH/tri-dnd` (the endpoint in `tauri.conf.json`); installed copies can't read a private one's releases.
- `main` as the default branch, which the CI and cache workflows run on.
- The `TAURI_SIGNING_PRIVATE_KEY` repository secret: the contents of `~/.tauri/tri-dnd.key`, on the machine that made it. It has no password. Back it up: if it is lost, installed copies can't verify new releases and must be reinstalled by hand.

The macOS builds are ad-hoc signed but not notarized, so Gatekeeper blocks the first launch: System Settings → Privacy & Security → Open Anyway.
