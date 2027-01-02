# Changelog

Each release's section becomes its GitHub Release notes, and tri-dnd shows this file in the About dialog. Add a `## <version>` section above the newest one before tagging.

## 0.3.0 — 2027-01-02

- An assistant beside the sheet: press Ctrl K or Ask, and say what happened or what you want filled in, such as "I took 9 damage and cast Shield" or "we reached level 5". It reads your sheet, looks things up in the rules and your books, and shows every change for you to agree to. Leave any out, undo them after, or let it apply them without asking.
- Ask for ideas next to what's still empty under Roleplay: your flaw, voice, habits and the rest.
- The assistant writes homebrew too. Press Ctrl K or Ask in a book and describe what you want, such as "a level 2 spell about salt water": it compares it with the official rules, then fills in the entry that's open or adds new ones, chapters and random tables. It can also check what you have.
- Click a change on the assistant's card to see all its fields and details, and change them before you apply it.
- Each character and homebrew book keeps its own chat with the assistant, also after you close tri-dnd. New chat clears it.
- To use the assistant, add an API key from Anthropic, OpenAI, Google, OpenRouter or OpenCode, which charge you for what you use. The key is kept by your computer's credential store. What you write, and what the assistant reads on the sheet or in your books, goes to the provider you chose.
- Your homebrew books are on the first screen, under your characters. Open, import, duplicate, export and delete them from there.
- The fields of a homebrew entry, such as a spell's range or a weapon's properties, are combo boxes: pick from what the free rules and your other books use, or write your own.
- Spells have a school of magic: in the free rules, in homebrew books and on the sheet, and to filter by in Rules. Import or download a book again to get its spells' schools.
- Say which subclasses and feats give a homebrew spell, beside its classes: pick from the free rules and your books, or write your own. The spell is listed under them in Rules, and a character's own subclass spells are shown with their class's.
- The boxes you write a homebrew book in show headings, bold, lists and tables as they look. Click the text to edit its Markdown.
- In a homebrew book, a name in square brackets, such as [Fireball], is shown in the book's colour, in the text and in titles and details.
- Dice in a homebrew book, such as 2d4 or 1d8+2d6, are in its colour too, with the brackets around them. Select them to roll.
- Dice in the text of spells, attacks, features, feats and limited uses can be rolled from there as well, in 3D when a character's sheet is open.
- Set a spell's damage by character level, in a homebrew book or on the sheet: add the levels you want, each with its dice. A homebrew spell says what it rolls at each, unless your description already does.

## 0.2.0 — 2027-01-01

- Write homebrew books of your own, under Homebrew on the first screen: house rules, spells, weapons, items, feats, species, subclasses and creatures, in chapters with your own writing and tables to roll on. Start an entry from one in the rules, and try it out on one of your characters as you write.
- What you write is under Rules with the other books and can be added to a sheet. A homebrew feat brings its bonuses, and removing it takes them back.
- Read a homebrew book with its cover and chapters, save it as a PDF, or export it to share with your table.
- Add books to the rules: your own content files from the Aurora character builder, or openly licensed books downloaded from Open5e, such as the 2014 free rules, Deep Magic and Vault of Magic. Their spells, weapons, gear and feats are kept on your computer and work offline.
- The magic items in the 2024 free rules are there to browse and add.
- Real 3D dice: select any bonus, attack or spell and the dice tumble across the sheet. What lands up is the roll, and the result shows at the bottom right. Click anywhere to clear them.
- A dice button at the bottom left, to pick any dice from d4 to d100 and throw them together, with a modifier and advantage or disadvantage.
- Right-click a bonus to roll it with advantage or disadvantage, or an attack's damage to roll it as a critical hit.
- Customise each character's dice under Customise dice in that menu: ready-made sets, or your own colours, pattern, finish, glitter, edges and numbers, for all of them or only the d20. They're saved with the sheet.
- Choose the dice's size and sound there too, and whether they tumble, just land, or stay away.
- Choose feats under Features & traits: the sheet shows which ones your level, class, species and background give you, checks what each needs, and adds what it changes. Removing a feat takes that back. Write homebrew feats too, with ability scores, skills, tools, bonuses and limited uses of their own.
- Write in a subclass of your own, as you can a species, class or background. The ones in your homebrew books are listed for their class, and fill in their features by level.
- Dropdowns are combo boxes now: type to find an option, or open the list and pick one.

## 0.1.0 — 2027-01-01

- Character sheets: roll checks, saves, attacks and spells, track hit points, slots, rests and conditions, and edit everything on the sheet.
- Fill in a sheet from the 2024 free rules: pick a species, class, subclass and background to get saves, hit points, spell slots, features, limited uses, training, gear and attacks. Do it again after gaining a level.
- Browse every spell, weapon, piece of gear, feat and class feature in the free rules, and add them to the sheet, or look them up under Rules on the first screen. It all works offline.
- Pact magic, for warlocks: slots of one level that come back on a short rest.
- Every change is saved. Earlier versions of a sheet can be kept and restored, deleted characters brought back, and characters imported and exported as files, one or all at once.
- Save a character as a PDF to print or share: a paper sheet in their colour, with boxes to tick, and their features and spells in short or in full.
- A Roleplay tab for playing in character: pick who's in the scene to see how you feel about them and which of your secrets they don't know. Keep your trait, ideal, bond, flaw, voice, habits and things you'd say at hand, and take inspiration for playing to them.
- A Journal beside the sheet for backstory chapters and a diary of sessions, with questions to answer when you're stuck. Choose who can read each page, then copy the story for the party or your DM.
- Each character has a look of their own: a token, a colour, a background (a preset, or your own image, GIF or video), dither and halftone effects, and see-through, round or lifted panels.
- The sheet is laid out like a paper one, in ornate frames of the character's colour.
- Icons beside abilities, skills, conditions, damage types and buttons, so they're quicker to recognise.
- Light and dark themes, or the system's.
- The app remembers its state, updates itself and shows this changelog.
