# Craft rework: item window, per-try economics, budget pick

Owner-approved 2026-12-19. Covers every craft recipe (42 at approval: 13 weapon, 12 armour,
12 jewellery, 5 jewel; 39 craft-to-sell + 3 craft-to-use). M1b removed 7 that 1.0.0 broke:
35 remain.

## Target

- Each recipe shows an in-game style item window (base and finished preview, with a stepper).
- Per-try economics, and a budget-based "what should I craft".
- Items look BY DESIGN everywhere they are shown. No recipe ships without a preview.

## Milestones (one PR each; M1 is two PRs)

| # | Scope |
|---|---|
| M1a | Pricing fix: the scanner says why it is not pricing (no cookie, 403, disabled, stopped); materials priced without a scan. |
| M1b | Game data 1.0.0: re-sync artifacts, fix or remove recipes that no longer work, `patchVerified` only for re-checked ones. |
| M2 | Shared `ItemWindow` (`src/components/ui/item/`), curated `CraftRecipe.preview` with craft-catalog modIds, zod-checked, test-enforced, independent fact-check digest. |
| M3 | Per-try economics, with a manual base / sale price fallback. |
| M4 | Budget ranking: show P(at least one hit) and price confidence, not pure EV. |
| M5 | Remove the old recipe layout. |

## M2 notes

Built: the shared window, a preview for all 35 recipes, the Base/Finished view with a stepper, the
session's "your item now / after this step", and the same window in the planner. Mods come from the
craft catalog by modId; base properties, drop levels and rune effects come from `preview-data.json`
(built from RePoE, no hand-typed item text).

Preview step rules (`testCraftPreview.ts`, `testCraftItemStates.ts`):

- A step that spends materials shows the change or says why not (`unchanged`). A step with `onFail`
  draws the `miss` or says why not (`noMiss`).
- `afterMiss` marks a step taken only when the step before missed; `optional` marks a gamble. Neither
  is part of the finished item.
- A session never draws a success after "it failed". A state nobody drew is said, not guessed.

The previews and recipe texts were fact-checked on 2026-12-24 and the corrections applied. One claim
was not adopted then and is corrected now (2026-12-25): Astrid's Creativity IS Socket-bound (the
game's keyword and poe2db win over the item description's "can be replaced"; knowledge base §7).
`boots_es_ms_spirit_fracture` puts one Perfect Iron Rune in the second socket either way.

Open:

- Base art: no self-hosted icon for the 15 weapon and armour bases. `npm run sync:base-art` with
  `DATA_SOURCE_CONTACT` fetches them; until then the window shows the comparable's icon or a class
  glyph.
- `helmet_tiara_es`: the finished preview holds five mods, step 6's check says six (the second
  prefix or suffix from the Augmentation now only exists on the miss path).
- Some later steps still carry the remedy of an earlier miss as their own `miss`
  (`armour_putrefaction` 4, both `boots_putrefaction` 5, `quiver_putrefaction` 3,
  `ring_breach_mana_stacker` 4 and 6, `bow_abrasion` 3, `bow_seeking` 3, `boots_evasion` 5).
