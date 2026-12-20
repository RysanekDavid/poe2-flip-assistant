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
