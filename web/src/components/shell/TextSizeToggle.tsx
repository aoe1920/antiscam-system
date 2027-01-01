"use client";

import { useEffect, useState } from "react";
import { currentTextSize, toggleTextSize } from "@/lib/textSize";

export default function TextSizeToggle() {
  const [large, setLarge] = useState(false);

  useEffect(() => {
    setLarge(currentTextSize() === "large");
  }, []);

  return (
    <button
      type="button"
      className="glass text-size-toggle"
      data-trail
      aria-pressed={large}
      title="Chữ lớn"
      onClick={() => setLarge(toggleTextSize() === "large")}
    >
      <span className="ts-ico" aria-hidden="true">
        A<sup>+</sup>
      </span>
      <span className="ts-label">Chữ lớn</span>
    </button>
  );
}
