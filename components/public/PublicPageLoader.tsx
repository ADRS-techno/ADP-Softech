"use client";

import { BrandMark } from "@/components/layout/BrandMark";

type PublicPageLoaderProps = {
  visible: boolean;
};

export function PublicPageLoader({ visible }: PublicPageLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={visible}
      aria-hidden={!visible}
      className={`fixed inset-0 z-[9999] flex h-screen w-screen items-center justify-center bg-white transition-opacity duration-250 ease-out motion-reduce:transition-none ${
        visible
          ? "pointer-events-auto opacity-100"
          : "pointer-events-none opacity-0"
      }`}
    >
      <span className="sr-only">Loading page</span>
      <div
        className={`transition-transform duration-250 ease-out motion-reduce:transform-none ${
          visible ? "scale-100" : "scale-[0.94]"
        }`}
      >
        <BrandMark className="h-16 w-16 rounded-2xl p-2.5 shadow-lg sm:h-24 sm:w-24 sm:rounded-[22px] sm:p-3.5" />
      </div>
    </div>
  );
}
