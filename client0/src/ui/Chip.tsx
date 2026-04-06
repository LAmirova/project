import * as React from "react";
import { cn } from "./cn";

export function Chip({
  className,
  active,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      className={cn(
        "h-11 rounded-xl border px-4 text-sm font-medium transition",
        active
          ? "border-blue-600 text-blue-700 bg-blue-50"
          : "border-gray-200 bg-white text-gray-900 hover:bg-gray-50",
        className
      )}
      {...props}
    />
  );
}
