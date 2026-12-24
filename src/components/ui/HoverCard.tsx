"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

const CARD_WIDTH = 320;
const GAP = 6;
const EDGE = 8;
// Long enough to cross the gap from trigger to card without the card closing under the pointer.
const CLOSE_DELAY_MS = 150;

type Refs = { trigger: RefObject<HTMLButtonElement | null>; card: RefObject<HTMLDivElement | null> };

interface Position {
  top: number;
  left: number;
  above: boolean;
}

const inViewport = (r: DOMRect): boolean =>
  r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < document.documentElement.clientWidth;

/** Below the trigger when it fits, else above; always inside the viewport horizontally. */
function placeCard(trigger: DOMRect, cardHeight: number, cardWidth: number): Position {
  const below = trigger.bottom + GAP;
  const above = window.innerHeight - below < cardHeight + EDGE && trigger.top - GAP - cardHeight > EDGE;
  // clientWidth excludes the page scrollbar; innerWidth would tuck the card under it.
  const viewport = document.documentElement.clientWidth;
  const left = Math.min(Math.max(EDGE, trigger.left), viewport - cardWidth - EDGE);
  // a card too tall for either side is pulled up so all of it stays reachable
  const top = above ? trigger.top - GAP - cardHeight : Math.max(EDGE, Math.min(below, window.innerHeight - cardHeight - EDGE));
  return { top, left: Math.max(EDGE, left), above };
}

function usePlacement(open: boolean, refs: Refs, width: number, close: (restore: boolean) => void) {
  const [position, setPosition] = useState<Position | null>(null);
  const place = useCallback(() => {
    const trigger = refs.trigger.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    // the card is clamped into the viewport, so it must not outlive a trigger that scrolled away
    if (!inViewport(rect)) {
      // hand focus back without scrolling the page to it again
      if (refs.card.current?.contains(document.activeElement)) trigger.focus({ preventScroll: true });
      close(false);
      return;
    }
    setPosition(placeCard(rect, refs.card.current?.offsetHeight ?? 0, width));
  }, [refs, width, close]);
  useLayoutEffect(() => {
    if (!open) return;
    place();
    // A second pass once the card has measured its own height.
    const frame = requestAnimationFrame(place);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, place]);
  return position;
}


/** Close; `restore` hands focus back to the trigger (Escape, Tab out of the card, re-activation). */
function useCloser(refs: Refs, cancelClose: () => void, setHovered: (v: boolean) => void, setPinned: (v: boolean) => void) {
  return useCallback(
    (restore: boolean) => {
      cancelClose();
      setHovered(false);
      setPinned(false);
      if (restore) refs.trigger.current?.focus();
    },
    [refs, cancelClose, setHovered, setPinned],
  );
}

/** Outside pointer closes quietly; Escape closes and restores focus if it was on the trigger or in the card. */
function useDismiss(open: boolean, refs: Refs, close: (restore: boolean) => void) {
  useEffect(() => {
    if (!open) return;
    const inside = (node: Node | null): boolean =>
      !!node && Boolean(refs.trigger.current?.contains(node) || refs.card.current?.contains(node));
    const onPointer = (event: PointerEvent) => {
      if (!inside(event.target as Node)) close(false);
    };
    // Capture phase + preventDefault: an open card takes this Escape, so a Drawer around it stays open.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      close(inside(document.activeElement));
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, refs, close]);
}

/**
 * Hover opens with a short close grace. Click/tap pins it (touch has no hover) and a second
 * activation closes it. Keyboard activation also moves focus into the card so its link is
 * reachable with Tab.
 */
function useHoverCardState(refs: Refs) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [focusCard, setFocusCard] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelClose = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const close = useCloser(refs, cancelClose, setHovered, setPinned);
  const open = hovered || pinned;
  useDismiss(open, refs, close);
  useEffect(() => cancelClose, [cancelClose]);
  useEffect(() => {
    if (!focusCard || !open) return;
    refs.card.current?.focus();
    setFocusCard(false);
  }, [focusCard, open, refs]);
  return {
    open,
    close,
    enter: () => {
      cancelClose();
      setHovered(true);
    },
    leave: () => {
      cancelClose();
      timer.current = setTimeout(() => setHovered(false), CLOSE_DELAY_MS);
    },
    // detail 0 = activated by Enter/Space, not a pointer.
    activate: (keyboard: boolean) => {
      if (pinned) return close(keyboard);
      setPinned(true);
      if (keyboard) setFocusCard(true);
    },
  };
}

/** Tab from the card's last stop, or Shift+Tab from its first, returns to the trigger and closes. */
function trapExit(event: ReactKeyboardEvent<HTMLDivElement>, close: (restore: boolean) => void): void {
  if (event.key !== "Tab") return;
  const card = event.currentTarget;
  const stops = [...card.querySelectorAll<HTMLElement>("a[href], button, [tabindex='0']")];
  const last = stops.at(-1);
  const leavingForward = !event.shiftKey && (document.activeElement === last || stops.length === 0);
  const leavingBack = event.shiftKey && (document.activeElement === card || document.activeElement === stops[0]);
  if (leavingForward || leavingBack) {
    event.preventDefault();
    close(true);
  }
}

/** Keyboard focus opens the card; a click, or the window coming back to the front, does not. */
function useOpenOnFocus(enabled: boolean, cardRef: RefObject<HTMLElement | null>, state: { enter: () => void; leave: () => void }) {
  // the trigger stays the active element while the window is away, and is focused again on return
  const awayWithFocus = useRef(false);
  // focus returning from the card (Escape) must not reopen it
  const fromCard = (related: EventTarget | null): boolean => related instanceof Node && Boolean(cardRef.current?.contains(related));
  if (!enabled) return { onFocus: undefined, onBlur: undefined };
  return {
    onFocus: (event: FocusEvent<HTMLButtonElement>) => {
      const returning = awayWithFocus.current;
      awayWithFocus.current = false;
      if (!returning && !fromCard(event.relatedTarget) && event.target.matches(":focus-visible")) state.enter();
    },
    onBlur: (event: FocusEvent<HTMLButtonElement>) => {
      awayWithFocus.current = document.activeElement === event.currentTarget;
      if (!fromCard(event.relatedTarget)) state.leave();
    },
  };
}

interface HoverCardProps {
  /** Inline trigger content; it is rendered inside a <button>, so keep it phrasing content. */
  trigger: ReactNode;
  triggerClassName: string;
  /** Card body; put `id={titleId}` on the element that names the card (aria-labelledby). */
  children: (titleId: string) => ReactNode;
  width?: number;
  /** The body draws its own frame (an item window): no card padding or border. */
  bare?: boolean;
  /** Also open while the trigger holds focus, for a preview that has nothing to click. */
  openOnFocus?: boolean;
}

const CARD_FRAME = "rounded-lg border border-line bg-neutral-900 p-3";

/**
 * An interactive popover card for inline triggers. Unlike Tooltip it may hold links, and it is
 * portalled with fixed positioning so a scroll or `overflow-hidden` ancestor (chat bubbles) never
 * clips it.
 */
export function HoverCard({ trigger, triggerClassName, children, width = CARD_WIDTH, bare = false, openOnFocus = false }: HoverCardProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const refs = useMemo<Refs>(() => ({ trigger: triggerRef, card: cardRef }), []);
  const state = useHoverCardState(refs);
  // the viewport can be narrower than the card (a phone)
  const fitted = typeof document === "undefined" ? width : Math.min(width, document.documentElement.clientWidth - 2 * EDGE);
  const position = usePlacement(state.open, refs, fitted, state.close);
  const focus = useOpenOnFocus(openOnFocus, cardRef, state);
  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={state.open}
        aria-haspopup="dialog"
        aria-controls={state.open ? id : undefined}
        onMouseEnter={state.enter}
        onMouseLeave={state.leave}
        onFocus={focus.onFocus}
        onBlur={focus.onBlur}
        onClick={(event) => state.activate(event.detail === 0)}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {state.open &&
        createPortal(
          <div
            ref={cardRef}
            id={id}
            role="dialog"
            aria-labelledby={titleId}
            tabIndex={-1}
            onMouseEnter={state.enter}
            onMouseLeave={state.leave}
            onKeyDown={(event) => trapExit(event, state.close)}
            style={{ top: position?.top ?? -9999, left: position?.left ?? -9999, width: fitted, maxHeight: `calc(100vh - ${2 * EDGE}px)` }}
            className={`${bare ? "" : CARD_FRAME} fixed z-50 overflow-y-auto text-left text-sm font-normal normal-case not-italic tracking-normal text-neutral-200 shadow-xl shadow-black/40 outline-none`}
          >
            {children(titleId)}
          </div>,
          document.body,
        )}
    </>
  );
}
