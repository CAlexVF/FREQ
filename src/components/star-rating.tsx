"use client";

import { useState } from "react";
import type { CSSProperties, KeyboardEvent, MouseEvent } from "react";
import { Star } from "lucide-react";
import { clamp, cn } from "@/lib/utils";

interface StarRatingProps {
  value: number;
  onChange?: (value: number) => void;
  readOnly?: boolean;
  size?: number;
  className?: string;
  label?: string;
  /** Permite reducir a 0.5 desde la primera pulsación. */
  min?: number;
}

export function StarRating({
  value,
  onChange,
  readOnly = false,
  size = 22,
  className,
  label = "Calificación",
  min = 0.5,
}: StarRatingProps) {
  const [hover, setHover] = useState<number | null>(null);
  const interactive = !readOnly && typeof onChange === "function";
  const display = clamp(hover ?? value, 0, 5);

  const commit = (next: number) => {
    if (!interactive || !onChange) return;
    onChange(clamp(Math.round(next * 2) / 2, min, 5));
  };

  const previewFromPointer = (event: MouseEvent<HTMLDivElement>): number => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return min;
    const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 0.9999);
    return clamp(Math.ceil(ratio * 10) / 2, min, 5);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      commit(display + 0.5);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      commit(display - 0.5);
    } else if (event.key === "Home") {
      event.preventDefault();
      commit(min);
    } else if (event.key === "End") {
      event.preventDefault();
      commit(5);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      commit(display);
    }
  };

  return (
    <div
      role={interactive ? "slider" : "img"}
      aria-label={label}
      aria-valuemin={interactive ? min : undefined}
      aria-valuemax={interactive ? 5 : undefined}
      aria-valuenow={interactive ? Math.max(value, min) : undefined}
      aria-valuetext={`${value.toFixed(1)} de 5 estrellas`}
      tabIndex={interactive ? 0 : -1}
      onMouseMove={interactive ? (event) => setHover(previewFromPointer(event)) : undefined}
      onMouseLeave={interactive ? () => setHover(null) : undefined}
      onClick={interactive ? (event) => commit(previewFromPointer(event)) : undefined}
      onKeyDown={handleKeyDown}
      className={cn(
        "inline-flex items-center gap-1 rounded-md",
        interactive && "cursor-pointer",
        className,
      )}
    >
      {Array.from({ length: 5 }).map((_, index) => {
        const fill = clamp(display - index, 0, 1);
        return (
          <span
            key={index}
            className="relative block"
            style={{ width: size, height: size }}
            aria-hidden="true"
          >
            <Star
              size={size}
              strokeWidth={1.4}
              className="absolute inset-0 text-line"
              style={{ color: "#2b2b35" }}
            />
            <span
              className="absolute inset-0 block overflow-hidden"
              style={{ width: `${fill * 100}%` }}
            >
              <Star
                size={size}
                strokeWidth={1.4}
                className="text-rate"
                style={{ color: "#F59E0B", fill: "#F59E0B" } as CSSProperties}
              />
            </span>
          </span>
        );
      })}
    </div>
  );
}
