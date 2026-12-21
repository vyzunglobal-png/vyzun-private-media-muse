import { useState } from "react";
import { Check, Copy, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SUPPORT_BACKUP_EMAIL, SUPPORT_EMAIL, supportMailto } from "@/lib/vyzun-links";
import { ActionDialog } from "./ActionDialog";

const field = "w-full rounded-xl border border-glass-border bg-transparent px-3 py-2 text-sm outline-hidden";

/** Writes the email for the person: support and the backup inbox, the subject, their handle and the screen they were on. */
export default function ContactSupportDialog({ subject: initial, handle, route, onClose }: { subject: string; handle: string | null; route: string; onClose: () => void }) {
  const [subject, setSubject] = useState(initial);
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  async function copy(address: string) {
    try { await navigator.clipboard.writeText(address); setCopied(address); } catch { setCopied(null); }
  }

  return (
    <ActionDialog title="Contact Support" description="Your message opens in your email app, addressed to our support team." onClose={onClose}>
      <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); window.location.href = supportMailto(subject.trim() || "VYZUN support request", { handle, route, message }); }}>
        <label className="grid gap-1 text-xs font-semibold">Subject
          <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} className={field} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">What happened?
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={1500} placeholder="Describe the problem or question" className={`${field} resize-none`} />
        </label>
        <p className="text-xs text-muted-foreground">Sent with your message: {handle ? <>your handle <span className="font-semibold text-foreground">@{handle}</span> and </> : null}the screen <span className="font-semibold text-foreground">{route}</span>.</p>
        <Button type="submit" className="bg-gradient-vyzun"><Mail />Open email to support</Button>
      </form>
      <div className="grid gap-2">
        {[[SUPPORT_EMAIL, "Support"], [SUPPORT_BACKUP_EMAIL, "Backup inbox"]].map(([address, label]) => (
          <div key={address} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-glass-border px-3 py-2">
            <span className="min-w-0"><span className="block text-[11px] text-muted-foreground">{label}</span><a href={`mailto:${address}`} className="block truncate text-sm font-semibold text-cyan">{address}</a></span>
            <Button type="button" variant="outline" size="sm" aria-label={`Copy ${address}`} onClick={() => void copy(address ?? "")}>{copied === address ? <Check /> : <Copy />}{copied === address ? "Copied" : "Copy"}</Button>
          </div>
        ))}
      </div>
    </ActionDialog>
  );
}
