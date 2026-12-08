import { crops, lots, sales, expenses, payments } from "../db.js";
import { formatINR, profitByCrop, totalProfit, pendingBuyer, pendingFarmer, profitOnSale } from "../calculations.js";
import { getScreenElement, registerScreenModule } from "../screens.js";
import { escapeHtml } from "./screen-utils.js";

let rows = { crops: [], lots: [], sales: [], expenses: [], payments: [] };
let activeCrop = "";
let chartResizeBound = false;

async function initDashboard() {
  try {
    [rows.crops, rows.lots, rows.sales, rows.expenses, rows.payments] = await Promise.all([
      crops.getAllCrops(), lots.getAllLots(), sales.getAllSales(), expenses.getAllExpenses(), payments.getAllPayments()
    ]);
    renderDashboard();
  } catch (error) {
    console.error("Failed to load dashboard:", error);
    const host = document.getElementById("crop-breakdown-list");
    if (host) host.innerHTML = '<p class="empty-copy">Your ledger could not be loaded. Check your connection and try again.</p>';
  }
  if (!chartResizeBound) {
    window.addEventListener("resize", () => renderChart());
    chartResizeBound = true;
  }
}

function renderDashboard() {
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
  const stock = visibleLots.reduce((sum, lot) => sum + Number(lot.qty_quintals || 0), 0)
    - visibleSales.reduce((sum, sale) => sum + Number(sale.quantity_quintals || 0), 0);
  const invested = visibleLots.reduce((sum, lot) => sum + Number(lot.cost_total || 0), 0)
    + visibleExpenses.filter(expense => expense.lot_id).reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
  const profit = totalProfit(visibleSales, visibleLots, visibleExpenses);
  const generalExpenses = visibleExpenses.filter(expense => !expense.lot_id).reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
  const pendingBuyers = visibleSales.reduce((sum, sale) => sum + pendingBuyer(sale, visiblePayments).pending, 0);
  const owedFarmers = visibleLots.reduce((sum, lot) => sum + pendingFarmer(lot, visiblePayments).pending, 0);
  const set = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
  set("stat-stock", `${Math.max(0, stock).toLocaleString("en-IN", { maximumFractionDigits: 1 })} quintals`);
  set("stat-invested", formatINR(invested));
  set("stat-profit", formatINR(profit.totalProfit));
  set("stat-expenses", formatINR(generalExpenses));
  set("stat-net-profit", formatINR(profit.netProfit));
  set("stat-pending-buyers", formatINR(pendingBuyers));
  set("stat-owed-farmers", formatINR(owedFarmers));
  const subtitle = document.querySelector(".metric-card-primary small");
  if (subtitle) subtitle.textContent = activeCrop ? `Available ${rows.crops.find(crop => crop.id === activeCrop)?.name || "crop"} stock` : `Across ${rows.crops.map(crop => crop.name).join(", ") || "all crops"}`;

  const breakdown = document.getElementById("crop-breakdown-list");
  if (breakdown) {
    const stats = profitByCrop(visibleSales, visibleLots, rows.crops.filter(crop => !activeCrop || crop.id === activeCrop), visibleExpenses);
    breakdown.innerHTML = stats.length ? stats.map(stat => `<article class="crop-stat"><strong>${escapeHtml(stat.cropName)} · ${Math.max(0, stat.stock).toLocaleString("en-IN", { maximumFractionDigits: 1 })} quintals left</strong><p>Invested ${formatINR(stat.invested)} <span>·</span> Sold ${stat.sold.toLocaleString("en-IN", { maximumFractionDigits: 1 })} quintals</p><b class="${stat.profit < 0 ? "negative" : "positive"}">${stat.profit < 0 ? "Loss " : "Profit "}${formatINR(Math.abs(stat.profit))}</b></article>`).join("") : '<p class="empty-copy">Add a crop to start your ledger.</p>';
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
    const purchase = monthLots.reduce((sum, lot) => sum + Number(lot.cost_total || 0), 0);
    const sold = monthSales.reduce((sum, sale) => sum + Number(sale.quantity_quintals || 0) * Number(sale.rate_per_quintal || 0), 0);
    const saleProfit = monthSales.reduce((sum, sale) => { const lot = lotMap.get(sale.lot_id); return sum + (lot ? profitOnSale(sale, lot, rows.expenses) : 0); }, 0);
    return { month: date.toLocaleDateString("en-IN", { month: "short" }), purchase, sold, profit: Math.abs(saleProfit) };
  });
  const max = Math.max(1, ...data.flatMap(d => [d.purchase, d.sold]));
  container.innerHTML = data.map(item => `<div class="chart-month"><div class="chart-bars"><i class="bar purchase-bar" style="height:${Math.max(3, item.purchase / max * 100)}%" title="Purchases ${formatINR(item.purchase)}"></i><i class="bar sales-bar" style="height:${Math.max(3, item.sold / max * 100)}%" title="Sales ${formatINR(item.sold)}"></i><i class="bar profit-bar" style="height:${Math.max(3, item.profit / max * 100)}%" title="Profit ${formatINR(item.profit)}"></i></div><span>${item.month}</span></div>`).join("");
}

registerScreenModule("dashboard", initDashboard);
