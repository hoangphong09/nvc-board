"use client";

import { useId, useState } from "react";
import { POSITION_HELP, POSITION_NAME, type Position } from "@/lib/card";

/** Dấu ? ở góc ô vị trí. Rê chuột hoặc focus thì hiện; trên điện thoại chạm để mở, chạm ra ngoài để đóng. */
export default function PositionHelp({ position }: { position: Position }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <span
      className="help"
      onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
    >
      <button
        type="button"
        aria-label={`${POSITION_NAME[position]} là gì?`}
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      >
        ?
      </button>
      {open && (
        <span role="tooltip" id={id} className="tip">
          <strong>{POSITION_NAME[position]}</strong>
          {POSITION_HELP[position]}
        </span>
      )}
    </span>
  );
}
