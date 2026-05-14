"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard error:", error);
  }, [error]);

  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <div className="w-full max-w-md rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-7 text-center">
        <h2 className="mb-3 text-xl font-semibold">Dashboard Error</h2>
        <p className="mb-6 text-sm text-[var(--muted-foreground)]">
          Something went wrong loading this page. Your data is safe.
        </p>
        {error.digest && (
          <p className="mb-4 text-xs text-[var(--muted-foreground)]">Error ID: {error.digest}</p>
        )}
        <Button onClick={reset}>
          Try Again
        </Button>
      </div>
    </div>
  );
}
