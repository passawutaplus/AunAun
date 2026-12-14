import { useEffect, useMemo } from "react";
import { BrandLoader } from "@/components/ui/BrandLoader";
import { requiredUpdate, type RequiredUpdate } from "@/lib/appUpdate";

/**
 * Full-screen block for store apps older than APP_UPDATE.minimum (src/lib/appUpdate.ts).
 * The page behind is blurred; there is no way past it except updating.
 * Design: "หน้าแจ้งอัปเดตแอป SAMECOR" canvas, 14 Dec 2026.
 */
export function UpdateRequiredScreen({ update }: { update: RequiredUpdate }) {
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="update-required-title"
      aria-describedby="update-required-version"
      className="fixed inset-0 z-[1000] flex flex-col items-center justify-center bg-background/60 px-8 text-center font-display text-foreground backdrop-blur-xl"
      style={{ WebkitBackdropFilter: "blur(20px)" }}
    >
      <BrandLoader size={120} aria-label="samecor." />
      <h1 id="update-required-title" className="mt-8 text-2xl font-bold leading-tight">
        New version available
      </h1>
      <p id="update-required-version" className="mt-2 text-base text-muted-foreground">
        Version {update.latest}
      </p>
      <a
        href={update.storeUrl}
        rel="noopener noreferrer"
        className="mt-8 flex h-[52px] w-[280px] max-w-full items-center justify-center rounded-lg bg-foreground text-base font-medium text-background"
      >
        Update on {update.storeName}
      </a>
    </div>
  );
}

/** Mounted once in App.tsx: shows the screen only when this app build must update. */
export default function UpdateRequiredGate() {
  const update = useMemo(() => requiredUpdate(), []);
  return update ? <UpdateRequiredScreen update={update} /> : null;
}
