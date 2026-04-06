import * as React from "react";
import { cn } from "./cn";
import { Container } from "./Container";

export function Header({
  className,
  left,
  center,
  right,
}: {
  className?: string;
  left?: React.ReactNode;
  center?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <header className={cn("border-b border-gray-200 bg-white", className)}>
      <Container className="h-16 flex items-center gap-3">
        <div className="flex items-center gap-3 min-w-[180px]">{left}</div>
        <div className="flex-1">{center}</div>
        <div className="flex items-center justify-end gap-2 min-w-[220px]">
          {right}
        </div>
      </Container>
    </header>
  );
}
