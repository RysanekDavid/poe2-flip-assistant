"use client";

import Image from "next/image";
import { ChevronDown, ExternalLink } from "lucide-react";
import iconCoach from "../../assets/Coach.png";
import type { CoachSource } from "../../lib/coachContract";
import { CoachMarkdown } from "./CoachMarkdown";
import type { CoachMessage as Message } from "./useCoachSession";

const SOURCE_LABELS = {
  market: "Market DB",
  live: "Live",
  knowledge: "Knowledge",
  web: "Web",
  game_data: "Game data",
} as const satisfies Record<CoachSource["type"], string>;

const TOOL_LABELS: Record<string, string> = {
  analyze_market_history: "Market history",
  fetch_live_prices: "Current prices",
  get_top_flips: "Exchange edges",
  get_snipe_report: "Snipe scan",
  get_farm_advice: "Farm advisor",
  get_craft_margins: "Craft data", // removed tool; older chats still name it
  retrieve_knowledge: "Knowledge base",
  search_recent_poe2: "Recent web",
  inspect_poe2_item: "Item inspection",
  lookup_poe2_game_data: "Game data lookup",
  lookup_entity: "Item lookup",
  find_strategies: "Strategies",
};

const PROCESSOR_LABELS: Record<string, string> = {
  deterministic_item_inspection: "Deterministic item inspection",
};

export function CoachMessage({ message }: { message: Message }) {
  if (message.role === "assistant") return <AssistantMessage message={message} />;
  return <UserMessage message={message} />;
}

function AssistantMessage({ message }: { message: Message }) {
  return (
    <article data-coach-message-id={message.id} className="mx-auto flex w-full max-w-5xl items-start gap-3">
      <div className="mt-6 grid h-9 w-9 shrink-0 place-items-center rounded-full border border-amber-500/25 bg-neutral-900 shadow-[0_0_20px_rgba(245,158,11,0.08)]">
        <Image src={iconCoach} alt="" className="h-7 w-7 object-contain" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex items-baseline gap-2 px-1">
          <span className="text-sm font-semibold tracking-wide text-amber-100">Coach</span>
          <span className="text-xs uppercase tracking-[0.14em] text-neutral-500">evidence-linked answer</span>
        </div>
        <div className="overflow-hidden rounded-xl rounded-tl-sm border border-neutral-800 bg-gradient-to-br from-neutral-900/95 to-neutral-950/95 px-5 py-4 shadow-lg shadow-black/10">
          <CoachMarkdown content={message.content} sources={message.sources} entities={message.entities}
            unlinked={message.unlinkedMentions}
          />
          <Evidence
            processors={message.processorsUsed}
            tools={message.toolsUsed}
            sources={message.sources}
          />
        </div>
      </div>
    </article>
  );
}

function UserMessage({ message }: { message: Message }) {
  return (
    <article data-coach-message-id={message.id} className="mx-auto flex w-full max-w-5xl items-start justify-end gap-3">
      <div className="max-w-3xl min-w-0">
        <div className="mb-1.5 px-1 text-right text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500">You</div>
        <div className="rounded-xl rounded-tr-sm border border-amber-500/20 bg-amber-950/20 px-4 py-3">
          <CoachMarkdown content={message.content} sources={[]} />
        </div>
      </div>
      <div className="mt-6 grid h-9 w-9 shrink-0 place-items-center rounded-full border border-neutral-700 bg-neutral-900 text-xs font-bold tracking-wider text-neutral-400">
        TY
      </div>
    </article>
  );
}

function Evidence({ processors, tools, sources }: {
  processors: string[];
  tools: string[];
  sources: CoachSource[];
}) {
  return (
    // Collapsed by default: inline citations already link each claim to its source, and an open
    // panel under every answer doubled the reading length of a conversation.
    <details className="group mt-5 border-t border-dashed border-neutral-800 pt-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500 hover:text-neutral-300">
        <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
        Evidence
        <span className="font-normal normal-case tracking-normal text-neutral-500">
          {sources.length} sources · {tools.length} tools · {processors.length} processors
        </span>
      </summary>
      <div className="mt-3 space-y-3">
        {tools.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {tools.map((tool) => (
              <span key={tool} className="rounded-full border border-neutral-700 bg-neutral-950/70 px-2.5 py-1 text-xs text-neutral-400">
                {TOOL_LABELS[tool] ?? tool}
              </span>
            ))}
          </div>
        )}
        {processors.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {processors.map((processor) => (
              <span key={processor} className="rounded-full border border-sky-900/60 bg-sky-950/20 px-2.5 py-1 text-xs text-sky-300">
                {PROCESSOR_LABELS[processor] ?? processor}
              </span>
            ))}
          </div>
        )}
        {sources.length > 0 && <SourceList sources={sources} />}
        {tools.length === 0 && processors.length === 0 && sources.length === 0 && (
          <p className="text-xs text-amber-400">No external tools or sources were used for this response.</p>
        )}
      </div>
    </details>
  );
}

function SourceList({ sources }: { sources: CoachSource[] }) {
  return (
    <ol className="grid gap-2 sm:grid-cols-2">
      {sources.map((source, index) => (
        <li
          key={source.id}
          id={`coach-source-${source.id}`}
          className="flex min-w-0 items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-950/55 px-2.5 py-2 target:border-amber-500/50"
        >
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-amber-500/30 text-xs font-semibold text-amber-300">
            {index + 1}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs uppercase tracking-wider text-neutral-500">{SOURCE_LABELS[source.type]}</div>
            <div className="truncate text-xs text-neutral-300" title={source.title}>{source.title}</div>
          </div>
          {source.url && (
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer"
              title="Open source"
              className="shrink-0 rounded p-1 text-neutral-500 hover:bg-neutral-800 hover:text-amber-300"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </li>
      ))}
    </ol>
  );
}
