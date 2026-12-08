/**
 * screens.js — Dynamic screen loader.
 *
 * Fetches screen HTML from the screens/ folder and injects it into
 * the corresponding <section> elements in index.html. Each screen
 * has its own module that initializes when the screen is shown.
 */

import { SCREENS } from "./screen-map.js";

// Cache for loaded screen HTML
const screenCache = new Map();

// Map of screen names to their module initialization functions
const screenModules = new Map();

// Screen behavior modules are loaded only when their screen is first opened.
const screenModuleLoaders = {
  lots: () => import("./screens/lots.js"),
  sales: () => import("./screens/sales.js"),
  expenses: () => import("./screens/expenses.js"),
  crops: () => import("./screens/crops.js"),
  payments: () => import("./screens/payments.js"),
  history: () => import("./screens/history.js"),
  dashboard: () => import("./screens/dashboard.js"),
  more: () => import("./screens/more.js")
};
const screenModulePromises = new Map();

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
    throw new Error(`Unknown screen: ${screenName}`);
  }

  const section = document.getElementById(sectionId);
  if (!section) {
    throw new Error(`Section not found: ${sectionId}`);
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
    throw err;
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
  try {
    const loadModule = screenModuleLoaders[screenName];
    if (loadModule && !screenModules.has(screenName)) {
      if (!screenModulePromises.has(screenName)) {
        screenModulePromises.set(screenName, loadModule());
      }
      await screenModulePromises.get(screenName);
    }

    const initFn = screenModules.get(screenName);
    if (initFn) await initFn();
  } catch (err) {
    console.error(`Error initializing screen ${screenName}:`, err);
    throw err;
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
  return sectionId ? document.getElementById(sectionId) : null;
}
