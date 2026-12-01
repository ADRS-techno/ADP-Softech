"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { PublicPageLoader } from "@/components/public/PublicPageLoader";

const NAVIGATION_FALLBACK_TIMEOUT_MS = 5000;
const MIN_VISIBLE_MS = 140;

type PublicNavigationContextValue = {
  isLoading: boolean;
  startNavigation: (targetHref?: string) => void;
  stopNavigation: () => void;
};

const PublicNavigationContext =
  createContext<PublicNavigationContextValue | null>(null);

function isNonPublicRoute(pathname: string): boolean {
  return (
    pathname.startsWith("/admin") || pathname.startsWith("/super-admin")
  );
}

function shouldInterceptAnchor(anchor: HTMLAnchorElement): string | null {
  const rawHref = anchor.getAttribute("href");
  if (!rawHref) return null;

  if (
    anchor.target === "_blank" ||
    anchor.hasAttribute("download") ||
    rawHref.startsWith("mailto:") ||
    rawHref.startsWith("tel:") ||
    rawHref.startsWith("javascript:") ||
    rawHref.startsWith("blob:") ||
    rawHref.startsWith("data:") ||
    rawHref.startsWith("#")
  ) {
    return null;
  }

  let targetUrl: URL;
  try {
    targetUrl = new URL(anchor.href, window.location.href);
  } catch {
    return null;
  }

  if (targetUrl.origin !== window.location.origin) {
    return null;
  }

  if (isNonPublicRoute(targetUrl.pathname)) {
    return null;
  }

  const currentPath = `${window.location.pathname}${window.location.search}`;
  const nextPath = `${targetUrl.pathname}${targetUrl.search}`;

  // Do not trigger loader when clicking the exact current page or a same-page hash link
  if (nextPath === currentPath) {
    return null;
  }

  return `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`;
}

function RouteReadinessObserver({
  onRouteReady,
}: {
  onRouteReady: (routeKey: string) => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const isFirstRenderRef = useRef(true);

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }

    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        onRouteReady(routeKey);
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [onRouteReady, routeKey]);

  return null;
}

export function PublicNavigationProvider({
  children,
}: {
  children: ReactNode;
}) {
  // Start visible on initial document load & hydration, then fade out once ready
  const [isLoading, setIsLoading] = useState(true);
  const startedAtRef = useRef<number>(0);
  const hideTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const stopNavigation = useCallback(() => {
    clearTimers();
    const elapsed = Date.now() - startedAtRef.current;
    const remaining = Math.max(0, MIN_VISIBLE_MS - elapsed);

    if (remaining === 0) {
      setIsLoading(false);
    } else {
      hideTimerRef.current = window.setTimeout(() => {
        hideTimerRef.current = null;
        setIsLoading(false);
      }, remaining);
    }
  }, [clearTimers]);

  const startNavigation = useCallback(
    (targetHref?: string) => {
      if (targetHref) {
        try {
          const parsed = new URL(targetHref, window.location.href);
          if (
            parsed.origin !== window.location.origin ||
            isNonPublicRoute(parsed.pathname)
          ) {
            return;
          }
          const current = `${window.location.pathname}${window.location.search}`;
          const next = `${parsed.pathname}${parsed.search}`;
          if (current === next) return;
        } catch {
          return;
        }
      }

      clearTimers();
      startedAtRef.current = Date.now();
      setIsLoading(true);

      // Safety fallback so a failed/cancelled navigation never leaves the loader stuck
      fallbackTimerRef.current = window.setTimeout(() => {
        fallbackTimerRef.current = null;
        setIsLoading(false);
      }, NAVIGATION_FALLBACK_TIMEOUT_MS);
    },
    [clearTimers],
  );

  // Dismiss initial document load overlay once the page is painted and ready
  useEffect(() => {
    startedAtRef.current = Date.now();

    const finishInitialLoad = () => {
      window.requestAnimationFrame(() => {
        stopNavigation();
      });
    };

    if (document.readyState === "complete") {
      finishInitialLoad();
    } else {
      window.addEventListener("load", finishInitialLoad, { once: true });
      // Fallback in case load already fired or takes too long
      const initFallback = window.setTimeout(finishInitialLoad, 800);
      return () => {
        window.removeEventListener("load", finishInitialLoad);
        window.clearTimeout(initFallback);
      };
    }
  }, [stopNavigation]);

  // Intercept internal public link clicks and browser back/forward (popstate)
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;

      const anchor = target.closest("a");
      if (!anchor) return;

      const nextPath = shouldInterceptAnchor(anchor);
      if (!nextPath) return;

      startNavigation(nextPath);
    };

    const handlePopState = () => {
      if (!isNonPublicRoute(window.location.pathname)) {
        startNavigation();
      }
    };

    document.addEventListener("click", handleClick, true);
    window.addEventListener("popstate", handlePopState);

    return () => {
      document.removeEventListener("click", handleClick, true);
      window.removeEventListener("popstate", handlePopState);
      clearTimers();
    };
  }, [clearTimers, startNavigation]);

  const handleRouteReady = useCallback(() => {
    stopNavigation();
  }, [stopNavigation]);

  return (
    <PublicNavigationContext.Provider
      value={{ isLoading, startNavigation, stopNavigation }}
    >
      <Suspense fallback={null}>
        <RouteReadinessObserver onRouteReady={handleRouteReady} />
      </Suspense>
      {children}
      <PublicPageLoader visible={isLoading} />
    </PublicNavigationContext.Provider>
  );
}

export function usePublicNavigation() {
  return useContext(PublicNavigationContext);
}

export function usePublicRouter() {
  const router = useRouter();
  const navigation = usePublicNavigation();

  return {
    ...router,
    push: (href: string, options?: Parameters<typeof router.push>[1]) => {
      navigation?.startNavigation(href);
      router.push(href, options);
    },
    replace: (href: string, options?: Parameters<typeof router.replace>[1]) => {
      navigation?.startNavigation(href);
      router.replace(href, options);
    },
  };
}

export function PublicLink({
  href,
  onClick,
  ...props
}: ComponentProps<typeof Link>) {
  const navigation = usePublicNavigation();

  return (
    <Link
      href={href}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && typeof href === "string") {
          navigation?.startNavigation(href);
        }
      }}
      {...props}
    />
  );
}
