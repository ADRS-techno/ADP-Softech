"use client";

import Image from "next/image";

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
        <Image
          src="/images/logo.png"
          alt=""
          width={1480}
          height={520}
          priority
          className="h-auto w-64 sm:w-96"
        />
      </div>
    </div>
  );
}
