import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-8 text-center">
        <div className="mb-4 text-5xl font-bold">404</div>
        <h1 className="mb-3 text-2xl font-semibold">Page Not Found</h1>
        <p className="mb-8 text-sm text-[var(--muted-foreground)]">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
        <div className="flex justify-center">
          <Link href="/dashboard">
            <Button>Go to dashboard</Button>
          </Link>
          <Link
            href="/terms"
            className="ml-3 inline-flex h-10 items-center justify-center rounded-[var(--radius)] border border-[var(--border)] px-4 text-sm font-medium text-[var(--foreground)]"
          >
            Terms
          </Link>
        </div>
      </div>
    </div>
  );
}
