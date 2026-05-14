import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface LegalSection {
  title: string;
  body: string;
}

interface LegalPageProps {
  title: string;
  subtitle: string;
  sections: LegalSection[];
}

export function LegalPage({ title, subtitle, sections }: LegalPageProps) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 md:px-8">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        <Link
          href="/dashboard"
          className="text-sm font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
        >
          Back to dashboard
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{subtitle}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {sections.map((section) => (
            <section key={section.title} className="space-y-2">
              <h2 className="text-base font-semibold md:text-lg">{section.title}</h2>
              <p className="text-sm leading-6 text-[var(--muted-foreground)]">{section.body}</p>
            </section>
          ))}
        </CardContent>
      </Card>
    </main>
  );
}
