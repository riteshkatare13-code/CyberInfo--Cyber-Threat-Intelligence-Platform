import { createFileRoute, useRouter, useSearch, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Shield, Eye, EyeOff, Lock, Mail, ShieldCheck, Cpu, CheckCircle2 } from "lucide-react";
import { z } from "zod";
import { loginFn } from "../lib/auth";
import { useMutation } from "@tanstack/react-query";
import { useAuth } from "@/lib/session";
import { normalizeRole } from "@/lib/roles";
import { TiltCard } from "@/components/effects/tilt-card";


export const Route = createFileRoute("/login")({
  component: LoginPage,
  validateSearch: z.object({
    confirmed: z.union([z.literal("1"), z.undefined()]).optional(),
    reset: z.union([z.literal("1"), z.undefined()]).optional(),
  }),
  head: () => ({
    meta: [
      { title: "Sign in — CyberInfo" },
      { name: "description", content: "Sign in to CyberInfo SOC threat intelligence platform." },
      { property: "og:title", content: "Sign in — CyberInfo" },
      { property: "og:description", content: "Sign in to CyberInfo SOC threat intelligence platform." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function LoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const { confirmed, reset } = useSearch({ from: "/login" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const login = useMutation({
    mutationFn: (vars: { email: string; password: string }) => loginFn({ data: vars }),
    onSuccess: async ({ user }) => {
      auth.signIn(user);
      await router.invalidate();
      router.navigate({
        to: normalizeRole(user.role) === "analyst" ? "/dashboard" : "/incidents",
        replace: true,
      });
    },

    onError: (err: Error) => {
      setError(err.message || "Invalid credentials.");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    login.mutate({ email, password });
  };


  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-12">
      {/* Soft light backdrop */}
      <div className="pointer-events-none absolute inset-0 cyber-grid-bg" />
      <div className="pointer-events-none absolute inset-0 cyber-ambient-glow" />

      {/* Floating status chips for atmosphere */}
      <div className="pointer-events-none absolute left-[8%] top-[18%] hidden float-slow items-center gap-2 rounded-full border border-cyan/20 bg-card/60 px-3 py-1.5 text-xs text-cyan/80 backdrop-blur-md lg:flex">
        <ShieldCheck className="h-3.5 w-3.5" />
        Threat feeds synced
      </div>
      <div
        className="pointer-events-none absolute bottom-[20%] right-[10%] hidden float-slow items-center gap-2 rounded-full border border-info/20 bg-card/60 px-3 py-1.5 text-xs text-info/80 backdrop-blur-md lg:flex"
        style={{ animationDelay: "1.2s" }}
      >
        <Cpu className="h-3.5 w-3.5" />
        AI correlation engine active
      </div>

      <TiltCard maxTilt={4} className="relative z-10 w-full max-w-md" glare>
        <div className="scan-line" />
        <div className="p-8">
        <div className="flex items-center justify-center">
          <div className="icon-orbit gradient-cyan flex h-12 w-12 items-center justify-center rounded-xl shadow-lg shadow-cyan/20">
            <Shield className="h-6 w-6 text-primary-foreground" />
          </div>
        </div>
        <h1 className="mt-6 text-center text-2xl font-semibold tracking-tight text-foreground">
          Sign in to CyberInfo
        </h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          SOC threat intelligence & incident correlation
        </p>

        {confirmed === "1" && (
          <div className="mt-5 flex items-center gap-2 rounded-lg border border-low/30 bg-low/10 px-3 py-2 text-sm text-low">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Email confirmed — you can sign in now.
          </div>
        )}

        {reset === "1" && (
          <div className="mt-5 flex items-center gap-2 rounded-lg border border-low/30 bg-low/10 px-3 py-2 text-sm text-low">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Password updated — sign in with your new password.
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-xs font-medium text-muted-foreground">
              Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-input bg-secondary px-10 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
                placeholder="name@company.com"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="text-xs font-medium text-muted-foreground">
                Password
              </label>
              <Link to="/forgot-password" className="text-xs font-medium text-cyan hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-input bg-secondary px-10 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
                placeholder="••••••••"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={login.isPending}
            className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90 hover:shadow-lg hover:shadow-cyan/20 disabled:opacity-50"
          >
            {login.isPending ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div className="mt-6 text-center text-sm text-muted-foreground">
          Don&apos;t have an account?{" "}
          <Link to="/register" className="font-medium text-cyan hover:underline">
            Create one
          </Link>
        </div>
        </div>
      </TiltCard>
    </div>
  );
}
