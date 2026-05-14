import Link from "next/link";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-black/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 md:px-8">
          <Link href="/dashboard" className="text-sm font-semibold uppercase tracking-[0.18em] text-white">
            Nextura
          </Link>
          <div className="hidden items-center gap-6 md:flex">
            <span className="text-[11px] uppercase tracking-[0.16em] text-white/50">Features</span>
            <span className="text-[11px] uppercase tracking-[0.16em] text-white/50">Pricing</span>
            <span className="text-[11px] uppercase tracking-[0.16em] text-white/50">Product</span>
            <Link
              href="/terms"
              className="text-[11px] uppercase tracking-[0.16em] text-white/50 transition-colors hover:text-white"
            >
              Terms
            </Link>
            <Link
              href="/privacy"
              className="text-[11px] uppercase tracking-[0.16em] text-white/50 transition-colors hover:text-white"
            >
              Privacy
            </Link>
            <span className="rounded-full border border-white/15 bg-white px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-black">
              AI Studio
            </span>
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
