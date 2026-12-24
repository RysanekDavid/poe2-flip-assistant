"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { assertOk, describeError } from "../../lib/clientWarn";
import { patchDetailSchema, type PatchDetail } from "../../lib/patchesContract";
import { sectionsOf, type NoteSection } from "../../lib/patchVersions";

type DetailState = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; detail: PatchDetail };

/** The stored text, fetched only once it is shown — a league launch runs to thousands of lines. */
function useDetail(threadId: number, wanted: boolean): DetailState {
  const [state, setState] = useState<DetailState>({ kind: "loading" });
  useEffect(() => {
    if (!wanted) return;
    let alive = true;
    const url = `/api/patches/${threadId}`;
    fetch(url, { cache: "no-store" })
      .then(async (r) => {
        const detail = patchDetailSchema.parse(await assertOk(r, url).json());
        if (alive) setState({ kind: "ready", detail });
      })
      .catch((e: unknown) => {
        console.error("[patches] detail failed", e);
        if (alive) setState({ kind: "error", message: describeError(e) });
      });
    return () => {
      alive = false;
    };
  }, [threadId, wanted]);
  return state;
}

/** Plain React text only: the notes are untrusted input, never HTML and never links. */
function Sections({ sections }: { sections: NoteSection[] }) {
  return (
    <div className="space-y-3">
      {sections.map((section, index) => (
        <section key={index}>
          {section.heading && <h4 className="text-sm font-semibold text-neutral-100">{section.heading}</h4>}
          <ul className="mt-1 space-y-0.5 text-sm text-neutral-300">
            {section.lines.map((line, at) =>
              line.depth === null ? (
                <li key={at}>{line.text}</li>
              ) : (
                <li key={at} className="list-item list-inside list-disc" style={{ paddingLeft: `${line.depth}rem` }}>
                  {line.text}
                </li>
              ),
            )}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Forum text is stored as flat headings and change lines; other sources keep their sections. */
function DetailView({ detail }: { detail: PatchDetail }) {
  if (detail.textSource !== "forum" && detail.bodyText !== null) return <Sections sections={sectionsOf(detail.bodyText)} />;
  return (
    <div className="space-y-2">
      {detail.headings.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {detail.headings.map((heading, index) => (
            <span key={index} className="rounded border border-line px-1.5 py-0.5 text-xs text-neutral-300">
              {heading}
            </span>
          ))}
        </div>
      )}
      {detail.listItems.length > 0 ? (
        <ul className="list-disc space-y-0.5 pl-5 text-sm text-neutral-300">
          {detail.listItems.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="whitespace-pre-line text-sm text-neutral-300">{detail.bodyText ?? "No stored text."}</p>
      )}
    </div>
  );
}

/** Open from the start while there is no summary: the card then shows the notes themselves. */
export function PatchBody({ threadId, initiallyOpen }: { threadId: number; initiallyOpen: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const [wanted, setWanted] = useState(initiallyOpen);
  const state = useDetail(threadId, wanted);
  const toggle = (): void => {
    setWanted(true);
    setOpen((o) => !o);
  };
  return (
    <div className="border-t border-line pt-2">
      <button type="button" onClick={toggle} aria-expanded={open} className="flex items-center gap-1 text-xs text-neutral-400 hover:text-neutral-200">
        <ChevronDown aria-hidden className={`h-3.5 w-3.5 transition-transform ${open ? "" : "-rotate-90"}`} />
        Full patch notes
      </button>
      {open && (
        <div className="mt-2 max-h-96 overflow-y-auto pr-2">
          {state.kind === "loading" && <p className="text-xs text-neutral-400">Loading…</p>}
          {state.kind === "error" && <p className="text-xs text-amber-300">Could not load the notes: {state.message}</p>}
          {state.kind === "ready" && <DetailView detail={state.detail} />}
        </div>
      )}
    </div>
  );
}
