import * as React from "react";
import { cn } from "./cn";

export function MediaPlaceholder({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("bg-gray-100 border-b border-gray-200", className)}
      {...props}
    />
  );
}
