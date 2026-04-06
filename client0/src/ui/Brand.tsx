import * as React from "react";
import { cn } from "./cn";

export function Brand({
  name = "Прокат",
  sub = "Tools",
  className,
}: {
  name?: string;
  sub?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="h-9 w-9 rounded-xl bg-blue-600" aria-hidden />
      <div className="leading-tight">
        <div className="text-sm font-bold">{name}</div>
        <div className="text-xs text-gray-600">{sub}</div>
      </div>
    </div>
  );
}
