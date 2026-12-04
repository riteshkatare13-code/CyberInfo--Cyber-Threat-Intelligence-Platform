import { createFileRoute, Link, useRouter, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shield, Eye, EyeOff, Lock, TriangleAlert } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { resetPasswordFn } from "../lib/auth";
import { TiltCard } from "@/components/effects/tilt-card";

export const Route = createFileRoute("/reset-password")({
  component: ResetPasswordPage,
  // The email link looks like /reset-password?token_hash=...&type=recovery
  validateSearch: z.object({
    token_hash: z.string().optional(),
    type: z.string().optional(),
  }),
  head: () => ({
    meta: [
      { title: "Set new password — CyberInfo" },
      { name: "description", content: "Choose a new password for your CyberInfo account." },
    ],
  }),
});

function ResetPasswordPage() {
  const router = useRouter();
  const { token_hash: tokenHash } = useSearch({ from: "/reset-password" });
  // Supabase's default email link puts the token in the URL hash (#access_token=...),
  // which only the browser can see — read it once, then scrub it from the address bar.
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const token = hash.get("access_token");
    const hashError = hash.get("error_description");
    if (token) setAccessToken(token);
    if (hashError) setLinkError(hashError.replace(/\+/g, " "));
    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    setChecked(true);
  }, []);
  const hasToken = !!(tokenHash || accessToken);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = useMutation({
    mutationFn: (vars: { tokenHash?: string; accessToken?: string; password: string }) =>
      resetPasswordFn({ data: vars }),
    onSuccess: () => {
      router.navigate({ to: "/login", search: { reset: "1" }, replace: true });
    },
    onError: (err: Error) => setError(err.message || "Could not reset your password."),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!hasToken) return;
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }
    reset.mutate({
      ...(tokenHash ? { tokenHash } : { accessToken: accessToken! }),
      password,
    });
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-12">
      <div className="pointer-events-none absolute inset-0 cyber-grid-bg" />
      <div className="pointer-events-none absolute inset-0 cyber-ambient-glow" />

      <TiltCard maxTilt={4} className="relative z-10 w-full max-w-md" glare>
        <div className="scan-line" />
        <div className="p-8">
          <div className="flex items-center justify-center">
            <div className="icon-orbit gradient-cyan flex h-12 w-12 items-center justify-center rounded-xl shadow-lg shadow-cyan/20">
              <Shield className="h-6 w-6 text-primary-foreground" />
            </div>
          </div>

          {!checked ? null : !hasToken ? (
            <>
              <h1 className="mt-6 text-center text-2xl font-semibold tracking-tight text-foreground">
                Link not valid
              </h1>
              <div className="mt-5 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                {linkError ?? "This reset link is missing or incomplete."} Please request a new one.
              </div>
              <Link
                to="/forgot-password"
                className="mt-6 block w-full rounded-lg bg-primary px-4 py-2.5 text-center text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Request a new link
              </Link>
            </>
          ) : (
            <>
              <h1 className="mt-6 text-center text-2xl font-semibold tracking-tight text-foreground">
                Set a new password
              </h1>
              <p className="mt-2 text-center text-sm text-muted-foreground">
                Choose a strong password you haven&apos;t used before.
              </p>

              <form onSubmit={handleSubmit} className="mt-8 space-y-5">
                <div className="space-y-1.5">
                  <label htmlFor="password" className="text-xs font-medium text-muted-foreground">
                    New password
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
                      autoComplete="new-password"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="confirm" className="text-xs font-medium text-muted-foreground">
                    Confirm new password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      id="confirm"
                      type={showPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full rounded-lg border border-input bg-secondary px-10 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
                      placeholder="Re-enter password"
                      autoComplete="new-password"
                      required
                    />
                  </div>
                </div>

                {error && (
                  <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {error}{" "}
                    {/expired|invalid/i.test(error) && (
                      <Link to="/forgot-password" className="font-medium underline">
                        Request a new link
                      </Link>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={reset.isPending}
                  className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90 hover:shadow-lg hover:shadow-cyan/20 disabled:opacity-50"
                >
                  {reset.isPending ? "Updating..." : "Update password"}
                </button>
              </form>
            </>
          )}
        </div>
      </TiltCard>
    </div>
  );
}
