import { supabase } from "../supabase.js";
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
    const tables = [
      ["crops", "crops"], ["purchases", "lots"], ["sales", "sales"],
      ["expenses", "expenses"], ["payments", "payments"], ["history", "history"]
    ];
    const datasets = await Promise.all(tables.map(([, table]) => fetchAllRows(table)));
    const lines = [];
    datasets.forEach((rows, index) => {
      lines.push(csvCell(tables[index][0]));
      if (!rows.length) { lines.push(csvCell("No records")); lines.push(""); return; }
      const keys = [...new Set(rows.flatMap(row => Object.keys(row)))];
      lines.push(keys.map(csvCell).join(","));
      rows.forEach(row => lines.push(keys.map(key => csvCell(row[key])).join(",")));
      lines.push("");
    });
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const now = new Date();
    const localDate = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
    link.download = `grain-stock-ledger-${localDate}.csv`;
    link.style.display = "none";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Ledger exported");
  } catch (error) { console.error("Could not export ledger:", error); showToast("Could not export your ledger"); }
  finally { hideLoading(); }
}

/** Read a whole table in ordered pages so exports are not capped at 1,000 rows. */
async function fetchAllRows(tableName) {
  const pageSize = 1000;
  const rows = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase.from(tableName)
      .select("*")
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

function csvCell(value) {
  let text = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  // Prevent spreadsheet programs from evaluating user-entered values as formulas.
  const numericValue = /^-?\d+(\.\d+)?$/.test(text);
  if (!numericValue && /^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

registerScreenModule("more", initMore);
