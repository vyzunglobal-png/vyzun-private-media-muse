import { lazy, Suspense, useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { onSupportRequest } from "@/lib/support";

const ContactSupportDialog = lazy(() => import("./ContactSupportDialog"));

/** Mounted once at the root; the form itself loads only when someone asks for support. */
export function SupportHost() {
  const [subject, setSubject] = useState<string | null>(null);
  const route = useRouterState({ select: (s) => s.location.pathname });
  const { profile } = useVyzunSession();
  useEffect(() => onSupportRequest(setSubject), []);
  if (subject === null) return null;
  return <Suspense fallback={null}><ContactSupportDialog subject={subject} handle={profile?.username ?? null} route={route} onClose={() => setSubject(null)} /></Suspense>;
}
