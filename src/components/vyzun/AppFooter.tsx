import { Link } from "@tanstack/react-router";
import { SUPPORT_EMAIL, supportMailto } from "@/lib/vyzun-links";
import { openSupport } from "@/lib/support";
import { cn } from "@/lib/utils";

const link = "font-semibold text-foreground underline-offset-2 hover:underline";

/** The same footer on every screen: VYZUN (vyzun.app) · Pricing · Terms · Privacy · Refund · Support · support@vyzun.app */
export function AppFooter({ className }: { className?: string }) {
  return (
    <footer className={cn("mx-auto max-w-2xl px-5 py-6 text-center text-[11px] leading-relaxed text-muted-foreground", className)}>
      <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <span>VYZUN (vyzun.app)</span><span aria-hidden>·</span>
        <Link to="/pricing" className={link}>Pricing</Link><span aria-hidden>·</span>
        <Link to="/terms" className={link}>Terms</Link><span aria-hidden>·</span>
        <Link to="/privacy" className={link}>Privacy</Link><span aria-hidden>·</span>
        <Link to="/refund" className={link}>Refund</Link><span aria-hidden>·</span>
        <button type="button" onClick={() => openSupport()} className={link}>Support</button><span aria-hidden>·</span>
        <a href={supportMailto("VYZUN support request")} className={link}>{SUPPORT_EMAIL}</a>
      </nav>
    </footer>
  );
}
