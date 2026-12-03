import { useEffect, useRef, useState } from "react";

// The lobby's settings dropdown (styled by each game's lobby.css): a chip
// showing the current choice that opens a list of options below it.

export type DropdownOption<T> =
  | {
      value: T;
      label: string;
      /** A shorter label for the chip when this option is chosen. */
      chipLabel?: string;
      className?: string;
    }
  /** A thin line between groups of options. */
  | "divider";

export function Dropdown<T>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: DropdownOption<T>[];
  onChange: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Any click outside the dropdown closes it.
  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [open]);

  const current = options.find((o) => o !== "divider" && o.value === value);

  return (
    <div className="lobby-dropdown" ref={rootRef}>
      <button
        className={"lobby-dropdown-chip" + (open ? " is-open" : "")}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span>{current && current !== "divider" ? (current.chipLabel ?? current.label) : ""}</span>
        <svg width="10" height="6" viewBox="0 0 10 6">
          <path d="M1 1l4 4 4-4" stroke="#067bc2" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div className="lobby-dropdown-popover" role="listbox" hidden={!open}>
        {options.map((option, i) =>
          option === "divider" ? (
            <div key={`divider-${i}`} className="lobby-dropdown-divider" />
          ) : (
            <button
              key={String(option.value)}
              type="button"
              className={
                "lobby-dropdown-option" + (option.className ? ` ${option.className}` : "") + (option.value === value ? " is-selected" : "")
              }
              onClick={() => {
                setOpen(false);
                onChange(option.value);
              }}
            >
              {option.label}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
