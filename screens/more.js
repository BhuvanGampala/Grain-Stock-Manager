import { supabase } from "../supabase.js";
import { crops, lots, sales, expenses, payments } from "../db.js";
import { showLoading, hideLoading, showToast, showScreen } from "../app.js";
import { getScreenElement, registerScreenModule } from "../screens.js";

async function initMore() {
  const section = getScreenElement("more");
  if (!section) return;
  if (section.dataset.handlersBound !== "true") {
    section.dataset.handlersBound = "true";
    section.querySelectorAll("[data-open-screen]").forEach(button => button.addEventListener("click", () => showScreen(button.dataset.openScreen)));
    document.getElementById("more-logout-btn")?.addEventListener("click", () => document.getElementById("logout-btn")?.click());
    document.getElementById("export-data-btn")?.addEventListener("click", exportLedger);
  }
  const { data } = await supabase.auth.getUser();
  const email = document.getElementById("family-email");
  if (email) email.textContent = data.user?.email || "Shared family account";
}

async function exportLedger() {
  showLoading("Preparing your ledger...");
  try {
    const datasets = await Promise.all([crops.getAllCrops(), lots.getAllLots(), sales.getAllSales(), expenses.getAllExpenses(), payments.getAllPayments()]);
    const names = ["crops", "purchases", "sales", "expenses", "payments"];
    const lines = [];
    datasets.forEach((rows, index) => {
      lines.push(`"${names[index]}"`);
      if (!rows.length) { lines.push("No records"); return; }
      const keys = [...new Set(rows.flatMap(row => Object.keys(row)))];
      lines.push(keys.map(csvCell).join(","));
      rows.forEach(row => lines.push(keys.map(key => csvCell(row[key])).join(",")));
      lines.push("");
    });
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `grain-stock-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("Ledger exported");
  } catch (error) { console.error("Could not export ledger:", error); showToast("Could not export your ledger"); }
  finally { hideLoading(); }
}

function csvCell(value) {
  const text = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

registerScreenModule("more", initMore);
