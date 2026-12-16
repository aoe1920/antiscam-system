"use client";

import { useCallback, useEffect, useState } from "react";

export interface CarouselOptions {
  /** Thời gian mỗi mục, ms */
  interval?: number;
  /** Tạm dừng tự chuyển (rê chuột, focus) */
  paused?: boolean;
}

/** Tự chuyển vòng qua `length` mục. Bấm chọn một mục sẽ đếm lại từ đầu. Trang ẩn thì không chuyển. */
export function useCarousel(length: number, { interval = 6000, paused = false }: CarouselOptions = {}) {
  const [index, setIndex] = useState(0);
  const [tick, setTick] = useState(0);
  const safeIndex = length > 0 ? Math.min(index, length - 1) : 0;

  useEffect(() => {
    if (index !== safeIndex) setIndex(safeIndex);
  }, [index, safeIndex]);

  useEffect(() => {
    if (paused || length < 2) return;
    const id = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      setIndex((i) => (i + 1) % length);
    }, interval);
    return () => window.clearInterval(id);
  }, [paused, length, interval, tick]);

  const goTo = useCallback(
    (i: number) => {
      if (length < 1 || !Number.isInteger(i)) return;
      setIndex(((i % length) + length) % length);
      setTick((t) => t + 1);
    },
    [length],
  );

  return { index: safeIndex, goTo };
}
