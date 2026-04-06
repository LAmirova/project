import * as React from "react";
import { cn } from "./cn";
import { Button } from "./Button";

export function SearchBar({
  value,
  onChange,
  onSubmit,
  placeholder = "Поиск",
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-2xl border border-gray-300 bg-white p-2",
        className
      )}
    >
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 flex-1 bg-transparent px-2 text-sm placeholder:text-gray-400 focus:outline-none"
        onKeyDown={(e) => {
          if (e.key === "Enter") onSubmit();
        }}
      />
      <Button size="sm" onClick={onSubmit}>
        Найти
      </Button>
    </div>
  );
}
