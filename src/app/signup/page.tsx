"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Orbit, ArrowRight, Loader2, User, Users, Copy, Check, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

type AccountType = "personal" | "team";

export default function SignupPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [accountType, setAccountType] = React.useState<AccountType>("personal");
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [teamName, setTeamName] = React.useState("");
  const [teamSize, setTeamSize] = React.useState("4");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [createdInviteCode, setCreatedInviteCode] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          accountType,
          teamName: accountType === "team" ? teamName.trim() : undefined,
          teamSize: accountType === "team" ? Math.max(1, Math.min(50, Number(teamSize) || 1)) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to create account");
        return;
      }
      if (data.inviteCode) {
        setCreatedInviteCode(data.inviteCode);
        return;
      }
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create account");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[var(--bg-canvas)] orbyte-ambient-bg flex items-center justify-center p-4 overflow-hidden">
      <div className="pointer-events-none absolute inset-0 orbyte-grid-pattern opacity-45" />
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-md space-y-6"
      >
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-lg">
            <Orbit className="h-6 w-6" />
          </div>
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
            <Sparkles className="h-3 w-3" />
            Launch Your Orbit
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Create your <span className="gradient-text">ORBYTE</span> account
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Every Opportunity. One Orbit. Zero Missed Moments.
          </p>
        </div>

        <div className="rounded-2xl glass-panel p-6 shadow-2xl">
          {createdInviteCode ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)]">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Team Account Created
                </h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Share this invitation code with teammates so they can join{" "}
                  <strong className="text-[var(--text-primary)]">{teamName}</strong> from Profile / Settings.
                </p>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2.5">
                <span className="font-mono text-sm font-semibold text-[var(--accent)]">
                  {createdInviteCode}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard.writeText(createdInviteCode);
                    setCopied(true);
                    toast({ title: "Invite code copied", variant: "success" });
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
              <Button
                className="w-full"
                onClick={() => {
                  router.push("/");
                  router.refresh();
                }}
              >
                Continue to Dashboard
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSignup} className="space-y-4">
              {error && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                  {error}
                </div>
              )}

              <div>
                <Label>Account Type</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAccountType("personal")}
                    className={cn(
                      "flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-all cursor-pointer",
                      accountType === "personal"
                        ? "border-[var(--accent-border)] bg-[var(--accent-soft)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-[var(--border-strong)]"
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <User className="h-3.5 w-3.5 text-[var(--accent)]" />
                      Personal Account
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Private individual workspace
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAccountType("team")}
                    className={cn(
                      "flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-all cursor-pointer",
                      accountType === "team"
                        ? "border-[var(--accent-border)] bg-[var(--accent-soft)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-[var(--border-strong)]"
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <Users className="h-3.5 w-3.5 text-[var(--accent)]" />
                      Team Account
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Shared workspace with invites
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <Label htmlFor="fullName">Full Name</Label>
                <Input
                  id="fullName"
                  type="text"
                  required
                  placeholder="Alex Rivera"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>

              {accountType === "team" && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <Label htmlFor="teamName">Team Name *</Label>
                    <Input
                      id="teamName"
                      type="text"
                      required
                      placeholder="e.g., Team Orbyte"
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="teamSize">Team Members</Label>
                    <Input
                      id="teamSize"
                      type="number"
                      min={1}
                      max={50}
                      required
                      value={teamSize}
                      onChange={(e) => setTeamSize(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  placeholder="alex@orbyte.dev"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  minLength={6}
                  placeholder="At least 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating account...
                  </>
                ) : (
                  <>
                    Create account
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>
          )}
        </div>

        <p className="text-center text-xs text-[var(--text-muted)]">
          Already have an account?{" "}
          <Link href="/login" className="text-[var(--accent)] hover:underline font-medium">
            Sign in
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
