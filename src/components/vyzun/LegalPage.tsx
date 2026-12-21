import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { SUPPORT_BACKUP_EMAIL, SUPPORT_EMAIL, supportMailto } from "@/lib/vyzun-links";
import { openSupport } from "@/lib/support";
import { AppFooter } from "./AppFooter";

export type LegalSection = { heading: string; body: ReactNode };

/** Shared layout for the Pricing, Terms, Privacy and Refund pages. */
export function LegalPage({ title, updated, intro, sections, children }: { title: string; updated: string; intro: string; sections: LegalSection[]; children?: ReactNode }) {
  return (
    <div className="min-h-screen pb-28">
      <header className="app-chrome sticky top-0 z-30 flex items-center gap-3 border-b border-glass-border px-5 py-4">
        <Link to="/profile" search={{ u: undefined }} aria-label="Back" className="tap active:tap-active">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="font-display text-lg font-semibold">{title}</h1>
      </header>
      <main className="mx-auto max-w-2xl space-y-6 px-5 py-6 text-sm leading-relaxed">
        <p className="text-xs text-muted-foreground">Last updated: {updated}</p>
        <p>{intro}</p>
        {children}
        {sections.map((s) => (
          <section key={s.heading} className="space-y-2">
            <h2 className="font-display text-base font-semibold">{s.heading}</h2>
            <div className="space-y-2 text-muted-foreground">{s.body}</div>
          </section>
        ))}
        <section className="glass-card space-y-2 p-4">
          <h2 className="font-display text-base font-semibold">Contact</h2>
          <p className="text-muted-foreground">
            Questions, complaints or requests: <a href={supportMailto(`VYZUN ${title}`)} className="font-semibold text-cyan underline-offset-2 hover:underline">{SUPPORT_EMAIL}</a>. Backup inbox: <a href={`mailto:${SUPPORT_BACKUP_EMAIL}`} className="font-semibold text-cyan underline-offset-2 hover:underline">{SUPPORT_BACKUP_EMAIL}</a>.
          </p>
          <Button variant="outline" size="sm" onClick={() => openSupport(`VYZUN ${title}`)}>Contact Support</Button>
        </section>
      </main>
      <AppFooter />
    </div>
  );
}
