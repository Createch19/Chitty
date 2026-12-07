import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Aurora } from "@/components/brand";
import { InviteOpen } from "@/components/member/InviteOpen";

// Nothing is read or used up on a plain page load: link previews (WhatsApp) fetch this URL without running scripts.
export const metadata: Metadata = { title: "Open my chit", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const viewport: Viewport = { themeColor: "#0a0813" };

export default function Page() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <Aurora />
      <Suspense>
        <InviteOpen />
      </Suspense>
    </div>
  );
}
