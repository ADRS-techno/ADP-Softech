import Link from "next/link";
import { NotFound404Graphic } from "@/components/public/not-found-404-graphic";
import { routes } from "@/constants/routes";

export default function NotFound() {
  return (
    <main className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-white text-slate-900">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 -top-32 size-96 rounded-full bg-sky-200/35 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -left-28 size-96 rounded-full bg-blue-100/60 blur-3xl"
      />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6 sm:px-10">
        <Link className="flex items-center gap-2.5" href={routes.public.home}>
          <span className="flex size-9 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-xs font-bold tracking-tight text-white">
            ADP
          </span>
          <span className="text-sm font-bold uppercase tracking-[0.18em] text-slate-800">
            Softech
          </span>
        </Link>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
          Error 404
        </span>
      </header>

      <section className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-6 py-8 text-center sm:px-10">
        <div className="w-full max-w-2xl">
          <NotFound404Graphic />
        </div>

        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
          You found the edge of the map.
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-6 text-slate-600 sm:text-base">
          This page does not exist or may have been moved. Use the links below
          to return to ADP Softech.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            className="inline-flex items-center justify-center rounded-xl bg-blue-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800"
            href={routes.public.home}
          >
            Back to Home
          </Link>
          <Link
            className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            href={routes.public.careers}
          >
            Careers
          </Link>
          <Link
            className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            href={routes.public.services}
          >
            Services
          </Link>
          <Link
            className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            href={routes.public.contact}
          >
            Contact
          </Link>
        </div>
      </section>

      <footer className="relative z-10 mx-auto w-full max-w-6xl px-6 py-6 text-center text-xs text-slate-400 sm:px-10">
        ADP Softech · IT Recruitment &amp; Offshore Staffing
      </footer>
    </main>
  );
}
