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

function Note({ text }: { text: string | null }) {
  return text ? <p className="w-full text-center text-sm text-neutral-400">{text}</p> : null;
}

export function StepItemsPanel({ items, liveIcon }: { items: StepItems; liveIcon: string | null }) {
  const { now, next } = items;
  const unchanged = now !== null && next !== null && sameItem(now, next);
  // one window when there is only one thing to say: nothing changes, or the outcome is unknown
  if (unchanged || (now && !next)) {
    return (
      <div className="mx-auto flex max-w-sm flex-wrap justify-center gap-2">
        <LabelledItem label={unchanged && !items.missed ? "your item — this step doesn't change it" : items.nowLabel}>
          <ItemWindow item={now} liveIcon={liveIcon} />
        </LabelledItem>
        <Note text={items.note} />
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-start justify-center gap-3">
      {now && (
        <LabelledItem label={items.nowLabel}>
          <ItemWindow item={now} liveIcon={liveIcon} />
        </LabelledItem>
      )}
      {next && (
        <LabelledItem label={items.nextLabel} tone={items.missed ? "text-amber-300" : "text-emerald-300"}>
          <ItemWindow item={next} previous={now} liveIcon={liveIcon} />
        </LabelledItem>
      )}
      <Note text={items.note} />
    </div>
  );
}
