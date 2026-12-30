import type { CompiledTarget } from "../../core/craft/engine/compile";
import type { DocStep, PlanDocument } from "../../core/craft/engine/planDocument";
import type { Decision, ItemView, PlanView } from "../../core/craft/engine/simulator/run";
import { slotInfo } from "../../core/craft/engine/state";
import { RARELY } from "../../core/craft/engine/effort";
import { pct } from "../../core/craft/engine/report";
import { simulateWeapon, type WeaponSimulation } from "./simulateWeapon";
import { heldItem, isAbout, nameOf, type HeldItem } from "./stepText";

/**
 * A player with nothing but a plan document: reads which step his item is at, does what it says, takes
 * the first offered option of its list, and looks for the result among the lines the step leads to. The
 * solved plan only takes over where the document has nothing to say, and to check him.
 */

export interface PlayerTally {
  /** Sales or finished items played for. */
  items: number;
  /** Those on the way to which an item without a step came up. */
  strayed: number;
  /** Results found among all steps, because the step before did not list them. */
  unlisted: number;
  /** Items the text put in a step that does something else than the plan does with them, or in more than one. */
  misread: number;
  /** Results per step and how many of them had no step. */
  uses: Map<string, { all: number; noStep: number }>;
  /** What was missing or misread, for whoever looks into it. */
  examples: string[];
}

const FILL = /^socket\.before/;
const MAX_EXAMPLES = 20;

interface Told {
  text: string;
  step: DocStep | null;
  stop: DocStep["stop"];
}

export class DocumentPlayer implements PlanView {
  readonly tally: PlayerTally = { items: 0, strayed: 0, unlisted: 0, misread: 0, uses: new Map(), examples: [] };
  private readonly steps: ReadonlyMap<string, DocStep>;
  private readonly all: readonly Told[];
  /** Null before a base is begun. */
  private at: DocStep | null = null;
  /** The item before the last use: where nothing changed, the step is done again. */
  private held = "";
  private lost = false;
  private strayed = false;

  /** `again`: a base dropped for nothing is followed by the next, so the item is still to come. */
  constructor(private readonly doc: PlanDocument, private readonly target: CompiledTarget, private readonly plan: PlanView, private readonly again: boolean) {
    const { steps } = doc.plan!;
    this.steps = new Map(steps.map((s) => [s.id, s]));
    this.all = steps.map((step) => ({ text: step.group?.rule ?? step.item.label, step, stop: step.stop }));
  }

  decide(view: ItemView): Decision {
    const planned = this.plan.decide(view);
    if (!this.lost) this.at = this.at ? this.find(this.at, view) : this.steps.get(this.doc.plan!.steps[0]!.id)!;
    const does = this.at ? this.doing(this.at) : planned;
    if (this.at && !sameMove(does, planned)) {
      this.tally.misread++;
      this.note(`${this.at.id} says ${JSON.stringify(does)}, the plan ${JSON.stringify(planned)}: ${heldItem(this.target, view).line}`);
    }
    // the check goes on with the plan's move: what a misread item turns into is not the document's odds
    if (planned.act == null) this.end(planned.exit);
    return planned;
  }

  chooseReveal(view: ItemView, options: readonly ItemView[], canReroll: boolean): number | null {
    const choose = this.at?.choose;
    if (!choose) return this.plan.chooseReveal(view, options, canReroll);
    const places = options.map((o) => {
      const name = this.added(view, o);
      const place = choose.findIndex((c) => c.name === name);
      if (place < 0) throw new Error(`document player: ${this.at!.id} doesn't say what to do with "${name}"`);
      return place;
    });
    const first = Math.min(...places);
    return canReroll && !choose[first]!.keep ? null : places.indexOf(first);
  }

  /** The step for what this one led to: among its own lines first, then among all steps. */
  private find(from: DocStep, view: ItemView): DocStep | null {
    const item = heldItem(this.target, view);
    const same = item.line === this.held;
    this.held = item.line;
    const use = this.tally.uses.get(from.id) ?? { all: 0, noStep: 0 };
    this.tally.uses.set(from.id, use);
    use.all++;
    if (same) return from;
    const lines = (from.leads ?? []).map((l): Told => ({ text: l.when, step: l.next.stepId == null ? null : this.steps.get(l.next.stepId)!, stop: l.next.stop }));
    const line = this.theOne(lines, item);
    if (line?.step) return line.step;
    const step = line ? null : this.theOne(this.all, item)?.step;
    if (step) {
      this.tally.unlisted++;
      return step;
    }
    this.lost = true;
    // a line can say what to do with an item that has no step of its own
    if (line?.stop) return null;
    use.noStep++;
    this.strayed = true;
    this.note(`no step after ${from.id}: ${item.line}`);
    return null;
  }

  /** The text that is true of the item. Two of them would leave it to the player where to look. */
  private theOne(list: readonly Told[], item: HeldItem): Told | null {
    const mine = list.filter((x) => isAbout(x.text, item));
    if (new Set(mine.map((x) => x.text)).size > 1) {
      this.tally.misread++;
      this.note(`more than one text for ${item.line}: ${mine.map((x) => x.text).join(" | ")}`);
    }
    return mine[0] ?? null;
  }

  private doing(step: DocStep): Decision {
    const last = step.action && FILL.test(step.action.id) ? this.steps.get(step.leads![0]!.next.stepId!)! : step;
    if (last.action) return { act: last.action.id };
    const exit = { sell: "sell", drop: "stop", use: "use", "new-base": "new-base", "buy-finished": "buy" } as const;
    return { act: null, exit: exit[last.stop!] };
  }

  private added(before: ItemView, after: ItemView): string {
    const left = [...before.prefix, ...before.suffix];
    const token = [...after.prefix, ...after.suffix].find((x) => {
      const at = left.indexOf(x);
      if (at >= 0) left.splice(at, 1);
      return at < 0;
    });
    const i = token == null ? null : slotInfo(token);
    if (i?.kind !== "mod") throw new Error("document player: a reveal that adds nothing");
    return nameOf(this.target, this.target.classes.get(i.classId)!);
  }

  private end(exit: Extract<Decision, { act: null }>["exit"]): void {
    this.at = null;
    this.held = "";
    this.lost = false;
    if (exit === "new-base" || (exit === "stop" && this.again)) return;
    this.tally.items++;
    if (this.strayed) this.tally.strayed++;
    this.strayed = false;
  }

  private note(text: string): void {
    if (this.tally.examples.length < MAX_EXAMPLES) this.tally.examples.push(text);
  }
}

/** One weapon plan played by such a player, on real items. */
export function playDocument(doc: PlanDocument, sim: WeaponSimulation): PlayerTally {
  let player: DocumentPlayer | null = null;
  const { route } = sim;
  simulateWeapon({ ...sim, follow: (plan) => (player = new DocumentPlayer(doc, route.world.ctx.target, plan, (route.earnings?.sold ?? 0) > RARELY)) });
  return player!.tally;
}

export function playedText({ plan, mode }: PlanDocument, t: PlayerTally): string {
  const share = t.strayed / t.items;
  const each = mode === "sell" ? "sale" : "finished item";
  return [
    `Followed by its text alone, ${t.items.toLocaleString("en-US")} ${each}s: an item without a step on ${pct(share)} +- ${pct(Math.sqrt((share * (1 - share)) / t.items))} of them, ${pct(plan!.strayPerItem ?? 0)} stated; a step the one before did not list ${(t.unlisted / t.items).toFixed(3)} times per ${each}, ${plan!.unlistedPerItem} stated; ${t.misread} items misread`,
    ...t.examples.map((x) => `  ${x}`),
  ].join("\n");
}

const sameMove = (a: Decision, b: Decision): boolean => (a.act == null ? b.act == null && a.exit === b.exit : a.act === b.act);
