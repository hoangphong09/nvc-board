"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export type SortOption<T extends string> = { value: T; label: string; hint: string };

/** Hộp chọn cách xếp: dùng được bằng chuột, cảm ứng và bàn phím (mũi tên, Enter, Esc). */
export default function SortMenu<T extends string>({ value, options, onChange }: { value: T; options: SortOption<T>[]; onChange: (v: T) => void }) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const current = options.findIndex((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const show = () => {
    setActive(current);
    setOpen(true);
  };
  const choose = (i: number) => {
    onChange(options[i].value);
    setOpen(false);
  };
  function onKeyDown(e: KeyboardEvent) {
    const last = options.length - 1;
    if (e.key === "Tab") return setOpen(false);
    if (!["ArrowDown", "ArrowUp", "Home", "End", "Enter", " ", "Escape"].includes(e.key)) return;
    e.preventDefault();
    if (e.key === "Escape") setOpen(false);
    else if (!open) show();
    else if (e.key === "ArrowDown") setActive((i) => Math.min(i + 1, last));
    else if (e.key === "ArrowUp") setActive((i) => Math.max(i - 1, 0));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(last);
    else choose(active);
  }

  return (
    <div className="sort" ref={root}>
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        aria-label={`Xếp theo ${options[current].label}`}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
      >
        <span>Xếp theo</span>
        <b>{options[current].label}</b>
        <svg viewBox="0 0 12 8" width="12" height="8" aria-hidden="true"><path d="m1 1.5 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
      </button>
      <ul id={`${id}-list`} role="listbox" aria-label="Xếp theo" hidden={!open}>
        {options.map((o, i) => (
          <li
            key={o.value}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === current}
            data-active={i === active || undefined}
            onPointerMove={() => setActive(i)}
            onClick={() => choose(i)}
          >
            <svg viewBox="0 0 14 11" width="14" height="11" aria-hidden="true"><path d="m1 5.5 4 4 8-8.5" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg>
            <b>{o.label}</b>
            <span>{o.hint}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
