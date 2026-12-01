import { ContactInquiryForm } from "@/components/public/contact-inquiry-form";

export default function ContactPage() {
  return (
    <main className="min-h-screen bg-[#F1F8FB]">
      <section className="bg-gradient-to-r from-[#07394B] to-[#102D42] text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <p className="text-xs font-bold uppercase tracking-wider text-[#14B8C4]">Get in touch</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">Contact ADP Softech</h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#DCEFF5] sm:text-base">Tell us about your hiring needs or your next career move. Our team will be happy to help.</p>
        </div>
      </section>
      <section className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-5"><div className="rounded-3xl border border-[#DCE8ED] bg-white p-7 shadow-sm"><p className="text-xs font-bold uppercase tracking-wider text-[#0D7A87]">Direct communications</p><h2 className="mt-2 text-xl font-bold text-[#152B38]">Official contact points</h2><dl className="mt-6 space-y-5 text-sm text-[#4F6A78]"><div><dt className="font-semibold text-[#152B38]">Email</dt><dd className="mt-1"><a className="underline" href="mailto:info@adpsoftech.com">info@adpsoftech.com</a></dd></div><div><dt className="font-semibold text-[#152B38]">Phone</dt><dd className="mt-1"><a className="underline" href="tel:+919876543210">+91 98765 43210</a></dd></div><div><dt className="font-semibold text-[#152B38]">Business hours</dt><dd className="mt-1">Monday–Friday, 9:00 AM–6:00 PM IST</dd></div></dl></div></div>
        <div className="rounded-3xl border border-[#DCE8ED] bg-white p-6 shadow-sm sm:p-8 lg:col-span-7"><h2 className="text-xl font-semibold text-slate-950">Send an enquiry</h2><p className="mt-2 text-sm text-slate-600">Share your details and our team will respond as soon as possible.</p><ContactInquiryForm /></div>
      </section>
    </main>
  );
}
