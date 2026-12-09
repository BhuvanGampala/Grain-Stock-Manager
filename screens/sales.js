/** Sale list, lot selection, stock validation, and add/edit form behavior. */

import { crops, expenses, lots, sales } from "../db.js";
import { supabase } from "../supabase.js";
import {
  formatDate, formatDateInput, formatINR, saleCalculation,
  remainingStock, todayInputFormat, validateSale, resultStatus, profitStatusClass
} from "../calculations.js";
import { showLoading, hideLoading, showToast } from "../app.js";
import { getScreenElement, registerScreenModule } from "../screens.js";
import { escapeHtml, requireUserEmail } from "./screen-utils.js";
import { resizeReceiptImage } from "./receipt-image.js";

let saleRows = [];
let lotRows = [];
let cropRows = [];
let expenseRows = [];
let cropFilterId = "";
let editingSaleId = "";
let currentReceiptPath = "";
let receiptPreviewUrl = "";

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
    document.getElementById("sale-receipt")?.addEventListener("change", showReceiptPreview);
    document.getElementById("btn-clear-receipt")?.addEventListener("click", clearReceiptPreview);
    document.querySelector(".image-modal-close")?.addEventListener("click", closeReceiptViewer);
    document.getElementById("image-modal")?.addEventListener("click", event => { if (event.target.id === "image-modal") closeReceiptViewer(); });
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
  const chips = document.getElementById("sales-filter-chips");
  if (chips) {
    chips.innerHTML = [{ id: "", name: "All" }, ...cropRows.map(crop => ({ id: crop.id, name: crop.name }))]
      .map(crop => `<button type="button" class="filter-chip ${cropFilterId === crop.id ? "selected" : ""}" data-crop-filter="${escapeHtml(crop.id)}" aria-pressed="${cropFilterId === crop.id}">${escapeHtml(crop.name)}</button>`).join("");
    if (!chips.dataset.bound) {
      chips.dataset.bound = "true";
      chips.addEventListener("click", event => {
        const button = event.target.closest("[data-crop-filter]");
        if (!button) return;
        select.value = button.dataset.cropFilter;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        chips.querySelectorAll(".filter-chip").forEach(chip => chip.classList.toggle("selected", chip === button));
      });
    }
  }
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
  currentReceiptPath = sale?.receipt_image_path || "";
  clearReceiptPreview();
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
  currentReceiptPath = "";
  clearReceiptPreview();
}

function showReceiptPreview(event) {
  const file = event.target.files?.[0];
  if (receiptPreviewUrl) URL.revokeObjectURL(receiptPreviewUrl);
  receiptPreviewUrl = "";
  document.getElementById("sale-receipt-preview")?.classList.add("hidden");
  if (!file) return;
  if (file.type !== "image/jpeg") { event.target.value = ""; return showToast("Choose a JPEG image for the receipt"); }
  if (file.size > 25 * 1024 * 1024) { event.target.value = ""; return showToast("Choose a receipt photo smaller than 25 MB"); }
  receiptPreviewUrl = URL.createObjectURL(file);
  document.getElementById("sale-receipt-img").src = receiptPreviewUrl;
  document.getElementById("sale-receipt-preview")?.classList.remove("hidden");
}

function clearReceiptPreview() {
  if (receiptPreviewUrl) URL.revokeObjectURL(receiptPreviewUrl);
  receiptPreviewUrl = "";
  const input = document.getElementById("sale-receipt");
  if (input) input.value = "";
  document.getElementById("sale-receipt-img")?.removeAttribute("src");
  document.getElementById("sale-receipt-preview")?.classList.add("hidden");
}

async function openReceiptViewer(path) {
  const { data, error } = await supabase.storage.from("receipts").createSignedUrl(path, 600);
  if (error || !data?.signedUrl) return showToast("Could not open this receipt photo");
  document.getElementById("image-modal-img").src = data.signedUrl;
  document.getElementById("image-modal")?.classList.add("show");
}

function closeReceiptViewer() {
  document.getElementById("image-modal")?.classList.remove("show");
  const image = document.getElementById("image-modal-img");
  if (image) image.src = "";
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
  const calculated = saleCalculation({ quantity_quintals: quantity, rate_per_quintal: rate, godown_rent_paid: rent }, lot, expenseRows);
  const values = {
    "sale-calc-revenue": formatINR(calculated.revenue),
    "sale-calc-cogs": formatINR(calculated.costOfGoods),
    "sale-calc-rent": formatINR(calculated.rent),
    "sale-calc-profit": formatINR(calculated.profit)
  };
  Object.entries(values).forEach(([id, value]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  });
}

async function handleSaleSubmit(event) {
  event.preventDefault();
  const saveButton = document.getElementById("btn-save-sale");
  if (saveButton) saveButton.disabled = true;
  const form = new FormData(event.currentTarget);
  const lotId = String(form.get("lot_id") || "");
  const lot = lotRows.find(row => row.id === lotId);
  const buyer = String(form.get("buyer_name") || "").trim();
  const date = String(form.get("sale_date") || "");
  const quantity = Number(form.get("quantity_quintals"));
  const rate = Number(form.get("rate_per_quintal"));
  const rent = Number(form.get("godown_rent_paid") || 0);
  if (!lot || !buyer || !date || !Number.isFinite(rate) || rate <= 0 || !Number.isFinite(rent) || rent < 0) {
    if (saveButton) saveButton.disabled = false;
    return showToast("Complete the required sale details with valid amounts");
  }
  const validation = validateSale(lot, salesForLot(lot.id, editingSaleId), quantity);
  if (!validation.valid) {
    if (saveButton) saveButton.disabled = false;
    return showToast(validation.message);
  }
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
    receipt_image_path: currentReceiptPath || null,
    updated_by: email,
    ...(editingSaleId ? {} : { created_by: email })
  };

  showLoading(editingSaleId ? "Updating sale..." : "Saving sale...");
  let uploadedPath = "";
  try {
    const selectedReceipt = document.getElementById("sale-receipt")?.files?.[0];
    if (selectedReceipt) {
      const receiptFile = await resizeReceiptImage(selectedReceipt);
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) throw new Error("Your sign-in has expired. Please sign in again.");
      const safeName = receiptFile.name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
      uploadedPath = `${authData.user.id}/${Date.now()}-${safeName}`;
      const { error } = await supabase.storage.from("receipts").upload(uploadedPath, receiptFile, { contentType: "image/jpeg", upsert: false });
      if (error) throw error;
      saleData.receipt_image_path = uploadedPath;
    }
    if (editingSaleId) {
      await sales.updateSale(editingSaleId, saleData);
      const cleanupFailed = uploadedPath && currentReceiptPath
        ? !(await removeReceipt(currentReceiptPath))
        : false;
      showToast(cleanupFailed ? "Sale updated; the old receipt photo could not be removed." : "Sale updated");
    } else {
      await sales.createSale(saleData);
      showToast("Sale saved");
    }
    hideSaleForm();
    await loadSalesData();
  } catch (err) {
    if (uploadedPath) await supabase.storage.from("receipts").remove([uploadedPath]);
    console.error("Failed to save sale:", err);
    showToast(err.message?.toLowerCase().includes("receipt") ? err.message : "Could not save sale. Please try again.");
  } finally {
    hideLoading();
    const btn = document.getElementById("btn-save-sale");
    if (btn) btn.disabled = false;
  }
}

function handleListClick(event) {
  const receiptButton = event.target.closest("[data-receipt-path]");
  if (receiptButton) { openReceiptViewer(receiptButton.dataset.receiptPath); return; }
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
    const cleanupFailed = sale.receipt_image_path ? !(await removeReceipt(sale.receipt_image_path)) : false;
    showToast(cleanupFailed ? "Sale deleted; its receipt photo could not be removed." : "Sale deleted");
    await loadSalesData();
  } catch (err) {
    console.error("Failed to delete sale:", err);
    showToast("Could not delete sale");
  } finally {
    hideLoading();
  }
}

/** Remove a private receipt object and report whether Storage confirmed the removal. */
async function removeReceipt(path) {
  try {
    const { error } = await supabase.storage.from("receipts").remove([path]);
    if (error) {
      console.error("Could not remove receipt photo:", error);
      return false;
    }
    return true;
  } catch (error) {
    console.error("Could not remove receipt photo:", error);
    return false;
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
    const calculated = saleCalculation(sale, lot, expenseRows);
    const status = resultStatus(calculated.profit);
    return `
      <article class="card">
        <div class="flex justify-between items-start">
          <div><h3 class="list-item-title">${escapeHtml(sale.buyer_name)}</h3>
            <p class="list-item-meta">${formatDate(sale.sale_date)} · ${escapeHtml(crop?.name || "Unknown crop")} · ${escapeHtml(lot?.seller || "Unknown lot")}</p></div>
          <strong>${formatINR(calculated.revenue)}</strong>
        </div>
        <p class="text-sm">${Number(sale.quantity_quintals).toFixed(3)} Qtl × ${formatINR(sale.rate_per_quintal)}/Qtl · Cost ${formatINR(calculated.costPerQuintal)}/Qtl</p>
        <p class="text-sm">Rent ${formatINR(calculated.rent)}</p>
        <span class="badge ${profitStatusClass(calculated.profit)}">${status.status} ${formatINR(calculated.profit)}</span>
        ${sale.notes ? `<p class="text-sm text-muted">${escapeHtml(sale.notes)}</p>` : ""}
        ${sale.receipt_image_path ? `<button type="button" class="outline-action receipt-link" data-receipt-path="${escapeHtml(sale.receipt_image_path)}" aria-label="View receipt photo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7zM14 3v6h5M10 13h6M10 17h6"/></svg><span>View receipt photo</span></button>` : ""}
        <div class="flex gap-sm mt-sm">
          <button class="btn btn-secondary btn-sm" data-action="edit" data-sale-id="${escapeHtml(sale.id)}">Edit</button>
          <button class="btn btn-danger btn-sm" data-action="delete" data-sale-id="${escapeHtml(sale.id)}">Delete</button>
        </div>
      </article>`;
  }).join("");
}

registerScreenModule("sales", initSalesScreen);
