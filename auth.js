/**
 * auth.js — Login, logout, and session handling.
 *
 * Uses Supabase Auth with email/password. One shared account for
 * Dad, Bhuvan, and his brother. No sign-up screen — Bhuvan creates
 * the account in the Supabase dashboard.
 *
 * Session persists in localStorage automatically (handled by supabase.js).
 */

import { supabase } from "./supabase.js";
import { showScreen, showLoading, hideLoading, showToast } from "./app.js";

/**
 * Starts listening for Supabase login/logout state changes.
 * Called once on app startup from app.js.
 */
export async function initAuth() {
  // Listen for auth state changes (login, logout, token refresh)
  supabase.auth.onAuthStateChange((event, session) => {
    console.log("Auth event:", event, session ? "logged in" : "logged out");

    if (event === "SIGNED_IN" && session) {
      // User just logged in
      setLogoutVisibility(true);
      showToast("Welcome back!");
      showScreen("dashboard");
    } else if (event === "SIGNED_OUT") {
      // User logged out
      setLogoutVisibility(false);
      showScreen("login");
    }
    // TOKEN_REFRESHED happens silently in background
  });
}

/**
 * Binds auth controls that currently exist in the page. Call after a screen
 * is injected so the dynamically loaded login form receives its submit handler.
 */
export function bindAuthControls(isLoggedIn = null) {
  const loginForm = document.getElementById("login-form");
  const logoutBtn = document.getElementById("logout-btn");

  if (loginForm && loginForm.dataset.authBound !== "true") {
    loginForm.addEventListener("submit", handleLogin);
    loginForm.dataset.authBound = "true";
  }

  if (logoutBtn && logoutBtn.dataset.authBound !== "true") {
    logoutBtn.addEventListener("click", handleLogout);
    logoutBtn.dataset.authBound = "true";
  }

  if (typeof isLoggedIn === "boolean") setLogoutVisibility(isLoggedIn);
}

/** Shows or hides the header logout button based on the session state. */
function setLogoutVisibility(isLoggedIn) {
  const logoutBtn = document.getElementById("logout-btn");
  if (logoutBtn) logoutBtn.style.display = isLoggedIn ? "inline-flex" : "none";
}

/**
 * Handles the login form submission.
 *
 * @param {Event} event - Form submit event
 */
async function handleLogin(event) {
  event.preventDefault();

  const emailInput = document.getElementById("login-email");
  const passwordInput = document.getElementById("login-password");
  const errorEl = document.getElementById("login-error");

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  // Clear previous error
  if (errorEl) errorEl.classList.add("hidden");

  // Validate
  if (!email || !password) {
    showError("Please enter both email and password.");
    return;
  }

  showLoading("Signing in...");

  try {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      if (error.code === "email_not_confirmed" || /email not confirmed/i.test(error.message)) {
        showError("This account’s email is not confirmed yet. Confirm it in Supabase, then try again.");
      } else if (error.message.includes("Invalid login credentials")) {
        showError("Wrong email or password. Please try again.");
      } else {
        console.error("Supabase sign-in failed:", error);
        showError("Could not sign in. Please check the account settings and try again.");
      }
      return;
    }

    // Success — onAuthStateChange will redirect to dashboard
  } catch (err) {
    console.error("Login error:", err);
    showError("Something went wrong. Please try again.");
  } finally {
    hideLoading();
  }
}

/**
 * Shows an error message on the login form.
 *
 * @param {string} message - Error text to display
 */
function showError(message) {
  const errorEl = document.getElementById("login-error");
  if (errorEl) {
    errorEl.textContent = message;
    errorEl.classList.remove("hidden");
  }
}

/**
 * Handles the logout button click.
 */
async function handleLogout() {
  showLoading("Signing out...");

  try {
    const { error } = await supabase.auth.signOut();
    if (error) {
      showToast("Could not sign out. Try again.");
    }
  } catch (err) {
    console.error("Logout error:", err);
    showToast("Something went wrong.");
  } finally {
    hideLoading();
  }
}

/**
 * Gets the current user's email (for display or created_by fields).
 *
 * @returns {Promise<string|null>} The user's email or null if not logged in
 */
export async function getCurrentUserEmail() {
  const { data: { session } } = await supabase.auth.getSession();
  return session?.user?.email ?? null;
}

/**
 * Checks if a user is currently logged in.
 *
 * @returns {Promise<boolean>} True if logged in
 */
export async function isLoggedIn() {
  const { data: { session } } = await supabase.auth.getSession();
  return !!session;
}
