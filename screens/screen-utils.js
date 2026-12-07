/** Small helpers shared by screen behavior modules. */

import { getCurrentUserEmail } from "../auth.js";

/** Escape user-provided text before placing it into generated HTML. */
export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

/** Return the active account email required by the audit columns. */
export async function requireUserEmail() {
  const email = await getCurrentUserEmail();
  if (!email) throw new Error("Please sign in again before saving.");
  return email;
}
