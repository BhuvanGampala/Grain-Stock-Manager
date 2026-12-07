/** Sale list, lot selection, stock validation, and add/edit form behavior. */

import { crops, expenses, lots, sales } from "../db.js";
import {
  costPerQuintal, formatDate, formatDateInput, formatINR,
  remainingStock, todayInputFormat, validateSale
} from "../calculations.js";
import { showLoading, hideLoading, showToast } from "../app.js";
import { getScreenElement, registerScreenModule } from "../screens.js";
import { escapeHtml, requireUserEmail } from "./screen-utils.js";

let saleRows = [];
let lotRows = [];
let cropRows = [];
let expenseRows = [];
let cropFilterId = "";
let editingSaleId = "";

async function initSalesScreen() {
  const section = getScreenElement("sales");
  if (!section) return;
  if (section.dataset.handlersBound !== "true") {
    section.dataset.handlersBound = "true";
    document.getElementById("btn-add-sale")?.addEventListener("click", () => showSaleForm());
    document.getElementById("btn-cancel-sale")?.addEventListener("click", hideSaleForm);
    document.getElementById("btn-cancel-sale-form")?.addEventListener("click", hideSaleForm);
    document.getElementById("form-sale")?.addEventListener("submit", handleSaleSubmit);
    document.getElementById("sales-crop-filter")?.addEventListener("change", event => {
      cropFilterId = event.target.value;
      renderSales();
    });
    document.getElementById("sales-list")?.addEventListener("click", handleListClick);
    ["sale-quantity", "sale-rate", "sale-godown-rent"].forEach(id => {
      document.getElementById(id)?.addEventListener("input", updateSalePreview);
    });
    document.getElementById("sale-lot")?.addEventListener("change", updateSelectedLot);
  }
  await loadSalesData();
}

async function loadSalesData() {
  try {
    [saleRows, lotRows, cropRows, expenseRows] = await Promise.all([
      sales.getAllSales(), lots.getAllLots(),
      crops.getAllCrops(), expenses.getAllExpenses()
    ]);
    populateCropFilter();
    populateBuyerSuggestions();
    populateLotOptions();
    renderSales();
    updateSalePreview();
  } catch (err) {
    console.error("Failed to load sales:", err);
    showToast("Could not load sales. Please try again.");
  }
}

function populateCropFilter() {
  const select = document.getElementById("sales-crop-filter");
  if (!select) return;
  select.innerHTML = '<option value="">All Crops</option>';
  cropRows.forEach(crop => select.add(new Option(crop.name, crop.id)));
  select.value = cropFilterId;
}

function populateBuyerSuggestions() {
  const datalist = document.getElementById("buyer-suggestions");
  if (!datalist) return;
  const names = [...new Set(saleRows.map(sale => sale.buyer_name).filter(Boolean))];
  datalist.innerHTML = names.map(name => `<option value="${escapeHtml(name)}"></option>`).join("");
}

function salesForLot(lotId, excludedId = "") {
  return saleRows.filter(sale => sale.lot_id === lotId && sale.id !== excludedId);
}

function populateLotOptions(selectedId = "") {
  const select = document.getElementById("sale-lot");
  if (!select) return;
  select.innerHTML = '<option value="">Select a purchase lot</option>';
  lotRows.forEach(lot => {
    const crop = cropRows.find(row => row.id === lot.crop_id);
    const existing = salesForLot(lot.id, editingSaleId);
    const available = remainingStock(lot, existing);
    if (available <= 0 && lot.id !== selectedId) return;
    const label = `${crop?.name || "Unknown crop"} · ${lot.seller} · ${available.toFixed(3)} Qtl available`;
    select.add(new Option(label, lot.id));
  });
  select.value = selectedId;
  updateSelectedLot();
}

function showSaleForm(sale = null) {
  const form = document.getElementById("form-sale");
  const panel = document.getElementById("sale-form");
  if (!form || !panel) return;
  form.reset();
  editingSaleId = sale?.id || "";
  document.getElementById("sale-id").value = editingSaleId;
  document.getElementById("sale-buyer").value = sale?.buyer_name || "";
  document.getElementById("sale-date").value = sale ? formatDateInput(sale.sale_date) : todayInputFormat();
  document.getElementById("sale-quantity").value = sale?.quantity_quintals ?? "";
  document.getElementById("sale-rate").value = sale?.rate_per_quintal ?? "";
  document.getElementById("sale-godown-rent").value = sale?.godown_rent_paid ?? 0;
  document.getElementById("sale-notes").value = sale?.notes || "";
  document.getElementById("sale-form-title").textContent = sale ? "Edit Sale" : "Record New Sale";
  document.getElementById("btn-save-sale").textContent = sale ? "Save Changes" : "Save Sale";
  populateLotOptions(sale?.lot_id || "");
  panel.classList.remove("hidden");
  updateSalePreview();
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function hideSaleForm() {
  document.getElementById("sale-form")?.classList.add("hidden");
  document.getElementById("form-sale")?.reset();
  editingSaleId = "";
}

function selectedLot() {
  const id = document.getElementById("sale-lot")?.value;
  return lotRows.find(lot => lot.id === id);
}

function updateSelectedLot() {
  const lot = selectedLot();
  const availableEl = document.getElementById("sale-available-qty");
  if (availableEl) {
    const available = lot ? remainingStock(lot, salesForLot(lot.id, editingSaleId)) : 0;
    availableEl.textContent = available.toFixed(3);
  }
  updateSalePreview();
}

function updateSalePreview() {
  const lot = selectedLot();
  const quantity = Number(document.getElementById("sale-quantity")?.value) || 0;
  const rate = Number(document.getElementById("sale-rate")?.value) || 0;
  const rent = Number(document.getElementById("sale-godown-rent")?.value) || 0;
  const revenue = quantity * rate;
  const cogs = lot ? quantity * costPerQuintal(lot, expenseRows) : 0;
  const values = {
    "sale-calc-revenue": formatINR(revenue),
    "sale-calc-cogs": formatINR(cogs),
    "sale-calc-rent": formatINR(rent),
    "sale-calc-profit": formatINR(revenue - cogs - rent)
  };
  Object.entries(values).forEach(([id, value]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  });
}

async function handleSaleSubmit(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const lotId = String(form.get("lot_id") || "");
  const lot = lotRows.find(row => row.id === lotId);
  const buyer = String(form.get("buyer_name") || "").trim();
  const date = String(form.get("sale_date") || "");
  const quantity = Number(form.get("quantity_quintals"));
  const rate = Number(form.get("rate_per_quintal"));
  const rent = Number(form.get("godown_rent_paid") || 0);
  if (!lot || !buyer || !date || !Number.isFinite(rate) || rate <= 0 || !Number.isFinite(rent) || rent < 0) {
    return showToast("Complete the required sale details with valid amounts");
  }
  const validation = validateSale(lot, salesForLot(lot.id, editingSaleId), quantity);
  if (!validation.valid) return showToast(validation.message);

  let email;
  try { email = await requireUserEmail(); }
  catch (err) { return showToast(err.message); }
  const saleData = {
    lot_id: lotId,
    buyer_name: buyer,
    sale_date: date,
    quantity_quintals: quantity,
    rate_per_quintal: rate,
    godown_rent_paid: rent,
    notes: String(form.get("notes") || "").trim(),
    updated_by: email,
    ...(editingSaleId ? {} : { created_by: email })
  };

  showLoading(editingSaleId ? "Updating sale..." : "Saving sale...");
  try {
    if (editingSaleId) {
      await sales.updateSale(editingSaleId, saleData);
      showToast("Sale updated");
    } else {
      await sales.createSale(saleData);
      showToast("Sale saved");
    }
    hideSaleForm();
    await loadSalesData();
  } catch (err) {
    console.error("Failed to save sale:", err);
    showToast("Could not save sale. Please try again.");
  } finally {
    hideLoading();
  }
}

function handleListClick(event) {
  const button = event.target.closest("button[data-sale-id]");
  if (!button) return;
  const sale = saleRows.find(row => row.id === button.dataset.saleId);
  if (sale && button.dataset.action === "edit") showSaleForm(sale);
  if (sale && button.dataset.action === "delete") deleteSale(sale);
}

async function deleteSale(sale) {
  if (!confirm("Delete this sale? This action will be recorded in history.")) return;
  showLoading("Deleting sale...");
  try {
    await sales.deleteSale(sale.id);
    showToast("Sale deleted");
    await loadSalesData();
  } catch (err) {
    console.error("Failed to delete sale:", err);
    showToast("Could not delete sale");
  } finally {
    hideLoading();
  }
}

function renderSales() {
  const list = document.getElementById("sales-list");
  const empty = document.getElementById("sales-empty");
  if (!list || !empty) return;
  const visible = saleRows.filter(sale => {
    const lot = lotRows.find(row => row.id === sale.lot_id);
    return !cropFilterId || lot?.crop_id === cropFilterId;
  });
  empty.classList.toggle("hidden", visible.length > 0);
  list.innerHTML = visible.map(sale => {
    const lot = lotRows.find(row => row.id === sale.lot_id);
    const crop = cropRows.find(row => row.id === lot?.crop_id);
    const revenue = Number(sale.quantity_quintals) * Number(sale.rate_per_quintal);
    return `
      <article class="card">
        <div class="flex justify-between items-start">
          <div><h3 class="list-item-title">${escapeHtml(sale.buyer_name)}</h3>
            <p class="list-item-meta">${formatDate(sale.sale_date)} · ${escapeHtml(crop?.name || "Unknown crop")} · ${escapeHtml(lot?.seller || "Unknown lot")}</p></div>
          <strong>${formatINR(revenue)}</strong>
        </div>
        <p class="text-sm">${Number(sale.quantity_quintals).toFixed(3)} Qtl × ${formatINR(sale.rate_per_quintal)}/Qtl · Rent ${formatINR(sale.godown_rent_paid)}</p>
        ${sale.notes ? `<p class="text-sm text-muted">${escapeHtml(sale.notes)}</p>` : ""}
        <div class="flex gap-sm mt-sm">
          <button class="btn btn-secondary btn-sm" data-action="edit" data-sale-id="${escapeHtml(sale.id)}">Edit</button>
          <button class="btn btn-danger btn-sm" data-action="delete" data-sale-id="${escapeHtml(sale.id)}">Delete</button>
        </div>
      </article>`;
  }).join("");
}

registerScreenModule("sales", initSalesScreen);
