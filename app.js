/**
 * app.js — Main application router and global wiring.
 *
 * This file controls which screen is visible. The app uses a single
 * index.html with one <section> per screen. Only one screen shows at a time.
 *
 * It also handles:
 * - Checking for an existing Supabase session on load
 * - Global navigation between screens
 * - Showing/hiding loading states
 */

import { supabase } from "./supabase.js";
import { showScreen, initAuth } from "./auth.js";

/**
 * Map of screen names to their section IDs in index.html.
 * Each screen is a <section> element with this ID.
 */
const SCREENS = {
  login: "screen-login",
  dashboard: "screen-dashboard",
  lots: "screen-lots",
  sales: "screen-sales",
  expenses: "screen-expenses",
  crops: "screen-crops",
  payments: "screen-payments",
  history: "screen-history"
};

/**
 * Current screen being displayed.
 * @type {string|null}
 */
let currentScreen = null;

/**
 * Initializes the app on page load.
 * Checks for an existing Supabase session and routes to the right screen.
 */
async function initApp() {
  // Initialize auth (checks session, sets up listeners)
  await initAuth();

  // Get the session after auth initialization
  const { data: { session } } = await supabase.auth.getSession();

  if (session) {
    // User is logged in — show dashboard
    showScreen("dashboard");
  } else {
    // No session — show login
    showScreen("login");
  }

  // Set up navigation click handlers for the bottom nav bar
  setupNavigation();
}

/**
 * Shows a screen by name and hides all others.
 *
 * @param {string} screenName - One of the keys in SCREENS
 */
function showScreen(screenName) {
  const screenId = SCREENS[screenName];
  if (!screenId) {
    console.error(`Unknown screen: ${screenName}`);
    return;
  }

  // Hide all screens
  Object.values(SCREENS).forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  });

  // Show the requested screen
  const screenEl = document.getElementById(screenId);
  if (screenEl) {
    screenEl.classList.remove("hidden");
    currentScreen = screenName;

    // Update nav button active state
    updateActiveNav(screenName);

    // Notify the screen it's now visible (for screens that need to refresh data)
    screenEl.dispatchEvent(new CustomEvent("screen:show", { detail: { screenName } }));
  }
}

/**
 * Sets up click handlers for the bottom navigation buttons.
 * Each button has data-screen="screenName".
 */
function setupNavigation() {
  const navButtons = document.querySelectorAll(".nav-btn[data-screen]");
  navButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      const screen = btn.dataset.screen;
      showScreen(screen);
    });
  });
}

/**
 * Updates the active state on nav buttons.
 *
 * @param {string} activeScreen - The currently shown screen name
 */
function updateActiveNav(activeScreen) {
  document.querySelectorAll(".nav-btn[data-screen]").forEach(btn => {
    if (btn.dataset.screen === activeScreen) {
      btn.classList.add("active");
      btn.setAttribute("aria-current", "page");
    } else {
      btn.classList.remove("active");
      btn.removeAttribute("aria-current");
    }
  });
}

/**
 * Shows a global loading overlay with a message.
 *
 * @param {string} message - Text to show (e.g., "Saving...")
 */
function showLoading(message = "Loading...") {
  const overlay = document.getElementById("loading-overlay");
  const text = document.getElementById("loading-text");
  if (overlay && text) {
    text.textContent = message;
    overlay.classList.remove("hidden");
  }
}

/**
 * Hides the global loading overlay.
 */
function hideLoading() {
  const overlay = document.getElementById("loading-overlay");
  if (overlay) {
    overlay.classList.add("hidden");
  }
}

/**
 * Shows a temporary toast message at the bottom of the screen.
 *
 * @param {string} message - Text to show
 * @param {number} durationMs - How long to show (default 3000ms)
 */
function showToast(message, durationMs = 3000) {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  container.appendChild(toast);

  // Animate in
  requestAnimationFrame(() => toast.classList.add("show"));

  // Remove after duration
  setTimeout(() => {
    toast.classList.remove("show");
    toast.addEventListener("transitionend", () => toast.remove(), { once: true });
  }, durationMs);
}

// Export functions for other modules to use
export { showScreen, showLoading, hideLoading, showToast, SCREENS };

// Initialize the app when the DOM is ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initApp);
} else {
  initApp();
}