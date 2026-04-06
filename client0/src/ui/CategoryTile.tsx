import * as React from "react";
import { cn } from "./cn";

export function CategoryTile({
  title,
  subtitle,
  active,
  onClick,
  className,
  icon,
}: {
  title: string;
  subtitle?: string;
  active?: boolean;
  onClick?: () => void;
  className?: string;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full text-left rounded-2xl border p-3 transition",
        active
          ? "border-blue-600 bg-blue-50"
          : "border-gray-200 bg-white hover:bg-gray-50",
        className
      )}
    >
      <div className="flex items-center gap-3">
        <div
          className={cn(
            "h-10 w-10 rounded-xl border border-gray-200 bg-gray-100 flex items-center justify-center",
            active && "border-blue-200 bg-white"
          )}
        >
          {icon ?? <div className="h-5 w-5 rounded bg-gray-300" aria-hidden />}
        </div>

        <div className="min-w-0">
          <div className="text-sm font-semibold truncate">{title}</div>
          {subtitle ? (
            <div className="text-xs text-gray-600 truncate">{subtitle}</div>
          ) : null}
        </div>
      </div>
    </button>
  );
}
