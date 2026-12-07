"use client";

import { Link2Off, Loader2 } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { inviteAction } from "@/app/actions/member";
import { Logo } from "@/components/brand";
import { useL } from "@/lib/prefs";
import { openSignedIn } from "./signed-in";

/** One-time link: signs this phone in as soon as the page runs, then the link is used up. */
export function InviteOpen() {
  const L = useL();
  const { token } = useParams<{ token: string }>();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      const r = await inviteAction(token);
      if (!live) return;
      if (r.ok) openSignedIn(r.ids);
      else setError(r.error);
    }, 0);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [token]);

  return (
    <div className="relative z-10 mx-auto flex min-h-[85vh] max-w-sm flex-col items-center justify-center px-6 text-center">
      {error ? (
        <>
          <span className="grid h-16 w-16 place-items-center rounded-3xl border border-line bg-glass text-ink-2">
            <Link2Off size={30} />
          </span>
          <h1 className="font-display mt-5 text-[22px] font-extrabold">{error === "PAUSED" ? L("Temporarily unavailable", "தற்காலிகமாக கிடைக்கவில்லை") : L("This link was already used", "இந்த link ஏற்கனவே பயன்படுத்தப்பட்டது")}</h1>
          <p className="mt-2 text-[14px] text-ink-2">
            {error === "PAUSED"
              ? L("This chit's account is paused. Please contact your organiser.", "இந்த சீட்டு கணக்கு நிறுத்தப்பட்டுள்ளது. நடத்துநரை தொடர்பு கொள்ளுங்கள்.")
              : L("Each link opens only once. If you didn't open it, tell your organiser now; or open the group link and enter your PIN.", "ஒவ்வொரு link-ம் ஒரு முறை மட்டும். நீங்கள் திறக்கவில்லை என்றால் உடனே நடத்துநரிடம் சொல்லுங்கள்; அல்லது group link திறந்து PIN போடுங்கள்.")}
          </p>
        </>
      ) : (
        <>
          <Loader2 size={34} className="animate-spin text-gold-2" />
          <p className="mt-4 text-[14px] text-ink-2">{L("Opening your chit…", "உங்கள் சீட்டைத் திறக்கிறது…")}</p>
        </>
      )}
      <div className="mt-10 opacity-60">
        <Logo size={20} />
      </div>
    </div>
  );
}
