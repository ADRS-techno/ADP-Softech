"use client";

import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-[#0C4154] bg-[#07394B] text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-14 pb-10">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          {/* Brand & Purpose Column */}
          <div className="lg:col-span-4 flex flex-col justify-between">
            <div>
              {/* White Logo Container */}
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#14B8C4] to-[oklch(39.8%_0.07_227.392)] p-1.5 shadow-sm">
                  <svg
                    viewBox="0 0 32 32"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-full w-full"
                    aria-hidden="true"
                  >
                    <path
                      d="M6 24L16 6L26 24"
                      stroke="white"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M10 18H22"
                      stroke="#14B8C4"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M16 6L20 18H12L16 6Z"
                      fill="#DCEFF5"
                      fillOpacity="0.4"
                    />
                  </svg>
                </div>
                <div>
                  <span className="text-xl font-extrabold tracking-tight text-white block">
                    ADP <span className="text-[#14B8C4]">Softech</span>
                  </span>
                  <span className="text-[10px] font-semibold tracking-wider text-[#DCEFF5]/80 block">
                    Innovate • Hire • Grow
                  </span>
                </div>
              </div>

              <p className="mt-4 text-xs sm:text-sm text-[#DCEFF5]/80 leading-relaxed max-w-xs">
                Connecting Talent. Building Tomorrow. An independent recruitment and offshore
                staffing company specializing in IT and BPO operations.
              </p>
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#14B8C4]">
              Quick Links
            </h3>
            <ul className="mt-4 space-y-2.5 text-xs sm:text-sm">
              <li>
                <Link href="/" className="text-[#DCEFF5]/90 transition hover:text-white">
                  Home
                </Link>
              </li>
              <li>
                <Link href="/about" className="text-[#DCEFF5]/90 transition hover:text-white">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/services" className="text-[#DCEFF5]/90 transition hover:text-white">
                  Services
                </Link>
              </li>
              <li>
                <Link href="/careers" className="text-[#DCEFF5]/90 transition hover:text-white">
                  Careers
                </Link>
              </li>
              <li>
                <Link href="/contact" className="text-[#DCEFF5]/90 transition hover:text-white">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Our Services */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#14B8C4]">
              Our Services
            </h3>
            <ul className="mt-4 space-y-2.5 text-xs sm:text-sm">
              <li>
                <Link href="/services#it-recruitment" className="text-[#DCEFF5]/90 transition hover:text-white">
                  IT Recruitment
                </Link>
              </li>
              <li>
                <Link href="/services#bpo-customer-support" className="text-[#DCEFF5]/90 transition hover:text-white">
                  BPO Recruitment
                </Link>
              </li>
              <li>
                <Link href="/services#contract-staffing" className="text-[#DCEFF5]/90 transition hover:text-white">
                  Contract Staffing
                </Link>
              </li>
              <li>
                <Link href="/services#offshore-staffing" className="text-[#DCEFF5]/90 transition hover:text-white">
                  Offshore Staffing
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Resources */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#14B8C4]">
              Resources
            </h3>
            <ul className="mt-4 space-y-2.5 text-xs sm:text-sm">
              <li>
                <Link href="/about" className="text-[#DCEFF5]/90 transition hover:text-white">
                  Blogs &amp; News
                </Link>
              </li>
              <li>
                <Link href="/careers" className="text-[#DCEFF5]/90 transition hover:text-white">
                  Hiring Guides
                </Link>
              </li>
              <li>
                <Link href="/contact" className="text-[#DCEFF5]/90 transition hover:text-white">
                  FAQs
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 5: Get in Touch */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#14B8C4]">
              Get in Touch
            </h3>
            <ul className="mt-4 space-y-3 text-xs sm:text-sm">
              <li className="flex items-start gap-2 text-[#DCEFF5]/90">
                <svg className="h-4 w-4 text-[#14B8C4] shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                <a href="mailto:hr@adpsoftech.com" className="hover:text-white transition break-all">
                  hr@adpsoftech.com
                </a>
              </li>
              <li className="flex items-start gap-2 text-[#DCEFF5]/90">
                <svg className="h-4 w-4 text-[#14B8C4] shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                </svg>
                <a href="tel:+919244522526" className="hover:text-white transition">
                  +91 92445 22526
                </a>
              </li>
              <li className="flex items-start gap-2 text-[#DCEFF5]/90">
                <svg className="h-4 w-4 text-[#14B8C4] shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <span>India | Global</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Legal Bar */}
        <div className="mt-12 pt-6 border-t border-[#0E495E] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#DCEFF5]/70">
          <p>© 2026 ADP Softech. All Rights Reserved.</p>
          <div className="flex items-center gap-6">
            <Link href="/privacy-policy" className="hover:text-white transition">
              Privacy Policy
            </Link>
            <span className="text-[#0E495E]">|</span>
            <Link href="/terms" className="hover:text-white transition">
              Terms &amp; Conditions
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
