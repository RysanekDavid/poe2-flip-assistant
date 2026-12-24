import { sameItem } from "../ui/item/itemDiff";
import { ItemWindow } from "../ui/item/ItemWindow";
import type { StepItems } from "./recipeStates";

/** "Your item now" beside "after this step" — the window a player checks the game against. */

export function LabelledItem({ label, tone = "text-neutral-400", children }: { label: string; tone?: string; children: React.ReactNode }) {
  return (
    <figure aria-label={label} className="min-w-0 grow basis-[15rem]">
      <figcaption className={`mb-1 text-center text-xs font-semibold uppercase tracking-wide ${tone}`}>{label}</figcaption>
      {children}
    </figure>
  );
}

export function StepItemsPanel({ items, failed, liveIcon }: { items: StepItems; failed: boolean; liveIcon: string | null }) {
  const missed = failed ? items.miss : null;
  const next = missed ?? items.after;
  if (items.now && sameItem(items.now, next)) {
    return (
      <div className="mx-auto flex max-w-sm">
        <LabelledItem label={failed ? "your item now" : "your item — this step doesn't change it"}>
          <ItemWindow item={next} liveIcon={liveIcon} />
        </LabelledItem>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-start justify-center gap-3">
      {items.now && (
        <LabelledItem label="your item now">
          <ItemWindow item={items.now} liveIcon={liveIcon} />
        </LabelledItem>
      )}
      <LabelledItem label={missed ? "if it missed" : items.afterLabel} tone={missed ? "text-amber-300" : "text-emerald-300"}>
        <ItemWindow item={next} previous={items.now} liveIcon={liveIcon} />
      </LabelledItem>
    </div>
  );
}
