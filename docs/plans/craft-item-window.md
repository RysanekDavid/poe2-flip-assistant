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
craft catalog by modId; base properties, rune mods and iron-rune effects come from
`preview-data.json`. Hand-typed item text is only in `src/core/craftPreview/handText.ts` (Kolr's
Hunt, Katla's Gloom, Astrid's Creativity, Farrul's rune, "a resistance rune of your choice").

Open:

- Base art: no self-hosted icon for the 15 weapon and armour bases. `npm run sync:base-art` with
  `DATA_SOURCE_CONTACT` fetches them; until then the window shows the comparable's icon or a class
  glyph.
- The independent fact-check of the previews has not been run.

Recipe text that does not hold up against the catalog or itself (the preview does not paper over
them; the recipes were not edited):

| Recipe | Finding |
|---|---|
| `quarterstaff_desecrate_crit`, `wand_alloy_crystallisation` | The base leg buys a rare weapon; step 1 uses a Greater Essence, which needs a Magic item. |
| `wand_alloy_crystallisation` | The base may already hold a crit mod, which step 1's crit essence cannot add again. Step 6 says to use a "real bench craft"; needs checking that PoE2 has one. |
| `bow_amanamu` | The base is "Magic/rare"; step 1's essence needs a Magic item. |
| `shield_armour_fracture` | Step 7 annuls down to the single fractured mod, then uses Chaos Orbs, with nothing left for Chaos to remove. |
| `amulet_giga_spirit` | Step 4 says "more desecration"; no earlier step desecrates. |
| `amulet_desecrated_beginner` | No Well of Souls reveal step after desecrating. |
| `amulet_plus4_breach_quality` | "The compilation uses two" Collarbones; an item holds one desecrated mod. |
| `boots_es_ms_spirit_fracture` | Astrid's Creativity plus two Perfect Iron Runes needs three sockets on boots. |
| `gloves_projectile_plus2` | Step 5 uses Essence of Hysteria with no Crystallisation omen, so it can remove a wanted mod. |
| `boots_putrefaction`, `boots_putrefaction_ev` | Materials charge two Artificer's Orbs ("both sockets") on boots. The gloves recipe's note says gloves cap at one; whether boots take two is unverified. |
| `amulet_fracture_plus3`, `helmet_tiara_es` | A step uses a catalyst or infuser that the step's materials do not list. |

