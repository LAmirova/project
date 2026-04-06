import * as React from "react";
import { cn } from "./cn";

export type FileInputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const FileInput = React.forwardRef<HTMLInputElement, FileInputProps>(
  ({ className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        type="file"
        className={cn(
          "h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm " +
            "file:mr-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:text-sm " +
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
          className
        )}
        {...props}
      />
    );
  }
);
FileInput.displayName = "FileInput";
