"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Global error:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-8 text-center">
        <h1 className="mb-3 text-2xl font-semibold">Something went wrong</h1>
        <p className="mb-2 text-sm text-[var(--muted-foreground)]">
          An unexpected error occurred. Please try again.
        </p>
        {error.digest && (
          <p className="mb-6 text-xs text-[var(--muted-foreground)]">Error ID: {error.digest}</p>
        )}
        <div className="flex justify-center gap-3">
          <Button onClick={reset}>
            Try Again
          </Button>
          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center justify-center rounded-[var(--radius)] border border-[var(--border)] px-4 text-sm font-medium text-[var(--foreground)]"
          >
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
