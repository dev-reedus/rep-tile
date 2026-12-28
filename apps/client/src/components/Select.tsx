import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { useBackHandler } from "../platform/backHandlers.ts";

export type SelectOption<T extends string> = { value: T; label: string };

const GAP = 6; // Between the button and its list.
const EDGE = 8; // Kept free around the list.
const TYPEAHEAD_MS = 700;

/**
 * A dropdown in the app's own style. Focus stays on the button, which speaks
 * for the highlighted option, as in the ARIA select-only combobox pattern.
 * Arrows, Home, End and typing move; Enter or Space picks; Escape, Tab,
 * Android Back or a tap outside closes without picking.
 */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = "",
  className = "",
}: {
  /** Accessible name. */
  label: string;
  /** "" shows the placeholder. */
  value: T | "";
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  className?: string;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  /** The highlighted option while open. */
  const [active, setActive] = useState<number | null>(null);
  const typed = useRef({ text: "", at: 0 });
  const open = active !== null;
  const selected = options.findIndex((o) => o.value === value);

  const close = () => {
    setActive(null);
  };
  const show = () => {
    // Safari doesn't focus a clicked button, and the keys land on focus.
    button.current?.focus();
    typed.current.text = "";
    setActive(Math.max(selected, 0));
  };
  const pick = (index: number) => {
    const option = options[index];
    close();
    if (option !== undefined && option.value !== value) onChange(option.value);
  };
  useBackHandler(close, open);

  const typeahead = (key: string, now: number, from: number) => {
    const last = typed.current;
    const text = (now - last.at > TYPEAHEAD_MS ? "" : last.text) + key;
    typed.current = { text, at: now };
    // One letter, or the same one again, steps through its matches.
    const same = text === key.repeat(text.length);
    const query = (same ? (text[0] ?? "") : text).toLocaleLowerCase();
    const start = same ? from + 1 : from;
    for (let i = 0; i < options.length; i++) {
      const at = (start + i) % options.length;
      if (options[at]?.label.toLocaleLowerCase().startsWith(query)) {
        setActive(at);
        return;
      }
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (active === null) {
      // Enter and Space open it as a click.
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "Tab") {
      close();
      return;
    }
    const last = options.length - 1;
    const typing =
      typed.current.text !== "" &&
      e.timeStamp - typed.current.at < TYPEAHEAD_MS;
    if (e.key === "ArrowDown") setActive(Math.min(active + 1, last));
    else if (e.key === "ArrowUp") setActive(Math.max(active - 1, 0));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(last);
    else if (e.key === "Enter" || (e.key === " " && !typing)) pick(active);
    else if (e.key === "Escape") close();
    else if (e.key.length === 1) typeahead(e.key, e.timeStamp, active);
    else return;
    // Handled here: a sheet around it must not close or move focus too.
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open ? `${id}-${String(active)}` : undefined}
        onClick={() => {
          if (open) close();
          else show();
        }}
        onKeyDown={onKeyDown}
        onKeyUp={(e) => {
          // Firefox clicks on Space's keyup even when its keydown was handled.
          if (open && e.key === " ") e.preventDefault();
        }}
        className={`flex items-center justify-between gap-2 text-left ${className}`}
      >
        <span
          className={`min-w-0 truncate ${selected < 0 ? "text-muted" : ""}`}
        >
          {options[selected]?.label ?? placeholder}
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`size-4 shrink-0 text-muted transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        >
          <path d="m3 6 5 5 5-5" />
        </svg>
      </button>
      {open && (
        <Options
          id={id}
          label={label}
          options={options}
          selected={selected}
          active={active}
          button={button}
          onActive={setActive}
          onPick={pick}
          onClose={close}
        />
      )}
    </>
  );
}

function Options({
  id,
  label,
  options,
  selected,
  active,
  button,
  onActive,
  onPick,
  onClose,
}: {
  id: string;
  label: string;
  options: readonly SelectOption<string>[];
  selected: number;
  active: number;
  button: RefObject<HTMLButtonElement | null>;
  onActive: (index: number) => void;
  onPick: (index: number) => void;
  onClose: () => void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    const overlay = layer.current;
    const menu = list.current;
    if (overlay === null || menu === null) return;
    // The top layer escapes scrolling sheets, yet the list stays inside the
    // dialog for screen readers. Before iOS 17 it is a plain fixed layer.
    if (typeof overlay.showPopover === "function") {
      overlay.popover = "manual";
      overlay.showPopover();
    }
    const place = () => {
      const anchor = button.current?.getBoundingClientRect();
      if (anchor === undefined) return;
      const view = overlay.getBoundingClientRect();
      const below = view.bottom - anchor.bottom - GAP - EDGE;
      const above = anchor.top - view.top - GAP - EDGE;
      menu.style.minWidth = `${String(anchor.width)}px`;
      const up = menu.scrollHeight > below && above > below;
      menu.style.maxHeight = `${String(Math.max(up ? above : below, 0))}px`;
      menu.style.top = up
        ? "auto"
        : `${String(anchor.bottom - view.top + GAP)}px`;
      menu.style.bottom = up
        ? `${String(view.bottom - anchor.top + GAP)}px`
        : "auto";
      const furthest = view.width - menu.offsetWidth - EDGE;
      menu.style.left = `${String(Math.max(EDGE, Math.min(anchor.left - view.left, furthest)))}px`;
    };
    place();
    // The on-screen keyboard may still be closing; the page may still scroll.
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [button]);

  // Only the list scrolls: scrollIntoView would move the page as well.
  useEffect(() => {
    const menu = list.current;
    const item = menu?.children[active];
    if (menu === null || !(item instanceof HTMLElement)) return;
    const end = item.offsetTop + item.offsetHeight;
    if (item.offsetTop < menu.scrollTop) menu.scrollTop = item.offsetTop - 6;
    else if (end > menu.scrollTop + menu.clientHeight)
      menu.scrollTop = end - menu.clientHeight + 6;
  }, [active]);

  return (
    <div
      ref={layer}
      className="fixed inset-0 z-50 m-0 h-auto max-h-none w-auto max-w-none overflow-hidden border-0 bg-transparent p-0"
      // Focus stays on the button.
      onMouseDown={(e) => {
        e.preventDefault();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <ul
        ref={list}
        id={`${id}-list`}
        role="listbox"
        aria-label={label}
        className="absolute max-w-[calc(100%-1rem)] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-raised p-1.5 text-base text-text shadow-lg motion-safe:animate-[content-enter_130ms_ease-out]"
      >
        {options.map((o, i) => (
          <li
            key={o.value}
            id={`${id}-${String(i)}`}
            role="option"
            aria-selected={i === selected}
            onPointerMove={() => {
              if (i !== active) onActive(i);
            }}
            onClick={() => {
              onPick(i);
            }}
            className={`flex min-h-11 items-center justify-between gap-4 rounded-xl px-3 py-1 font-medium ${
              i === selected ? "bg-tonal text-on-tonal" : ""
            } ${i === active ? "outline-2 -outline-offset-2 outline-accent" : ""}`}
          >
            <span className="min-w-0 break-words">{o.label}</span>
            <span aria-hidden="true" className="w-4 shrink-0 text-center">
              {i === selected ? "✓" : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
