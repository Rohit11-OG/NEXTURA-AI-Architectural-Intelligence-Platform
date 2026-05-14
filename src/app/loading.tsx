export default function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--background)] px-4">
      <div className="w-full max-w-sm rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-8 text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-zinc-700 border-t-[var(--primary)]" />
        <p className="mt-4 text-sm text-[var(--muted-foreground)]">Loading workspace...</p>
      </div>
    </div>
  );
}
