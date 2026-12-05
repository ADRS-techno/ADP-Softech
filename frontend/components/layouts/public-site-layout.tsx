import { Suspense } from "react";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { FloatingLinkedInTab } from "@/components/public/FloatingLinkedInTab";
import { PublicNavigationProvider } from "@/components/public/PublicNavigationProvider";

type PublicSiteLayoutProps = {
  children: ReactNode;
};

export function PublicSiteLayout({ children }: PublicSiteLayoutProps) {
  return (
    <PublicNavigationProvider>
      <div className="flex min-h-screen flex-col bg-[#F1F8FB] text-[#152B38]">
        <Suspense fallback={<div aria-hidden="true" className="h-[68px]" />}>
          <SiteHeader />
        </Suspense>
        <div className="flex-1">{children}</div>
        <SiteFooter />
      </div>
      <FloatingLinkedInTab />
    </PublicNavigationProvider>
  );
}
