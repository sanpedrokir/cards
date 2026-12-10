"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSignIn, useSignUp, useAuth } from "@clerk/nextjs";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";

const inputClass = "input-field";

type Step = "email" | "code" | "password";

// The password form is hidden from the public page for now. It is still
// reachable at /sign-in?password=1 (used for the App Store reviewer's demo
// account). Set this to true to show the link again.
const SHOW_PASSWORD_LINK = true;

export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}

function SignInForm() {
  const { signIn, fetchStatus } = useSignIn();
  const { signUp } = useSignUp();
  const { isSignedIn } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [step, setStep] = useState<Step>(searchParams.get("password") === "1" ? "password" : "email");
  const [email, setEmail] = useState("");
  const [stuckStatus, setStuckStatus] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function finalizeSignIn() {
    await signIn.finalize({
      navigate: ({ decorateUrl }) => {
        const url = decorateUrl("/");
        if (url.startsWith("http")) {
          window.location.href = url;
        } else {
          router.push(url);
        }
      },
    });
  }

  async function finalizeSignUp() {
    await signUp.finalize({
      navigate: ({ decorateUrl }) => {
        const url = decorateUrl("/");
        if (url.startsWith("http")) {
          window.location.href = url;
        } else {
          router.push(url);
        }
      },
    });
  }

  async function handleEmailSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStuckStatus(null);
    setFormError(null);

    const formData = new FormData(e.currentTarget);
    const emailAddress = String(formData.get("email") ?? "").trim();
    setEmail(emailAddress);

    const { error: createError } = await signIn.create({
      identifier: emailAddress,
      signUpIfMissing: true,
    });
    if (createError) {
      setFormError(createError.message || "Something went wrong. Please try again.");
      return;
    }

    const { error: sendError } = await signIn.emailCode.sendCode();
    if (sendError) {
      setFormError(sendError.message || "Couldn't send the code. Please try again.");
      return;
    }

    setStep("code");
  }

  // For accounts that have a password (e.g. the App Store reviewer's demo
  // account). Everyone else signs in with the emailed code.
  async function handlePasswordSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStuckStatus(null);
    setFormError(null);

    const formData = new FormData(e.currentTarget);
    const emailAddress = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    const { error } = await signIn.password({ identifier: emailAddress, password });
    if (error) {
      setFormError(error.message || "Couldn't sign in. Please check your details.");
      return;
    }

    if (signIn.status === "complete") {
      await finalizeSignIn();
    } else {
      setStuckStatus(signIn.status ?? "unknown");
    }
  }

  async function handleTransfer() {
    const { error } = await signUp.create({ transfer: true });
    if (error) {
      setFormError("Something went wrong creating your account. Please try again.");
      return;
    }

    if (signUp.status === "complete") {
      await finalizeSignUp();
    } else {
      setStuckStatus(signUp.status ?? "unknown");
    }
  }

  async function handleCodeSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStuckStatus(null);
    setFormError(null);

    const formData = new FormData(e.currentTarget);
    const code = String(formData.get("code") ?? "");

    const { error } = await signIn.emailCode.verifyCode({ code });

    if (error) {
      if (isClerkAPIResponseError(error) && error.errors[0]?.code === "sign_up_if_missing_transfer") {
        await handleTransfer();
        return;
      }
      setFormError(error.message || "Invalid code. Please try again.");
      return;
    }

    if (signIn.status === "complete") {
      await finalizeSignIn();
    } else {
      setStuckStatus(signIn.status ?? "unknown");
    }
  }

  // If a request hangs (e.g. a blocked bot check on some phones) the button just
  // sits on "Sending…". Say something after 5s (soft) and 20s (firmer); both
  // vanish as soon as the request finishes.
  const [slowLevel, setSlowLevel] = useState<0 | 1 | 2>(0);
  const busy = fetchStatus === "fetching";
  useEffect(() => {
    if (!busy) return;
    const soft = setTimeout(() => setSlowLevel(1), 5_000);
    const firm = setTimeout(() => setSlowLevel(2), 20_000);
    return () => {
      clearTimeout(soft);
      clearTimeout(firm);
      setSlowLevel(0);
    };
  }, [busy]);
  const slowNotice =
    busy && slowLevel > 0 ? (
      <p
        role="status"
        className={`text-sm ${
          slowLevel === 2
            ? "text-rose-600 dark:text-rose-400"
            : "text-slate-500 dark:text-slate-400"
        }`}
      >
        {slowLevel === 2
          ? "This is taking too long. Please check your connection, then refresh the page and try again."
          : "Still working… this is taking a little longer than usual."}
      </p>
    ) : null;

  const alreadySignedIn = signIn.status === "complete" || signUp.status === "complete" || isSignedIn;

  useEffect(() => {
    if (alreadySignedIn) router.replace("/");
  }, [alreadySignedIn, router]);

  if (alreadySignedIn) {
    return null;
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="page-title">Sign in</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Enter your email — we&apos;ll set up your account if you&apos;re new!
      </p>

      <div className="surface mt-6 p-5">
        {step === "email" && (
          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="label-field">
                Email
              </label>
              <input id="email" name="email" type="email" required className={inputClass} />
            </div>

            {formError && (
              <p className="text-sm text-rose-600 dark:text-rose-400">{formError}</p>
            )}

            <div id="clerk-captcha" />

            <button
              type="submit"
              disabled={fetchStatus === "fetching"}
              className="btn-primary w-full"
            >
              {fetchStatus === "fetching" ? "Sending code…" : "Continue"}
            </button>
            {slowNotice}
            <p className="text-center text-xs text-slate-400 dark:text-slate-500">
              By continuing, you agree to our{" "}
              <a href="/privacy" className="underline">
                Privacy Policy
              </a>
              .
            </p>
            {SHOW_PASSWORD_LINK && (
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setStep("password");
                }}
                // Invisible but still tappable (for the App Store reviewer). To show it
                // again, put back: text-slate-400 dark:text-slate-500
                className="w-full select-none text-center text-sm font-medium text-transparent"
              >
                Sign in with a password instead
              </button>
            )}
          </form>
        )}

        {step === "password" && (
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <label htmlFor="pw-email" className="label-field">
                Email
              </label>
              <input id="pw-email" name="email" type="email" required className={inputClass} />
            </div>
            <div>
              <label htmlFor="password" className="label-field">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                className={inputClass}
              />
            </div>

            {stuckStatus && (
              <p className="text-sm text-rose-600 dark:text-rose-400">
                Clerk needs an extra step ({stuckStatus}) that this form
                doesn&apos;t support yet. Please contact the app owner.
              </p>
            )}

            {formError && (
              <p className="text-sm text-rose-600 dark:text-rose-400">{formError}</p>
            )}

            <button
              type="submit"
              disabled={fetchStatus === "fetching"}
              className="btn-primary w-full"
            >
              {fetchStatus === "fetching" ? "Signing in…" : "Sign in"}
            </button>
            {slowNotice}
            <button
              type="button"
              onClick={() => {
                setStuckStatus(null);
                setFormError(null);
                setStep("email");
              }}
              className="w-full text-center text-sm font-medium text-slate-400 dark:text-slate-500"
            >
              Use an emailed code instead
            </button>
          </form>
        )}

        {step === "code" && (
          <form onSubmit={handleCodeSubmit} className="space-y-4">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              We emailed a code to <strong>{email}</strong> — if you don&apos;t
              see it within a few minutes, please check your spam/junk folder.
            </p>
            <div>
              <label htmlFor="code" className="label-field">
                Verification code
              </label>
              <input id="code" name="code" type="text" required className={inputClass} />
            </div>

            {stuckStatus && (
              <p className="text-sm text-rose-600 dark:text-rose-400">
                Clerk needs an extra step ({stuckStatus}) that this form
                doesn&apos;t support yet. Please contact the app owner.
              </p>
            )}

            {formError && (
              <p className="text-sm text-rose-600 dark:text-rose-400">{formError}</p>
            )}

            <button
              type="submit"
              disabled={fetchStatus === "fetching"}
              className="btn-primary w-full"
            >
              {fetchStatus === "fetching" ? "Verifying…" : "Verify"}
            </button>
            {slowNotice}
            <button
              type="button"
              onClick={() => signIn.emailCode.sendCode()}
              className="w-full text-center text-sm font-medium text-slate-500 dark:text-slate-400"
            >
              Resend code
            </button>
            <button
              type="button"
              onClick={() => {
                signIn.reset();
                setStep("email");
                setStuckStatus(null);
                setFormError(null);
              }}
              className="w-full text-center text-sm font-medium text-slate-400 dark:text-slate-500"
            >
              Use a different email
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
