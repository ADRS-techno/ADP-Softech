"use client";

export function FloatingLinkedInTab() {
  return (
    <a
      href="https://www.linkedin.com/company/adp-softech/"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Connect on LinkedIn (opens in a new tab)"
      className="group fixed right-3 top-1/2 z-40 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[oklch(39.8%_0.07_227.392)] text-white shadow-lg transition-all duration-300 ease-out hover:bg-[#07394B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14B8C4] motion-reduce:transition-none sm:right-0 sm:h-auto sm:w-auto sm:rounded-l-full sm:rounded-r-none sm:px-3.5 sm:py-3"
    >
      <svg
        className="h-5 w-5 shrink-0 fill-current"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z" />
      </svg>

      <span className="hidden overflow-hidden whitespace-nowrap text-xs font-semibold tracking-wide transition-all duration-300 ease-out motion-reduce:transition-none sm:inline-block sm:max-w-0 sm:opacity-0 sm:group-hover:max-w-[160px] sm:group-hover:pl-2.5 sm:group-hover:opacity-100 sm:group-focus-visible:max-w-[160px] sm:group-focus-visible:pl-2.5 sm:group-focus-visible:opacity-100">
        Connect on LinkedIn
      </span>
    </a>
  );
}
