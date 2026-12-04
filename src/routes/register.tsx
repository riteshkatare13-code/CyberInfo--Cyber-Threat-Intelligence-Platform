import { createFileRoute, Link, useRouter, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { Shield, Eye, EyeOff, Lock, Mail, User, MailCheck, ShieldCheck, Cpu, UserCog } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { registerFn } from "../lib/auth";
import { useAuth } from "@/lib/session";
import { cn } from "@/lib/utils";
import { TiltCard } from "@/components/effects/tilt-card";
import { ParticleNetwork } from "@/components/effects/particle-network";

const registerSearchSchema = z.object({
  role: z.enum(["analyst", "user"]).optional(),
});

export const Route = createFileRoute("/register")({
  component: RegisterPage,
  validateSearch: registerSearchSchema,
  head: () => ({
    meta: [
      { title: "Create account — CyberInfo" },
      { name: "description", content: "Create a free CyberInfo account for SOC threat intelligence and incident correlation." },
    ],
  }),
});

function RegisterPage() {
  const router = useRouter();
  const auth = useAuth();
  const { role: roleFromQuery } = useSearch({ from: "/register" });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<"analyst" | "user">(roleFromQuery ?? "user");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  const register = useMutation({
    mutationFn: (vars: { name: string; email: string; password: string; role: "analyst" | "user" }) =>
      registerFn({ data: vars }),
    onSuccess: async (result, vars) => {
      if (result.needsEmailConfirmation) {
        setSubmittedEmail(vars.email);
        return;
      }
      // Email confirmations disabled on this Supabase project — user is already logged in.
      auth.signIn(result.user);
      await router.invalidate();
      router.navigate({ to: "/incidents", replace: true });
    },
    onError: (err: Error) => {
      setError(err.message || "Could not create your account.");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }
    register.mutate({ name, email, password, role });
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-12">
      <div className="pointer-events-none absolute inset-0 cyber-grid-bg" />
      <div className="pointer-events-none absolute inset-0 cyber-ambient-glow" />
      <ParticleNetwork className="pointer-events-none absolute inset-0 opacity-70" color="6,182,212" linkDistance={140} />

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
          {submittedEmail ? (
            <div className="flex flex-col items-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-low/15 text-low">
                <MailCheck className="h-6 w-6" />
              </div>
              <h1 className="mt-6 text-2xl font-semibold tracking-tight text-foreground">Check your email</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                We sent a confirmation link to <span className="font-medium text-foreground">{submittedEmail}</span>.
                Click it to activate your account, then sign in.
              </p>
              <Link
                to="/login"
                className="mt-6 w-full rounded-lg bg-primary px-4 py-2.5 text-center text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90"
              >
                Go to sign in
              </Link>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center">
                <div className="icon-orbit gradient-cyan flex h-12 w-12 items-center justify-center rounded-xl shadow-lg shadow-cyan/20">
                  <Shield className="h-6 w-6 text-primary-foreground" />
                </div>
              </div>
              <h1 className="mt-6 text-center text-2xl font-semibold tracking-tight text-foreground">
                Create your account
              </h1>
              <p className="mt-2 text-center text-sm text-muted-foreground">
                Join CyberInfo — free, no credit card required
              </p>

              <form onSubmit={handleSubmit} className="mt-8 space-y-5">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">I'm registering as</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRole("user")}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-all",
                        role === "user"
                          ? "border-cyan bg-cyan/10 text-cyan shadow-[0_0_0_1px] shadow-cyan/40"
                          : "border-input bg-secondary text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <User className="h-4 w-4" />
                      Standard User
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole("analyst")}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-all",
                        role === "analyst"
                          ? "border-cyan bg-cyan/10 text-cyan shadow-[0_0_0_1px] shadow-cyan/40"
                          : "border-input bg-secondary text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <UserCog className="h-4 w-4" />
                      SOC Analyst
                    </button>
                  </div>
                  <p className="pt-0.5 text-xs text-muted-foreground">
                    {role === "analyst"
                      ? "Full access: manage incidents, correlate threats, manage users."
                      : "View dashboards and report incidents. An analyst can upgrade you later."}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="name" className="text-xs font-medium text-muted-foreground">
                    Full name
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      id="name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-lg border border-input bg-secondary px-10 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
                      placeholder="Jane Doe"
                      required
                    />
                  </div>
                </div>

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
                  <label htmlFor="password" className="text-xs font-medium text-muted-foreground">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-input bg-secondary px-10 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
                      placeholder="At least 8 characters"
                      minLength={8}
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

                <div className="space-y-1.5">
                  <label htmlFor="confirmPassword" className="text-xs font-medium text-muted-foreground">
                    Confirm password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      id="confirmPassword"
                      type={showPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full rounded-lg border border-input bg-secondary px-10 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
                      placeholder="••••••••"
                      minLength={8}
                      required
                    />
                  </div>
                </div>

                {error && (
                  <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={register.isPending}
                  className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90 hover:shadow-lg hover:shadow-cyan/20 disabled:opacity-50"
                >
                  {register.isPending ? "Creating account..." : role === "analyst" ? "Create analyst account" : "Create free account"}
                </button>
              </form>

              <div className="mt-6 text-center text-sm text-muted-foreground">
                Already have an account?{" "}
                <Link to="/login" className="font-medium text-cyan hover:underline">
                  Sign in
                </Link>
              </div>
            </>
          )}
        </div>
      </TiltCard>
    </div>
  );
}
