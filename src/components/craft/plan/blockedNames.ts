import type { DocItem, DocMod, PlanDocument } from "../../../core/craft/engine/planDocument";

/**
 * The engine names a blocked mod by one tier of it, but the blocker keeps out every tier of that mod.
 * Read as "170-179%", a player would keep an item that cannot take the 110% his plan accepts, so the
 * blocked mod is named by the least the plan takes of it.
 */

const shape = (text: string): string => text.replace(/\(\d+-\d+\)|\d+/g, "#");

/** Only a name with a number or a tier in it can be narrower than what is blocked. */
const NAMES_A_TIER = /\d|\btier\b/;
const PERCENT = /^\((\d+)-\d+\)% increased ([^\n]+)$/;

export function blockedName(doc: PlanDocument, label: string): string {
  const own = doc.goal.wanted.find((w) => w.label === label);
  if (!own || !NAMES_A_TIER.test(label)) return label;
  const shapes = new Set(own.options.map((o) => shape(o.text)));
  const kin = doc.goal.wanted.filter((w) => w.side === own.side && w.options.some((o) => shapes.has(shape(o.text)))).flatMap((w) => w.options);
  if (kin.length === own.options.length) return label;
  const percents = kin.map((o) => PERCENT.exec(o.text));
  if (percents.every((m) => m !== null)) return `${Math.min(...percents.map((m) => Number(m![1])))}%+ ${percents[0]![2]}`;
  const mod = label.replace(/, [^,]*\btiers?\b.*$/, "");
  const tiers = kin.flatMap((o) => (o.tier === null ? [] : [o.tier]));
  return tiers.length === kin.length ? `${mod}, tier ${Math.max(...tiers)} or better` : mod;
}

/** The document with every blocked mod, in items and in the engine's sentences, under that name. */
export function withBlockedNames(doc: PlanDocument): PlanDocument {
  const mod = (m: DocMod): DocMod => (m.kind === "mod" && m.blocks ? { ...m, blocks: blockedName(doc, m.blocks) } : m);
  // "a prefix that blocks "170-179% Physical Damage"" quotes the label itself
  const words = (text: string): string => text.replace(/blocks "([^"]+)"/g, (_, label: string) => `blocks "${blockedName(doc, label)}"`);
  const item = (i: DocItem): DocItem => ({ ...i, label: words(i.label), mods: i.mods.map(mod) });
  const next = <T extends { label: string }>(n: T): T => ({ ...n, label: words(n.label) });
  const { plan } = doc;
  return {
    ...doc,
    starts: doc.starts.map((s) => ({ ...s, item: item(s.item) })),
    plan: plan && {
      ...plan,
      ends: plan.ends.map((e) => ({ ...e, item: item(e.item) })),
      typicalMiss: plan.typicalMiss && { ...plan.typicalMiss, item: item(plan.typicalMiss.item) },
      steps: plan.steps.map((step) => ({
        ...step,
        item: item(step.item),
        ...(step.group ? { group: { ...step.group, rule: words(step.group.rule) } } : {}),
        ...(step.leads ? { leads: step.leads.map((l) => ({ ...l, when: words(l.when), next: next(l.next) })) } : {}),
        outcomes: step.outcomes.map((o) => ({ ...o, item: item(o.item), next: next(o.next) })),
        choose: step.choose && step.choose.map((c) => ({ ...c, mod: mod(c.mod), ...(c.item ? { item: item(c.item) } : {}), ...(c.name ? { name: words(c.name) } : {}) })),
      })),
    },
  };
}
