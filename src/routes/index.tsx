import { createFileRoute, Link } from "@tanstack/react-router";
import { Target, ShieldCheck, Briefcase, Bell, ArrowRight, ArrowUpRight } from "lucide-react";

export const Route = createFileRoute("/")({
  component: LandingPage,
  head: () => ({
    meta: [
      { title: "CyberInfo — Security Operations, refactored" },
      {
        name: "description",
        content:
          "CyberInfo gives SOC teams a single place to correlate live threat intelligence, manage incidents, and get AI-assisted remediation — mapped to MITRE ATT&CK.",
      },
    ],
  }),
});

const INTEL_SOURCES = ["MITRE ATT&CK", "Abuse.ch", "CVE.org", "Rapid7", "NVD", "OTX", "VirusTotal", "CISA KEV"];

const FEATURES = [
  {
    number: "01",
    icon: Target,
    title: "Live Threat Correlation",
    description: "CISA KEV, CVE, Abuse.ch and more — matched against MITRE ATT&CK tactics in real time.",
  },
  {
    number: "02",
    icon: ShieldCheck,
    title: "Incident Command",
    description: "Create, triage, assign and track severity across the enterprise from a single console.",
  },
  {
    number: "03",
    icon: Briefcase,
    title: "AI Remediation",
    description: "Per-incident recommendations generated from severity, technique and historical context.",
  },
  {
    number: "04",
    icon: Bell,
    title: "Signal, not noise",
    description: "System alerts, feed sync issues and new intel — surfaced only when it matters.",
  },
];

function Logo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center rounded-full bg-[#0b1420] ${className}`}>
      <span className="font-serif-display italic text-cyan" style={{ fontSize: "0.9em" }}>
        C
      </span>
    </div>
  );
}

function LandingPage() {
  return (
    <div className="min-h-screen bg-[#f7f7f2] font-sans text-[#111318] antialiased">
      {/* Nav */}
      <header className="sticky top-0 z-30 border-b border-black/5 bg-[#f7f7f2]/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <Logo />
            <span className="font-serif-display text-lg">
              Cyber<span className="text-cyan">Info</span>
            </span>
          </div>
          <nav className="hidden items-center gap-8 text-sm text-black/70 md:flex">
            <a href="#features" className="hover:text-black">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-black">
              How it works
            </a>
            <a href="#sources" className="hover:text-black">
              Sources
            </a>
          </nav>
          <div className="flex items-center gap-5">
            <Link to="/login" className="hidden text-sm font-medium text-black/80 hover:text-black sm:block">
              Sign in
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-1.5 rounded-full bg-black px-4 py-2 text-sm font-medium text-white transition-transform hover:-translate-y-0.5"
            >
              Get started
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(0,0,0,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.05) 1px, transparent 1px)",
            backgroundSize: "36px 36px",
            maskImage: "radial-gradient(ellipse 70% 60% at 30% 20%, black 30%, transparent 75%)",
          }}
        />
        <div className="relative mx-auto grid max-w-7xl gap-16 px-6 pb-24 pt-20 md:grid-cols-2 md:items-center md:pt-28 lg:px-8">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-white/70 px-3.5 py-1.5 font-mono-label text-xs text-black/60">
              <span className="text-cyan">✦</span>
              Security Operations, refactored
              <span className="blink-cursor text-black/40">_</span>
            </div>

            <h1 className="mt-6 font-serif-display text-5xl leading-[1.08] tracking-tight text-[#111318] sm:text-6xl">
              One console for{" "}
              <em className="italic text-[#111318]/80">threats, incidents</em>
              <br />
              and the answers <span className="text-cyan">between</span>
              <br />
              <span className="text-cyan">them.</span>
            </h1>

            <p className="mt-6 max-w-md text-base leading-relaxed text-black/55">
              CyberInfo gives SOC teams a single place to correlate live threat intelligence, manage incidents, and
              get AI-assisted remediation — mapped to MITRE ATT&CK, tuned to your environment.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-full bg-black px-5 py-3 text-sm font-medium text-white transition-transform hover:-translate-y-0.5"
              >
                Create free account
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center rounded-full border border-black/15 bg-transparent px-5 py-3 text-sm font-medium text-black/80 hover:border-black/30"
              >
                Sign in
              </Link>
              <span className="font-mono-label text-xs text-black/35">No credit card · SSO-ready</span>
            </div>

            <p className="mt-4 text-xs text-black/40">
              Registering on behalf of a security team?{" "}
              <Link to="/register" search={{ role: "analyst" }} className="font-medium text-cyan hover:underline">
                Sign up as a SOC Analyst
              </Link>{" "}
              for full incident, correlation and user-management access.
            </p>
          </div>

          {/* Decorative radar graphic */}
          <div className="relative mx-auto flex h-[420px] w-full max-w-md items-center justify-center">
            <div className="absolute h-[380px] w-[380px] rounded-full border border-cyan/15" />
            <div className="absolute h-[300px] w-[300px] rounded-full border border-cyan/25" />
            <div className="absolute h-[220px] w-[220px] rounded-full border border-black/5 bg-white/40" />
            <div
              className="absolute h-[380px] w-[380px] rounded-full"
              style={{
                background:
                  "conic-gradient(from 200deg, transparent 0deg, oklch(0.62 0.14 210 / 0.25) 40deg, transparent 90deg)",
              }}
            />
            <div className="relative flex h-32 w-32 items-center justify-center rounded-full bg-white shadow-[0_20px_60px_-15px_rgba(0,0,0,0.25)]">
              <span className="font-serif-display text-4xl">C</span>
              <span className="absolute bottom-3 h-2 w-2 rounded-full bg-cyan" />
            </div>

            <div className="absolute left-0 top-6 flex items-center gap-2 rounded-full border border-black/10 bg-white px-3 py-1.5 font-mono-label text-[11px] shadow-sm">
              cve-2026-01142
              <span className="text-critical">· critical</span>
            </div>
            <div className="absolute bottom-16 left-0 rounded-full bg-black px-3 py-1.5 font-mono-label text-[11px] text-white shadow-sm">
              incident #4821 resolved
            </div>
            <div className="absolute bottom-24 right-0 flex items-center gap-2 rounded-full border border-black/10 bg-white px-3 py-1.5 font-mono-label text-[11px] shadow-sm">
              T1566 · phishing
            </div>
            <div className="absolute bottom-0 right-2 font-mono-label text-[11px] tracking-[0.2em] text-black/30">
              CYBERINFO
            </div>
          </div>
        </div>
      </section>

      {/* Stats bar */}
      <section className="border-y border-black/10">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-8 px-6 py-12 sm:grid-cols-3 lg:px-8">
          {[
            ["1.2M", "IOCs correlated / day"],
            ["<4s", "Median triage"],
            ["26", "Intel sources"],
          ].map(([value, label]) => (
            <div key={label}>
              <p className="font-serif-display text-4xl">{value}</p>
              <p className="mt-1 font-mono-label text-xs uppercase tracking-wider text-black/40">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Logos marquee */}
      <section id="sources" className="border-b border-black/10 py-8">
        <div className="mx-auto flex max-w-7xl items-center gap-8 overflow-hidden px-6 lg:px-8">
          <span className="shrink-0 font-mono-label text-xs uppercase tracking-wider text-black/40">
            Ingesting from
          </span>
          <div className="relative flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
            <div className="marquee-track flex w-max items-center gap-16">
              {[...INTEL_SOURCES, ...INTEL_SOURCES].map((name, i) => (
                <span key={`${name}-${i}`} className="font-serif-display text-lg text-black/25 whitespace-nowrap">
                  {name}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-7xl px-6 py-24 lg:px-8">
        <p className="font-mono-label text-xs uppercase tracking-wider text-cyan">/ Features</p>
        <h2 className="mt-3 font-serif-display text-4xl leading-tight sm:text-5xl">
          Everything a SOC actually needs.
          <br />
          <span className="text-black/35">Nothing it doesn&apos;t.</span>
        </h2>

        <div
          id="how-it-works"
          className="mt-12 grid grid-cols-1 divide-y divide-black/10 rounded-2xl border border-black/10 sm:grid-cols-2 sm:divide-x sm:divide-y-0"
        >
          {FEATURES.map((feature, i) => (
            <div key={feature.title} className={i < 2 ? "border-black/10 p-8 sm:border-b" : "p-8"}>
              <div className="flex items-start justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-black text-white">
                  <feature.icon className="h-4.5 w-4.5" />
                </div>
                <span className="font-mono-label text-xs text-black/30">{feature.number}</span>
              </div>
              <h3 className="mt-6 font-serif-display text-xl">{feature.title}</h3>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-black/50">{feature.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-6 pb-24 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-[#0b0d10] p-10 sm:p-14">
          <div className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full bg-cyan/25 blur-3xl" />
          <div className="relative flex flex-col items-start justify-between gap-10 md:flex-row md:items-center">
            <div>
              <p className="font-mono-label text-xs uppercase tracking-wider text-cyan">/ Ready when you are</p>
              <h2 className="mt-3 font-serif-display text-4xl leading-tight text-white sm:text-5xl">
                Bring your SOC into
                <br />
                <em className="italic text-white/50">one calm console.</em>
              </h2>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-white/45">
                Spin up an account in seconds. Bring your feeds, invite your team, and turn noise into decisions.
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-start gap-3 md:items-end">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-full bg-cyan px-5 py-3 text-sm font-medium text-[#0b0d10] transition-transform hover:-translate-y-0.5"
              >
                Start free
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center rounded-full border border-white/15 px-5 py-3 text-sm font-medium text-white/80 hover:border-white/30"
              >
                I already have an account
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-black/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 py-8 text-sm text-black/40 sm:flex-row lg:px-8">
          <div className="flex items-center gap-2.5">
            <Logo className="h-7 w-7" />
            <span className="font-serif-display text-base text-[#111318]">
              Cyber<span className="text-cyan">Info</span>
            </span>
          </div>
          <p className="font-mono-label text-xs text-black/35">© 2026 CyberInfo — Security Operations, refactored.</p>
          <div className="flex items-center gap-6">
            <a href="#" className="hover:text-black/70">
              Privacy
            </a>
            <a href="#" className="hover:text-black/70">
              Security
            </a>
            <a href="#" className="hover:text-black/70">
              Contact
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
