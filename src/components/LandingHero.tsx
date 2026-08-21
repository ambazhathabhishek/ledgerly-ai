import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { BarChart3, Sparkles, Tags, Wallet } from "lucide-react";
import heroArt from "@/assets/hero-3d.png";
import coinArt from "@/assets/coin-3d.png";
import cardArt from "@/assets/card-3d.png";

const FEATURES = [
  { icon: Sparkles, title: "Plain language", body: "Type it how you'd say it — we do the rest." },
  { icon: Tags, title: "Smart categories", body: "Groceries and dining stay separate, always." },
  { icon: BarChart3, title: "Monthly clarity", body: "Trends, comparisons and honest numbers." },
];

/** Purely decorative marketing header for the tracker page. */
export function LandingHero() {
  const ref = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onMove = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      setTilt({ x, y });
    };
    const onLeave = () => setTilt({ x: 0, y: 0 });
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  const layer = (depth: number) => ({
    transform: `translate3d(${tilt.x * depth}px, ${tilt.y * depth}px, 0)`,
    transition: "transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)",
  });

  return (
    <section
      ref={ref}
      className="relative mb-10 overflow-hidden rounded-[2rem] border border-border/70 bg-card px-6 py-10 shadow-panel sm:px-10 sm:py-14"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 -top-28 size-80 rounded-full bg-primary/10 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-32 right-0 size-80 rounded-full bg-accent/40 blur-3xl"
      />

      <div className="relative grid items-center gap-10 md:grid-cols-[1.05fr_0.95fr]">
        <div className="rise-in">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary/70 px-3 py-1 text-xs font-medium text-muted-foreground">
            <Wallet className="size-3.5" /> QuickCat · AI expense tracking
          </span>
          <h1 className="mt-5 text-4xl font-semibold leading-[1.05] sm:text-5xl">
            Spending, understood
            <span className="block text-primary">the moment you type it.</span>
          </h1>
          <p className="mt-4 max-w-md text-base text-muted-foreground">
            Log an expense in a sentence, confirm the category, and watch your month take shape —
            with deterministic maths and AI only where it helps.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href="#log-expense"
              className="lift rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-glow"
            >
              Log an expense
            </a>
            <Link
              to="/insights"
              className="lift rounded-full border border-border bg-card px-5 py-2.5 text-sm font-medium"
            >
              See monthly insights
            </Link>
          </div>
        </div>

        <div className="relative mx-auto aspect-square w-full max-w-sm">
          <img
            src={heroArt}
            alt="3D illustration of a payment card, receipt, coins and a bar chart"
            width={1024}
            height={1024}
            className="float-slow relative z-10 size-full object-contain drop-shadow-[0_30px_40px_rgba(30,41,80,0.18)]"
            style={layer(18)}
          />
          <img
            src={coinArt}
            alt=""
            aria-hidden
            width={512}
            height={512}
            loading="lazy"
            className="float-slower absolute -left-2 top-6 z-20 w-16 drop-shadow-xl sm:w-20"
            style={{ ...layer(34), ["--float-rot" as string]: "-6deg" }}
          />
          <img
            src={cardArt}
            alt=""
            aria-hidden
            width={512}
            height={512}
            loading="lazy"
            className="float-slow absolute -right-1 bottom-4 z-20 w-24 drop-shadow-xl sm:w-28"
            style={{ ...layer(26), ["--float-rot" as string]: "8deg" }}
          />
        </div>
      </div>

      <div className="relative mt-10 grid gap-3 sm:grid-cols-3">
        {FEATURES.map((f, i) => (
          <div
            key={f.title}
            className="lift rise-in rounded-2xl border border-border/70 bg-secondary/40 p-4"
            style={{ animationDelay: `${120 + i * 90}ms` }}
          >
            <f.icon className="size-4 text-primary" />
            <p className="mt-2 text-sm font-semibold">{f.title}</p>
            <p className="mt-1 text-xs text-muted-foreground">{f.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
