import { crops, lots, sales, expenses, payments } from "../db.js";
import { formatINR, ledgerCalculations, pendingBuyer, pendingFarmer, profitOnSale, purchaseCost, saleRevenue } from "../calculations.js";
import { getScreenElement, registerScreenModule } from "../screens.js";
import { escapeHtml } from "./screen-utils.js";

let rows = { crops: [], lots: [], sales: [], expenses: [], payments: [] };
let activeCrop = "";
let chartResizeBound = false;

async function initDashboard() {
  const retry = document.getElementById("dashboard-retry");
  if (retry && retry.dataset.bound !== "true") {
    retry.dataset.bound = "true";
    retry.addEventListener("click", initDashboard);
  }
  try {
    [rows.crops, rows.lots, rows.sales, rows.expenses, rows.payments] = await Promise.all([
      crops.getAllCrops(), lots.getAllLots(), sales.getAllSales(), expenses.getAllExpenses(), payments.getAllPayments()
    ]);
    renderDashboard();
  } catch (error) {
    console.error("Failed to load dashboard:", error);
    document.getElementById("dashboard-error")?.classList.remove("hidden");
    document.querySelector(".dashboard-summary")?.classList.add("hidden");
    document.querySelector(".dashboard-lower")?.classList.add("hidden");
  }
  if (!chartResizeBound) {
    window.addEventListener("resize", () => renderChart());
    chartResizeBound = true;
  }
}

function renderDashboard() {
  document.getElementById("dashboard-error")?.classList.add("hidden");
  document.querySelector(".dashboard-summary")?.classList.remove("hidden");
  document.querySelector(".dashboard-lower")?.classList.remove("hidden");
  const filters = document.getElementById("dashboard-crop-filters");
  if (!filters) return;
  const items = [{ id: "", name: "All" }, ...rows.crops.map(crop => ({ id: crop.id, name: crop.name }))];
  filters.innerHTML = items.map(item => `<button type="button" class="filter-chip ${activeCrop === item.id ? "selected" : ""}" data-crop="${escapeHtml(item.id)}" aria-pressed="${activeCrop === item.id}">${escapeHtml(item.name)}</button>`).join("");
  filters.onclick = event => {
    const button = event.target.closest("[data-crop]");
    if (!button) return;
    activeCrop = button.dataset.crop;
    renderDashboard();
  };

  const visibleLots = rows.lots.filter(lot => !activeCrop || lot.crop_id === activeCrop);
  const lotIds = new Set(visibleLots.map(lot => lot.id));
  const visibleSales = rows.sales.filter(sale => lotIds.has(sale.lot_id));
  const visibleExpenses = rows.expenses.filter(expense => !expense.lot_id || lotIds.has(expense.lot_id));
  const visiblePayments = rows.payments.filter(payment => payment.direction === "received"
    ? visibleSales.some(sale => sale.id === payment.link_id)
    : visibleLots.some(lot => lot.id === payment.link_id));
  const calculations = ledgerCalculations(rows.crops.filter(crop => !activeCrop || crop.id === activeCrop), visibleLots, visibleSales, visibleExpenses);
  const totals = calculations.total;
  const pendingBuyers = visibleSales.reduce((sum, sale) => sum + pendingBuyer(sale, visiblePayments).pending, 0);
  const owedFarmers = visibleLots.reduce((sum, lot) => sum + pendingFarmer(lot, visiblePayments).pending, 0);
  const set = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
  set("stat-stock", `${totals.stock.toLocaleString("en-IN", { maximumFractionDigits: 1 })} quintals`);
  set("stat-invested", formatINR(totals.invested));
  set("stat-cost-per-quintal", `${formatINR(totals.costPerQuintal)}/Qtl`);
  set("stat-profit", formatINR(totals.profit));
  set("stat-expenses", formatINR(calculations.generalExpenses));
  set("stat-net-profit", formatINR(totals.netProfit));
  set("stat-pending-buyers", formatINR(pendingBuyers));
  set("stat-owed-farmers", formatINR(owedFarmers));
  const profitValue = document.getElementById("stat-profit");
  const netProfitValue = document.getElementById("stat-net-profit");
  profitValue?.classList.toggle("negative", totals.profit < 0);
  profitValue?.classList.toggle("positive", totals.profit >= 0);
  netProfitValue?.classList.toggle("negative", totals.netProfit < 0);
  netProfitValue?.classList.toggle("positive", totals.netProfit >= 0);
  set("stat-profit-label", totals.profit < 0 ? "Loss so far" : "Profit so far");
  set("stat-net-profit-label", totals.netProfit < 0 ? "Net loss" : "Net profit");
  const subtitle = document.querySelector(".metric-card-primary small");
  if (subtitle) subtitle.textContent = activeCrop ? `Available ${rows.crops.find(crop => crop.id === activeCrop)?.name || "crop"} stock` : `Across ${rows.crops.map(crop => crop.name).join(", ") || "all crops"}`;

  const breakdown = document.getElementById("crop-breakdown-list");
  if (breakdown) {
    const stats = calculations.crops;
    breakdown.innerHTML = stats.length ? stats.map(stat => `<article class="crop-stat"><strong>${escapeHtml(stat.cropName)} · ${stat.stock.toLocaleString("en-IN", { maximumFractionDigits: 1 })} quintals left</strong><p>Invested ${formatINR(stat.invested)} <span>·</span> Cost ${formatINR(stat.costPerQuintal)}/Qtl <span>·</span> Sold ${stat.sold.toLocaleString("en-IN", { maximumFractionDigits: 1 })} quintals</p><b class="${stat.profit < 0 ? "negative" : "positive"}">${stat.profit < 0 ? "Loss " : "Profit "}${formatINR(Math.abs(stat.profit))}</b></article>`).join("") : '<p class="empty-copy">Add a crop to start your ledger.</p>';
  }
  renderChart(visibleLots, visibleSales);
}

function renderChart(visibleLots = rows.lots.filter(lot => !activeCrop || lot.crop_id === activeCrop), visibleSales = rows.sales.filter(sale => !activeCrop || rows.lots.find(lot => lot.id === sale.lot_id)?.crop_id === activeCrop)) {
  const container = document.getElementById("dashboard-chart");
  if (!container) return;
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, index) => new Date(now.getFullYear(), now.getMonth() - 5 + index, 1));
  const lotMap = new Map(visibleLots.map(lot => [lot.id, lot]));
  const data = months.map(date => {
    const inMonth = value => { const d = new Date(`${value}T00:00:00`); return d.getFullYear() === date.getFullYear() && d.getMonth() === date.getMonth(); };
    const monthLots = visibleLots.filter(lot => inMonth(lot.purchase_date));
    const monthSales = visibleSales.filter(sale => inMonth(sale.sale_date));
    const purchase = monthLots.reduce((sum, lot) => sum + purchaseCost(lot), 0);
    const sold = monthSales.reduce((sum, sale) => sum + saleRevenue(sale), 0);
    const saleProfit = monthSales.reduce((sum, sale) => { const lot = lotMap.get(sale.lot_id); return sum + (lot ? profitOnSale(sale, lot, rows.expenses) : 0); }, 0);
    return { month: date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }), purchase, sold, profit: saleProfit };
  });
  const max = Math.max(1, ...data.flatMap(item => [item.purchase, item.sold, Math.abs(item.profit)]));
  const barHeight = value => value === 0 ? 0 : Math.max(3, Math.abs(value) / max * 100);
  container.innerHTML = data.map(item => {
    const outcome = item.profit < 0 ? "Loss" : "Profit";
    const summary = `${item.month}: purchases ${formatINR(item.purchase)}, sales ${formatINR(item.sold)}, ${outcome.toLowerCase()} ${formatINR(Math.abs(item.profit))}`;
    const bar = (className, value, label) => `<span class="bar ${className}${value === 0 ? " bar-empty" : ""}" style="height:${barHeight(value)}%" title="${label} ${formatINR(Math.abs(value))}" aria-hidden="true"></span>`;
    return `<div class="chart-month" role="group" aria-label="${summary}"><div class="chart-bars" aria-hidden="true">${bar("purchase-bar", item.purchase, "Purchases")}${bar("sales-bar", item.sold, "Sales")}${bar(`profit-bar${item.profit < 0 ? " loss" : ""}`, item.profit, outcome)}</div><span>${item.month}</span></div>`;
  }).join("");
}

registerScreenModule("dashboard", initDashboard);
