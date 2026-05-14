export default function DashboardLoading() {
  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <div className="w-full max-w-sm rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-8 text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-zinc-700 border-t-[var(--primary)]" />
        <p className="mt-4 text-sm text-[var(--muted-foreground)]">Loading dashboard...</p>
      </div>
    </div>
  );
}
