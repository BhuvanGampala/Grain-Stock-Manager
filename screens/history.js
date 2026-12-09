import { history } from "../db.js";
import { getScreenElement, registerScreenModule } from "../screens.js";
import { formatDate } from "../calculations.js";
import { escapeHtml } from "./screen-utils.js";
import { showToast } from "../app.js";

const labels = { crops: "Crop", lots: "Purchase", sales: "Sale", expenses: "Expense", payments: "Payment" };
async function initHistory() {
  const list = document.getElementById("history-list");
  const empty = document.getElementById("history-empty");
  const errorState = document.getElementById("history-error");
  if (!list || !empty) return;
  const retry = document.getElementById("history-retry");
  if (retry && retry.dataset.bound !== "true") {
    retry.dataset.bound = "true";
    retry.addEventListener("click", initHistory);
  }
  try {
    const entries = await history.getAllHistory();
    errorState?.classList.add("hidden");
    list.classList.remove("hidden");
    empty.classList.toggle("hidden", entries.length > 0);
    list.innerHTML = entries.map(renderEntry).join("");
  } catch (error) {
    console.error("Failed to load history:", error);
    list.classList.add("hidden");
    empty.classList.add("hidden");
    errorState?.classList.remove("hidden");
    showToast("Could not load history");
  }
}

function renderEntry(entry) {
  const current = entry.new_values || entry.old_values || {};
  const changed = entry.operation === "UPDATE" ? Object.keys(entry.new_values || {}).filter(key => JSON.stringify(entry.new_values?.[key]) !== JSON.stringify(entry.old_values?.[key])) : [];
  const headline = entry.operation === "INSERT" ? `${labels[entry.table_name] || "Record"} added` : entry.operation === "DELETE" ? `${labels[entry.table_name] || "Record"} deleted` : `${labels[entry.table_name] || "Record"} changed`;
  const subject = current.buyer_name || current.seller || current.party_name || current.name || current.type || "Family account";
  const detail = entry.operation === "INSERT" ? [current.crop_id && "Crop selected", current.quantity_quintals && `${current.quantity_quintals} quintals`, current.amount && `₹${current.amount}`, current.rate_per_quintal && `Rate ₹${current.rate_per_quintal}`].filter(Boolean).join(" · ") : changed.length ? changed.map(key => `${key.replaceAll("_", " ")} changed`).join(" · ") : "Record details updated";
  const fullChanges = changed.map(key => `<div class="change-row"><span>${escapeHtml(key.replaceAll("_", " "))}</span><p>${entry.old_values?.[key] == null ? "—" : escapeHtml(JSON.stringify(entry.old_values[key]))} <span aria-hidden="true">→</span> ${entry.new_values?.[key] == null ? "—" : escapeHtml(JSON.stringify(entry.new_values[key]))}</p></div>`).join("");
  const date = new Date(entry.changed_at);
  const time = Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  const dateLabel = `${formatDate(entry.changed_at)}${time ? ` · ${time}` : ""}`;
  return `<article class="ledger-card history-card"><span class="list-item-meta">${escapeHtml(dateLabel)}</span><h3>${escapeHtml(headline)}</h3><strong>${escapeHtml(subject)}</strong><p>${escapeHtml(detail)}</p><span class="list-item-meta">By ${escapeHtml(entry.changed_by || "Family account")}</span>${fullChanges ? `<details><summary>Show change details</summary><div class="change-details">${fullChanges}</div></details>` : `<details><summary>Show change details</summary><div class="change-details"><p>${escapeHtml(JSON.stringify(current, null, 2))}</p></div></details>`}</article>`;
}
registerScreenModule("history", initHistory);
