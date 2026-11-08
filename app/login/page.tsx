
"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    console.log("LOGIN FORM SUBMITTED");

    setError("");
    setLoading(true);

    try {
      // Step 1: Authenticate with Supabase.
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError) {
        console.error(
          "SUPABASE LOGIN ERROR:",
          loginError.message
        );

        setError(`Login failed: ${loginError.message}`);
        return;
      }

      console.log("SUPABASE LOGIN SUCCESS");

      // Step 2: Verify administrator access.
      const { data: isAdmin, error: adminError } =
        await supabase.rpc("is_admin");

      if (adminError) {
        console.error(
          "ADMIN CHECK ERROR:",
          adminError.message
        );

        setError(
          `Administrator verification failed: ${adminError.message}`
        );

        return;
      }

      if (isAdmin !== true) {
        console.error("ADMIN ACCESS NOT CONFIRMED");

        await supabase.auth.signOut();

        setError(
          "Your login succeeded, but administrator access was not confirmed."
        );

        return;
      }

      console.log("ADMIN VERIFIED — REDIRECTING");

      // Step 3: Open the dashboard.
      router.replace("/");
      router.refresh();
    } catch (err) {
      console.error("LOGIN EXCEPTION:", err);

      setError(
        err instanceof Error
          ? `Unable to complete login: ${err.message}`
          : "An unexpected error occurred. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <form
        className="login-card"
        method="post"
        onSubmit={handleLogin}
      >
        <h1>Wi-Fi Billing</h1>

        <p>Administrator Login</p>

        <label htmlFor="email">
          Email address
        </label>

        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="Enter your email"
          value={email}
          onChange={(event) =>
            setEmail(event.target.value)
          }
          required
          disabled={loading}
        />

        <label htmlFor="password">
          Password
        </label>

        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(event) =>
            setPassword(event.target.value)
          }
          required
          disabled={loading}
        />

        {error && (
          <p
            className="login-error"
            role="alert"
          >
            {error}
          </p>
        )}

       <button
  type="submit"
  disabled={loading}
  onClick={() => console.log("SIGN IN BUTTON CLICKED")}
>
  {loading ? "Signing in..." : "Sign In"}
</button>
      </form>
    </main>
  );
}
