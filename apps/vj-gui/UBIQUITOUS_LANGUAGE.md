# Ubiquitous Language

The vocabulary `apps/vj-gui` uses for itself and the TouchDesigner projects behind it.
Terms are canonical: prefer them in code, tests, commits, and conversation.

Scope is this app only. `td-core` is a general-purpose library and knows none of
these terms — it has instances, params, calls, and streams. Paths below are
relative to `apps/vj-gui`.

## Loadable content

| Term       | Definition                                                                               | Aliases to avoid                    |
| ---------- | ---------------------------------------------------------------------------------------- | ----------------------------------- |
| **Tox**    | A TouchDesigner `.tox` component file, the only unit a Loader can load                   | Component, patch, file              |
| **Scene**  | A folder holding a `meta.json` and a matching `<name>.tox`, pickable with a thumbnail    | Visual, clip, source                |
| **Effect** | A folder holding a matching `<name>.tox`, pickable by name alone                         | Filter, FX, overlay, post           |
| **Group**  | The first-level folder an Effect sits under on disk, historically its tag — not modelled | Category, effect tag, effect folder |

## Catalogs

| Term               | Definition                                                                                                                                            | Aliases to avoid               |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| **Scene catalog**  | Every Scene the GUI can offer, plus the Tags in picker order                                                                                          | Scene library, scene list      |
| **Effect catalog** | Every Effect the GUI can offer, in name order                                                                                                         | Effect library, effect list    |
| **Sync**           | Reconciling a catalog with the folders on disk: rows added, updated, pruned                                                                           | Refresh, reindex, import       |
| **Scan**           | Reading the folders on disk into catalog rows, without touching a database                                                                            | Crawl, walk, discover          |
| **Snapshot**       | The tracked `data/snapshots/*.sql` text a catalog or the Wordbank is exported to                                                                      | Dump, backup, fixture, seed    |
| **Export**         | Writing a catalog or the Wordbank out to its Snapshot                                                                                                 | Save, dump, commit             |
| **Restore**        | Rebuilding a `.db` from its Snapshot; the rows are ready to serve as they land                                                                        | Import, load, seed             |
| **Tag**            | A label a Scene carries, used to filter the Scene picker; authored, never scanned                                                                     | Category, genre, keyword       |
| **Rank**           | A Scene's manual sort weight; higher sorts first, absent sorts last                                                                                   | Priority, order, weight        |
| **Hidden**         | A Scene or Effect the picker leaves out; authored in the GUI, never scanned                                                                           | Disabled, archived, deleted    |
| **Favorite**       | An Effect the picker also lists up top; authored in the GUI, never scanned                                                                            | Starred, pinned, bookmarked    |
| **Show hidden**    | The picker state that lists the Hidden entries beside the rest, the only way to unhide one                                                            | Edit mode, manage mode, unlock |
| **Tag rail**       | The Scene picker's row of Tags under the grid, in picker order, with All pinned first — every authored Tag, including one whose Scenes are all Hidden | Tag list, sidebar, tabs        |
| **Context menu**   | The right-click menu on an item — every authored edit that item offers, and nowhere else; a Scene, an Effect and a Page slot also offer Copy there    | Right-click menu, actions      |
| **Scene tile**     | A Scene's thumbnail button in the Scene picker; clicking it loads the Scene on the Selected layer, dragging it onto the Tag rail files it             | Card, cell                     |

## Pages

| Term                 | Definition                                                                                                                                              | Aliases to avoid                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| **Page**             | A named grid, eight Page slots wide, that Scenes and Effects are placed on by hand; authored end to end                                                 | Deck, bank, tab, composition        |
| **Page slot**        | One position on a Page, counted left to right then down; empty, or holding one Scene or Effect by kind and name                                         | Slot (on its own), cell, clip       |
| **Page picker**      | The panel that shows one Page at a time with a rail of every Page under it; it swaps with the Scene picker, and clicking a filled Page slot Loads it    | Grid, clip launcher, deck           |
| **Missing**          | A Page slot whose Scene or Effect is no longer in its catalog; it keeps its place and its name, and cannot be Loaded                                    | Broken, orphaned, dangling          |
| **Picker clipboard** | The one Scene or Effect last copied from a Context menu, held in the page's memory until the next Copy or a reload; only a Page slot can be pasted into | Clipboard (on its own), copy buffer |

## Playback

| Term                | Definition                                                                                                                                                                                                                                                 | Aliases to avoid                     |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| **Layer**           | One of the GUI's addressable output slots, each backed by its own TouchDesigner process                                                                                                                                                                    | Channel, deck, slot, output          |
| **Loader**          | The TouchDesigner component inside a Layer that swaps the Tox currently playing                                                                                                                                                                            | Player, host, container              |
| **Selected layer**  | The Layer that loading a Scene or Effect and Applying text act on                                                                                                                                                                                          | Active deck, current output          |
| **Z layer**         | One of the six Layers above the eight-deep stack — `Z1`–`Z6`; held, not performed                                                                                                                                                                          | Overlay, aux, extra layer            |
| **Load**            | Telling a Layer's Loader to play a given Tox path                                                                                                                                                                                                          | Play, fire, trigger, cue             |
| **Input project**   | The `.toe` holding the rig's MIDI and audio front end, and its Color schemes                                                                                                                                                                               | MIDI project, controllers            |
| **BPM**             | The tempo the Input project detects, in beats per minute, published read-only to the web                                                                                                                                                                   | Tempo, beat, rate, speed             |
| **Beat period**     | How many beats one cycle of the rig's beat-driven motion lasts — 1, 2 or 4                                                                                                                                                                                 | Division, multiplier, bars           |
| **Status bar**      | The bar along the bottom of the GUI: the links menu, Live mode toggle, camera and full-screen buttons on the left; BPM, Beat period, the audio meter and the clock on the right                                                                            | Footer, toolbar, tempo row           |
| **Camera feed**     | The headerless panel under the Colors panel showing the PTZ camera's live picture (`CameraFeed` in code), with pan and tilt arrows that appear on hover; the Status bar's camera button opens the Camera dialog for its settings                           | Camera preview, preview              |
| **Layer previews**  | The column of one Layer preview per Layer, in two headed sections: the Z layers first, under "Overlays", then the rest top-down in stacking order, under "Layers"                                                                                          | Layer list, monitors                 |
| **Layer preview**   | One Layer's box in the Layer previews: its Preview picture, Preview stats and Level bar, plus the Param column. A Z layer's is one row instead: its Tox name, a health dot per stat and a Clear layer button, with the row itself filling with its `level` | Tile, card, cell                     |
| **Preview picture** | The clickable part of a Layer preview, which selects the Layer: its video, or its Scene's thumbnail when there is no stream, with the Scene name and — on a full one — the Layer number and the Layer's Overrides laid over it                             | Tile, frame                          |
| **Preview stats**   | The FPS, cook time and GPU memory readouts over a Layer preview, each with a health dot                                                                                                                                                                    | Performance readouts, perf overlay   |
| **Param column**    | The layout and color radios and the Clear layer button, beside the Preview picture in a full Layer preview                                                                                                                                                 | Controls, sidebar                    |
| **Level bar**       | The bar beside the Preview picture that fills with the Layer's `level`, a 0–1 readout its Loader publishes                                                                                                                                                 | Meter, VU, volume                    |
| **Clear layer**     | From a Layer preview: loads the Loader's blank Tox, removes the Layer's Overrides, and puts its layout and color back to the first option                                                                                                                  | Reset layer, unload, Clear overrides |

## Color

| Term              | Definition                                                                                                                            | Aliases to avoid                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| **Color scheme**  | One selectable set of colors, a COMP in the Input project's Colors tool; its path is its identity on the wire                         | Palette, swatch, color, gradient    |
| **Color group**   | The COMP a Color scheme is filed under, and one tab in the Colors panel — Colors, Spectrum, Ramp, RampWhite                           | Category, color tag, palette folder |
| **Active scheme** | The Color scheme currently driving the rig, held in the Colors tool's `Activecolorpath`                                               | Current color, selected palette     |
| **Ramp**          | The gradient a Color scheme paints, sampled by TD into stops the web draws as CSS                                                     | Gradient, colormap, LUT             |
| **Colors panel**  | The panel headed "Colors" (`ColorsPanel` in code): a tab per Color group, a swatch per Color scheme, and the Usage sort in its header | Tools, Color picker, palette        |

- A **Color scheme** sits inside exactly one **Color group**; scheme names repeat across groups (`BlueGreen` is in both Colors and Spectrum), so a name alone never identifies one.
- Selecting a **Color scheme** writes its path and nothing else — the **Active scheme** is the only state, and every color TouchDesigner derives hangs off it.
- A **Ramp** belongs to a **Color scheme** and never stands alone; it is what a scheme's swatch draws, and the only reason a scheme is recognisable at a glance.

## Usage

| Term            | Definition                                                                                                                  | Aliases to avoid                   |
| --------------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| **Live mode**   | Whether usage is being tracked. Held in the dev server's memory, so it is off whenever the node process starts              | Recording, tracking mode, armed    |
| **Show**        | One Live mode session. Turning Live mode on within an hour of the last Show ending continues that Show                      | Session, gig, set, night           |
| **Span**        | One stored row: one Tox on one Layer, with one layout and one color, while the Layer is on                                  | Event, sample, segment             |
| **Scheme span** | One stored row: one Color scheme active while at least one Layer is on                                                      | Color span, scheme event           |
| **Play**        | Back-to-back Spans of the same Tox on the same Layer, joined across gaps of up to 10 s. Derived at query time, never stored | Use, run, appearance               |
| **Usage score** | The decayed weight of an entry's Plays. Derived at query time, never stored                                                 | Popularity, play count, rank       |
| **Idle pause**  | Tracking suspended after 5 minutes with no change; resumes on the next change                                               | Timeout, sleep, auto-off           |
| **Usage sort**  | The picker mode that orders entries by Usage score, highest first, leaving unplayed ones in their usual order               | Popular, most played, sort by rank |

- A **Layer** is on at `level >= 2/127`; a **Span** exists only while its **Layer** is on, and a change of **Tox**, layout or color while on ends one **Span** and opens the next.
- A **Span** names its **Scene** or **Effect** by `name`, not by a key into a catalog: `data/usage.db` is its own database, so a **Sync** that prunes an entry leaves its history alone.
- An **Idle pause** closes every **Span** and **Scheme span**; the row that reopens one after it is stored as `resumed`, which is how a **Tox** held through the pause stays one **Play**.
- A **Play** and a **Usage score** are computed from **Spans** on every read. The Play gap, the minimum Play length and the half-life are query-time numbers; changing one rescores everything already recorded.
- A **Usage score** decays by **Shows**, not days — the newest **Show** counts in full, one five **Shows** back counts half. A **Show** that recorded nothing is skipped in that count.
- A **Color scheme** has **Plays** too: its **Scheme spans** join across the same gap, with a longer minimum (10 s) so flipping through schemes credits only the one settled on.
- A **Usage sort** is not a **Rank**: the **Rank** is scanned from `meta.json`, the **Usage score** is earned. In the Scene picker the sort applies within the current **Tag**; in the **Colors panel**, within the open **Color group**.

## Wordbank

| Term            | Definition                                                                                                         | Aliases to avoid                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| **Wordbank**    | The saved collection of Phrase lists plus the Recent list, persisted through `/api/wordbank`                       | Library, phrase library            |
| **Phrase list** | A named, user-ordered collection of Phrases the Wordbank holds                                                     | Tab, phrase tab, "list" on its own |
| **Phrase**      | A single saved line of text a Phrase list holds; a Pick Applies it to the Selected layer's Override in a Text slot | Line, entry, saved text            |
| **Recent**      | The auto-kept list of the most recently Applied text, typed or Picked; store-managed order, not user-arranged      | History, recents                   |

## Text state

| Term                | Definition                                                                                                                                                                                  | Aliases to avoid                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| **Show info**       | The ordered Show rows of the night, shared by every Layer and edited in the Show info dialog                                                                                                | Metadata, event info, comp, preset, layer text defaults |
| **Text state**      | Show info plus every Layer's Overrides — everything that decides a Layer's text; `TextState` in code, persisted through `/api/textstate`                                                    | Show document, show info (that is only the rows)        |
| **Show row**        | One ordered line of Show info — typed text, an optional Alias, and on or off; an artist is a Show row with the `artist` Alias                                                               | Line, item, field                                       |
| **On / off**        | Whether a Show row counts; an off row keeps its text but adds nothing to the Act text list or the Named values                                                                              | Shown, hidden, enabled, active                          |
| **Alias**           | A Show row's label naming the Named value it supplies (`artist`, `event`, `venue`, `city`)                                                                                                  | Variable, token, placeholder, binding                   |
| **Named values**    | For each Alias, the text of the first on, non-blank Show row carrying it; never stored                                                                                                      | Variables, tags, fields                                 |
| **Text slot**       | One position in a text list — Text 1, Text 2, …; the Act text list, a Layer's Overrides and its Layer text list all line up by Text slot; `slot` is zero-based in code, so Text 1 is slot 0 | Slot index, layer text slot                             |
| **Act text list**   | The text of the on, non-blank Show rows in order — what a Layer shows when it has no Override                                                                                               | Default texts, show texts, act texts                    |
| **Layer text list** | A Layer's Overrides alone, up to the last non-blank one, once any of them is non-blank — otherwise the Act text list; what that Layer actually shows                                        | Layer texts, merged texts, captions                     |
| **Override**        | A Layer's own text for one Text slot. A blank one counts as none: a Layer "with no Overrides" is one whose Overrides are all blank, and it shows the Act text list                          | Custom text, manual text, pin                           |
| **Apply**           | Writing text to the Selected layer's Override in a Text slot, and recording it in Recent                                                                                                    | Commit, set, send                                       |

## Text panel

| Term                     | Definition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Aliases to avoid                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **Text panel**           | The panel headed "Text" (`TextPanel` in code, under `src/textpanel/`). Top to bottom: the Show info button (a gear) in its header, which opens the Show info dialog; the Selected layer's Text fields; the All texts toggle and Clear overrides; the Tab strip; and the selected tab's panel, which Search replaces                                                                                                                                                                                                 | Text selector, text editor                                                            |
| **Text field**           | The input for one Text slot in the Text panel (`TextField` in code), with its own Clear text button; it shows and edits the Selected layer's Override for that Text slot                                                                                                                                                                                                                                                                                                                                            | Input, text box, slot field                                                           |
| **Collapsed / expanded** | Whether the Text panel shows only the Text fields for Text 1 and Text 2, or one for every Text slot the Act text list or the Selected layer's Overrides reach — plus one empty Text field for the next Text slot once every Text field above it is filled. The "All texts" / "Fewer texts" toggle switches between them, and is hidden while collapsed with nothing past Text 2 to show. The Tab key in the last Text field showing moves on to the next Text field that expanded would show, expanding to reach it | Pinned (that is the Tab strip's first tabs, and All in the Tag rail), open, show more |
| **Tab strip**            | The Text panel's row of tabs: Recent and the Show tab pinned first, then each Phrase list in user order                                                                                                                                                                                                                                                                                                                                                                                                             | Tab bar, list tabs, phrase lists                                                      |
| **Show tab**             | A pinned tab in the Tab strip offering the Act text list to Apply; not a Phrase list, and nothing in it is stored by the Wordbank                                                                                                                                                                                                                                                                                                                                                                                   | Show list, show phrases                                                               |
| **Search**               | Typing in a Text field: the selected tab's panel is swapped for the matching text from every Phrase list and Recent. Enter, or leaving the Text field, Applies what was typed; Escape, a Pick or Clear overrides drops it instead                                                                                                                                                                                                                                                                                   | Filter, find                                                                          |
| **Pick**                 | In the Text panel, clicking text in a tab or Search, or dropping it on a Text field — the gesture that Applies it; with no Text field focused, a Pick goes to Text 1                                                                                                                                                                                                                                                                                                                                                | Select, choose, send                                                                  |
| **Clear text**           | A Text field's own Clear button: blanks that one Override, and records nothing in Recent                                                                                                                                                                                                                                                                                                                                                                                                                            | Delete text, reset slot                                                               |
| **Clear overrides**      | Removing every Override the Selected layer has, from the Text panel; the Layer keeps its Tox, layout and color                                                                                                                                                                                                                                                                                                                                                                                                      | Clear texts, reset text, Clear layer (that is the Layer preview's)                    |

## Relationships

- A **Scene** and an **Effect** each resolve to exactly one **Tox**; the **Loader** cannot tell them apart.
- A **Layer** plays at most one **Tox** at a time; **Loading** replaces whatever was there.
- A **Z layer** is a **Layer** in every respect the wire can see — same process, same schema, same **Loader**. Only the GUI treats it apart, giving it a one-row **Layer preview** with no picture, no Layer number, no Overrides and no layout or color.
- A **Scene** carries zero or more **Tags** and at most one **Rank**; an **Effect** carries neither. The **Tags** are authored, the **Rank** is scanned.
- A **Sync** reconciles one catalog against one root folder — the **Scene catalog** and the **Effect catalog** never mix.
- **Hidden**, **Favorite** and **Tags** are the catalog state a **Sync** leaves alone: they are authored rather than scanned, and an entry's **Context menu** is what undoes them. They live on the row, so they die with it — a **Scene** deleted from disk does not come back hidden, and does not come back tagged.
- A **Tag** is authored end to end: created from the **Tag rail**, renamed and deleted from its **Context menu**, reordered by dragging it along the rail. A **Scan** never reports one — a Scene's `meta.json` may still list `tags`, but nothing reads it. Deleting a **Tag** keeps every **Scene** that carried it.
- **Filing** a **Scene** under a **Tag** is a drag of its **Scene tile** onto the **Tag rail** — the one authored edit with no **Context menu** entry, because the drag names the destination and a menu would have to list every **Tag**. Unfiling has one: the **Scene**'s menu offers a removal per **Tag** it carries.
- A **Tag**'s place in the **Tag rail** is authored too, which is what separates it from a **Rank**: a **Rank** is scanned from `meta.json` and orders **Scenes**, while the rail's order is dragged by hand and orders **Tags**.
- A **Favorite** is a second listing of an **Effect**, not a move: the same **Effect** stays in the full list too, in name order.
- An **Effect** sits inside exactly one **Group** on disk, and the **Effect catalog** deliberately forgets which.
- A **Page slot** holds a reference, not the **Scene** or **Effect** itself: the same one can sit in any number of **Page slots**, on any number of **Pages**, and a **Page slot** owns no layout, color or text.
- The **Pages** live in `data/pages.db`, apart from both catalogs, so nothing ties a **Page slot** to a catalog row: a **Sync** that prunes a **Scene** leaves its **Page slots** in place as **Missing**, and they resolve again if the **Scene** comes back under the same name. This is the opposite of a **Tag**, which dies with the row.
- The **Page picker** is the one place **Scenes** and **Effects** share a list, and it does so without mixing the catalogs — it reads both and resolves each **Page slot** by kind and name. An **Effect** has no thumbnail, so its **Page slot** draws a large grey E instead.
- A **Page slot** is filled two ways, and either replaces what the slot held. Copy on a **Scene tile**, an **Effect** or another **Page slot** fills the **Picker clipboard**, and Paste on a **Page slot** writes it there. An **Effect** can also be dragged from the Effect picker straight onto a **Page slot** — a **Scene** cannot, since its picker is never on screen beside the **Page picker**. Dragging a **Page slot** moves it; dropped on a filled one, the two trade places. Holding the drag over another **Page** in the rail for one second switches to that **Page**, so the drop can land there.
- **Hidden**, **Tags**, **Rank**, **Favorite** and **Usage sort** mean nothing in the **Page picker**: a **Hidden** **Scene** placed on a **Page** shows and Loads like any other.
- The **Picker clipboard** is not the rig's Layer copy and paste (`copyLayer` / `pasteLayer` from the MIDI buttons), which carries a Layer's Tox, layout, color and Overrides to another Layer.
- A **Wordbank** holds one or more **Phrase lists** plus the **Recent** list; a **Phrase list** holds zero or more **Phrases** in a user-set order.
- A **Color group** is not a **Group** (the Effect folder) and its list is not a **catalog** — it is enumerated live from TouchDesigner, not synced from disk.
- **Applying** text is one path whatever its source — typed into a **Text field**, or a **Pick** from a **Phrase list**, **Recent**, the **Show tab** or **Search**. A **Phrase** is only ever a saved **Wordbank** entry; once applied it is just text in an **Override**.
- **Show info** is shared by every **Layer**; the **Overrides** are per **Layer**; together they are the **Text state**. Every **Show row** holds its own text, **Alias** or not; a b2b set is two `artist` rows switched on. Edits in the **Show info** dialog are a draft: nothing reaches a **Layer**, TouchDesigner or the database until the dialog closes.
- The **Layer text list** is all-or-nothing: one non-blank **Override** and the **Layer** shows its **Overrides** alone, with no **Act text list** showing through any blank **Text slot**; with none, it shows the **Act text list**. A blank **Override** is stored as `''`, never as a placeholder, and editing the **Show rows** never deletes one.
- **A Layer preview shows that Layer's Overrides, never its Layer text list.** This is deliberate: the Act text list is the same on every Layer, so showing it would print identical text over every Layer preview and hide what actually differs. A Layer preview with no Overrides shows no text even though the Layer is showing the **Act text list** — that is correct, not a bug, and must not be "fixed".
- **Clear layer** loads the **Loader**'s blank **Tox** and removes the **Layer**'s **Overrides**, so it shows the **Act text list** again; **Loading** a new **Tox** keeps them. Both put its layout and color back to the first option. **Clear overrides** in the **Text panel** removes the **Overrides** alone, and **Clear text** just one of them.
- Text 1, Text 2, … are **Text slots** a **Layer** can override, not TouchDesigner params: the **Overrides** live in the web's database, and the **Layer text list** is what reaches TouchDesigner.
- "Comp" (a Web-GUI-32280 preset) is not a vj-gui term; do not use it for any of the above.

## Example dialogue

> **Dev:** "The **Effects** are stored two folders deep. Do I keep the first level as a **Tag**?"

> **Domain expert:** "No — that level is just a **Group** I used for filing. Drop it. **Effects** have no **Tags** and no **Rank**; they render as a flat list of names."

> **Dev:** "Then does an **Effect** go in the **Scene catalog** with empty **Tags**?"

> **Domain expert:** "Separate **catalog**, separate database. I never render **Scenes** and **Effects** in one list, so nothing downstream should have to filter them apart."

> **Dev:** "But **Loading** one is the same call?"

> **Domain expert:** "Identical. Both are a **Tox**. The **Loader** takes a path and swaps what the **Layer** is playing — it has no idea whether it's a **Scene** or an **Effect**."

> **Dev:** "And if two **Groups** hold an **Effect** with the same name?"

> **Domain expert:** "That's a filing mistake. Fail the **Sync** and name both folders — silently keeping one would hide the other from me forever."

## Flagged ambiguities

- **"Scene" was overloaded three ways in the code; two remain.** It still means (a) pickable content backed by `meta.json`, and (c) the Loader's calls — `loadScene` on the wire, wrapped by `loadOnLayer`, which loads any Tox including an **Effect**, and `clearScene`, the Loader's half of **Clear layer** (the Overrides and the layout and color are reset from the web). Ambiguity (b) — `SceneId`, `sceneInstances`, `SceneConnections` all naming **Layers** — is now **resolved**: those are `LayerId`, `loaderInstances`, `LayerConnections` (and `LoaderId`, `LoaderCalls`, `LoaderParams`, `LoaderClient`, `LoaderProvider`) throughout `src/`. `src/playback/wire.ts` is now the one file where the legacy `scene*` wire vocabulary is defined — `loadScene`, `clearScene` and the `sceneA`/`sceneB` instance ids are TD's own contract, not this project's to rename. Outside it, only the typed call sites spell the calls: `src/playback/clients.tsx` (`loadScene`) and `src/playback/LayerPreviews.tsx` (`clearScene`). Renaming the TD-side call itself is a breaking change and has not been done.
- **"Overlays" and "Layers" over the Layer previews are labels, not terms.** The two section headings are the only place a **Z layer** is called an overlay, and the only place "Layers" leaves the **Z layers** out. Everywhere else — code, tests, other UI text, this glossary — a **Z layer** is a **Z layer**, it is still a **Layer**, and "overlay" stays an alias to avoid for it and for an **Effect**.
- **"Slot" means three things, so it never stands alone.** A **Text slot** is a position in a text list, a **Page slot** is a position on a **Page**, and plain "slot" is still an alias to avoid for a **Layer**.
- **"Effect" collides with the `3 Effect` group folder.** That folder is one **Group** among several; every folder under the **Effect** root is an **Effect** regardless of which **Group** it sits in.
- **"Library" vs "catalog" — resolved on the GUI side.** What was `library.ts`'s saved text/phrase state is now the **Wordbank** (`domain/wordbank/wordbank.ts`), a name **Catalog** no longer has to share. `sceneLibrary` is still the TouchDesigner-side table this project no longer reads; neither it nor the **Wordbank** is a **catalog** — use **catalog** only for the synced set of **Scenes** or **Effects**.
- **The text wire names are TouchDesigner's, not this glossary's.** `textList` carries the **Layer text list**, and `textVars` — written to the TD table `table_show_info` — carries the **Named values**. They are TD's contract and stay as spelled; don't rename them to match, and don't name anything of this app's after them. Only `src/playback/wire.ts`, `td/scene-config.py` and `src/textstate/TextDelivery.tsx` (which looks the signals up) should spell them.
- **"Show" means two things.** In the **Text state** it is the night's billing — **Show info**, a **Show row**, the **Show tab**. In usage it is one **Live mode** session, the `shows` table. Neither is derived from the other; say **Show info** when the text is meant.
- **"Sync" runs in two directions.** Server-side `syncScenes` / `syncEffects` reconcile a database against disk; client-side `syncCatalog` / `syncEffectCatalog` ask the server to do that and return the result. Same word, opposite ends of the wire — keep the `*Catalog` suffix for the client-side pair.
- **The Status bar's links menu is not a Context menu.** It reuses `createContextMenu`'s popover, but it opens on a left click and holds links, not authored edits — so a **Context menu** still means only the right-click one.
