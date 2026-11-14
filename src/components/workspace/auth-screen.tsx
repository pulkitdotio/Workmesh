"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  EnvelopeSimpleIcon,
  EyeIcon,
  EyeSlashIcon,
  ArrowRightIcon,
  StackSimpleIcon,
} from "@phosphor-icons/react";
import { browserAuth, authMessage, safeReturnTo } from "@/frontend/auth/client";
import { api } from "@/frontend/api/client";
import { ClientError } from "@/frontend/api/errors";
import { useAction } from "@/frontend/hooks";
import {
  Button,
  ErrorNotice,
  Field,
  IconButton,
  LinkButton,
  Loading,
  TextField,
} from "./ui";

export function AuthScreen({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const destination = safeReturnTo(params.get("next"));
  const expired = params.get("reason") === "session-expired";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  useEffect(() => {
    let active = true;
    if (expired) return;
    async function check() {
      try {
        const session = await browserAuth().auth.getSession();
        if (session.data.session) {
          await api.me();
          if (active) setHasSession(true);
        }
      } catch {
        /* The form remains usable when a stored session is unavailable. */
      }
    }
    void check();
    return () => {
      active = false;
    };
  }, [expired]);

  const submit = useAction(
    async () => {
      const auth = browserAuth().auth;
      const response =
        mode === "signup"
          ? await auth.signUp({
              email: email.trim(),
              password,
              options: {
                emailRedirectTo: `${window.location.origin}/auth/callback`,
              },
            })
          : await auth.signInWithPassword({ email: email.trim(), password });
      if (response.error)
        throw new ClientError(
          response.error.code ?? "AUTH_ERROR",
          authMessage(response.error.code),
          response.error.status ?? 0,
        );
      if (!response.data.session) return "confirm" as const;
      await api.me();
      return "signed-in" as const;
    },
    (result) => {
      setPassword("");
      if (result === "confirm") {
        router.replace("/check-email");
      } else {
        // Cross the verified auth boundary with fresh layout/session state.
        // A cached or interrupted client transition must not require a refresh.
        setRedirecting(true);
        window.location.replace(destination);
      }
    },
  );

  return (
    <div className="aw-auth-card">
      <div className="aw-auth-mark" aria-hidden="true">
        <StackSimpleIcon size={24} weight="bold" />
      </div>
      <h1>
        {mode === "login" ? "Sign in to AI Work OS" : "Create your account"}
      </h1>
      <p className="aw-auth-intro">
        {mode === "login"
          ? "Enter your email and password to continue."
          : "Start a workspace or join your team with an invitation."}
      </p>
      {hasSession && !expired && (
        <div className="aw-info aw-stack">
          <p>
            You’re already signed in. Continue to your workspace, or use the
            form below for another account.
          </p>
          <a className="aw-button aw-button-secondary" href={destination}>
            Continue to workspace
            <ArrowRightIcon size={18} aria-hidden="true" />
          </a>
        </div>
      )}
      {expired && (
        <div className="aw-info">
          Sign in again to continue. Your previous action was not retried.
        </div>
      )}
      <form
        className="aw-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit.run();
        }}
      >
        <TextField
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          maxLength={254}
          autoCapitalize="none"
          spellCheck={false}
        />
        <Field
          label="Password"
          hint={mode === "signup" ? "Use at least 8 characters." : undefined}
        >
          {(id, description) => (
            <div className="aw-password">
              <input
                id={id}
                className="aw-input"
                aria-describedby={description}
                name="password"
                type={visible ? "text" : "password"}
                autoComplete={
                  mode === "signup" ? "new-password" : "current-password"
                }
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={mode === "signup" ? 8 : undefined}
                maxLength={128}
              />
              <IconButton
                aria-label={visible ? "Hide password" : "Show password"}
                aria-pressed={visible}
                onClick={() => setVisible(!visible)}
              >
                {visible ? (
                  <EyeSlashIcon size={20} aria-hidden="true" />
                ) : (
                  <EyeIcon size={20} aria-hidden="true" />
                )}
              </IconButton>
            </div>
          )}
        </Field>
        <ErrorNotice error={submit.error} compact />
        <Button
          type="submit"
          pending={submit.pending || redirecting}
          className="aw-button-block"
        >
          {redirecting
            ? "Opening workspace…"
            : submit.pending
              ? mode === "login"
                ? "Signing in"
                : "Creating account"
              : mode === "login"
                ? "Sign in"
                : "Create account"}
          <ArrowRightIcon size={18} aria-hidden="true" />
        </Button>
      </form>
      <p className="aw-auth-bottom">
        {mode === "login" ? "New to AI Work OS?" : "Already have an account?"}
        <Link href={mode === "login" ? "/signup" : "/login"}>
          {mode === "login" ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </div>
  );
}

export function EmailConfirmation() {
  return (
    <div className="aw-auth-card aw-stack">
      <EnvelopeSimpleIcon size={32} aria-hidden="true" />
      <div>
        <h1>Check your email</h1>
        <p className="aw-auth-intro">
          Open the confirmation link in the same browser you used to sign up.
          Your workspace will be ready to choose after confirmation.
        </p>
      </div>
      <div className="aw-info">
        Check your spam folder if the email has not arrived. If the link has
        expired, return to sign-up to request a new confirmation.
      </div>
      <LinkButton href="/login" variant="primary">
        Return to sign in
      </LinkButton>
    </div>
  );
}

let verification: Promise<void> | undefined;
function verifyCallback() {
  return (verification ??= (async () => {
    // The official PKCE client consumes the one-use callback code, never our API.
    const result = await browserAuth().auth.getSession();
    if (result.error || !result.data.session)
      throw new ClientError(
        "CONFIRMATION_UNAVAILABLE",
        "The confirmation could not be completed. Open the link in the same browser used to sign up, or request a new confirmation.",
      );
    await api.me();
  })());
}

export function AuthCallback() {
  const router = useRouter();
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let active = true;
    void verifyCallback()
      .then(() => {
        if (active) {
          window.history.replaceState(null, "", "/auth/callback");
          router.replace("/app");
        }
      })
      .catch((failure: unknown) => {
        if (active) {
          window.history.replaceState(null, "", "/auth/callback");
          setError(failure);
        }
      });
    return () => {
      active = false;
    };
  }, [router]);
  return (
    <div className="aw-auth-card">
      <h1>
        {error ? "Confirmation needs attention" : "Confirming your account"}
      </h1>
      {error ? (
        <div className="aw-stack">
          <ErrorNotice error={error} />
          <LinkButton href="/login">Return to sign in</LinkButton>
        </div>
      ) : (
        <Loading label="Verifying your confirmation" />
      )}
    </div>
  );
}
