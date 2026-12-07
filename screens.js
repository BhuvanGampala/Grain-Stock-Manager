/**
 * screens.js — Dynamic screen loader.
 *
 * Fetches screen HTML from the screens/ folder and injects it into
 * the corresponding <section> elements in index.html. Each screen
 * has its own module that initializes when the screen is shown.
 */

import { supabase } from "./supabase.js";
import { showScreen, showLoading, hideLoading, showToast, SCREENS } from "./app.js";
import { initAuth, getCurrentUserEmail } from "./auth.js";
import { crops, lots, sales, expenses, payments, helpers } from "./db.js";
import {
  remainingStock,
  validateSale,
  costPerQuintal,
  profitOnSale,
  totalProfit,
  profitByCrop,
  resultStatus,
  storageDays,
  pendingBuyer,
  pendingFarmer,
  formatINR,
  formatDate,
  formatDateInput,
  todayInputFormat,
  saleRevenue,
  lotCostPerQuintal,
  paymentStatusClass,
  profitStatusClass
} from "./calculations.js";

// Cache for loaded screen HTML
const screenCache = new Map();

// Map of screen names to their module initialization functions
const screenModules = new Map();

/**
 * Loads a screen's HTML from the screens/ folder and injects it into the DOM.
 * Returns a promise that resolves when the screen is ready.
 *
 * @param {string} screenName - Name of the screen (key in SCREENS)
 * @returns {Promise<void>}
 */
export async function loadScreen(screenName) {
  const sectionId = SCREENS[screenName];
  if (!sectionId) {
    console.error(`Unknown screen: ${screenName}`);
    return;
  }

  const section = document.getElementById(sectionId);
  if (!section) {
    console.error(`Section not found: ${sectionId}`);
    return;
  }

  // If already loaded, just return
  if (section.dataset.loaded === "true") {
    return;
  }

  // Check cache first
  if (screenCache.has(screenName)) {
    section.innerHTML = screenCache.get(screenName);
    section.dataset.loaded = "true";
    return;
  }

  try {
    // Fetch the screen HTML
    const response = await fetch(`screens/${screenName}.html`);
    if (!response.ok) {
      throw new Error(`Failed to load ${screenName}.html: ${response.status}`);
    }
    const html = await response.text();

    // Cache and inject
    screenCache.set(screenName, html);
    section.innerHTML = html;
    section.dataset.loaded = "true";
  } catch (err) {
    console.error(`Error loading screen ${screenName}:`, err);
    showToast(`Failed to load ${screenName} screen`);
  }
}

/**
 * Initializes a screen by calling its module's init function.
 * This is called when the screen becomes visible.
 *
 * @param {string} screenName - Name of the screen
 * @returns {Promise<void>}
 */
export async function initScreen(screenName) {
  const initFn = screenModules.get(screenName);
  if (initFn) {
    try {
      await initFn();
    } catch (err) {
      console.error(`Error initializing screen ${screenName}:`, err);
      showToast(`Error loading ${screenName}`);
    }
  }
}

/**
 * Registers a screen module's initialization function.
 * Called by each screen module when it loads.
 *
 * @param {string} screenName - Name of the screen
 * @param {Function} initFn - Async function to initialize the screen
 */
export function registerScreenModule(screenName, initFn) {
  screenModules.set(screenName, initFn);
}

/**
 * Preloads all screens (optional, for faster navigation).
 * @returns {Promise<void>}
 */
export async function preloadAllScreens() {
  await Promise.all(Object.keys(SCREENS).map(loadScreen));
}

/**
 * Gets the section element for a screen.
 * @param {string} screenName - Name of the screen
 * @returns {HTMLElement|null}
 */
export function getScreenElement(screenName) {
  const sectionId = SCREENS[screenName];
  return document.getElementById(sectionId);
}