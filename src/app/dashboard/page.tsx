import { GeneratorForm } from "@/components/generator-form";

export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 md:px-8">
      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="grain rounded-2xl border border-white/10 bg-black/60 p-6 md:p-8">
          <p className="mb-5 text-[10px] uppercase tracking-[0.22em] text-white/60">Master the sequence</p>
          <h1 className="max-w-xl text-4xl font-semibold leading-tight tracking-tight md:text-5xl">
            Master the art
            <br />
            of visual sequence.
          </h1>
          <p className="mt-4 max-w-lg text-sm text-white/60">
            Editorial-style AI workspace for architectural render improvements with focused,
            high-contrast interface blocks.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {[
              "Sketch -> Render",
              "Elevation / Facade",
              "Interior Enhancement",
              "Image-to-Image Refinement",
            ].map((item) => (
              <span
                key={item}
                className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[10px] uppercase tracking-[0.16em] text-white/70"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
        <div className="grid gap-3">
          {[
            { tag: "Feature", title: "All tools and guides", body: "Organize sketch, elevation, interior, and refinement flow in one place." },
            { tag: "Product", title: "Fast generation loop", body: "Upload, prompt, generate, and export without distraction." },
            { tag: "Case study", title: "Ready for delivery", body: "Output cards tuned for quick reviews and final downloads." },
          ].map((item) => (
            <article
              key={item.title}
              className="rounded-xl border border-white/10 bg-black/60 p-4 transition-colors hover:bg-black/80"
            >
              <span className="inline-flex rounded border border-white/20 px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-white/60">
                {item.tag}
              </span>
              <h3 className="mt-3 text-lg font-semibold">{item.title}</h3>
              <p className="mt-1 text-xs leading-5 text-white/60">{item.body}</p>
            </article>
          ))}
        </div>
      </section>
      <GeneratorForm />
    </main>
  );
}
