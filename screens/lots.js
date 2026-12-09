/**
 * lots.js — Lots screen module.
 * Handles adding/editing lots (purchases), listing lots, and crop filtering.
 */

import { getScreenElement, registerScreenModule } from "../screens.js";
import { crops, expenses, lots, sales } from "../db.js";
import { formatINR, formatDate, formatDateInput, todayInputFormat, purchaseQuantity, purchaseCost, lotCalculation, resultStatus, profitStatusClass } from "../calculations.js";
import { showLoading, hideLoading, showToast } from "../app.js";
import { requireUserEmail, escapeHtml } from "./screen-utils.js";

let allCrops = [];
let allLots = [];
let allSales = [];
let allExpenses = [];
let currentFilterCropId = "";
let editingLotId = null;

/**
 * Initializes the Lots screen.
 */
async function initLotsScreen() {
  // Load crops for dropdowns
  await loadCrops();

  // Set up event listeners
  setupEventListeners();

  // Load and render lots
  await loadAndRenderLots();

  // Set default date to today
  const dateInput = document.getElementById("lot-date");
  if (dateInput) {
    dateInput.value = todayInputFormat();
  }
}

/**
 * Loads all crops and populates crop dropdowns.
 */
async function loadCrops() {
  try {
    allCrops = await crops.getAllCrops();
    populateCropDropdowns();
  } catch (err) {
    console.error("Failed to load crops:", err);
    showToast("Failed to load crops");
  }
}

/** Create a crop from the purchase form's special dropdown choice. */
async function handleQuickAddCrop(event) {
  if (event.target.value !== "__add_crop__") return;
  const name = prompt("Enter the new crop name:")?.trim();
  if (!name) {
    event.target.value = "";
    return;
  }

  try {
    const email = await requireUserEmail();
    const crop = await crops.createCrop({ name, created_by: email });
    await loadCrops();
    event.target.value = crop.id;
    showToast("Crop added");
  } catch (err) {
    console.error("Failed to add crop:", err);
    showToast(err.code === "23505" ? "That crop already exists" : "Could not add crop");
    event.target.value = "";
  }
}

/**
 * Populates all crop dropdown selects.
 */
function populateCropDropdowns() {
  const cropSelects = [
    "lot-crop",
    "lots-crop-filter"
  ];

  cropSelects.forEach(id => {
    const select = document.getElementById(id);
    if (select) {
      const currentValue = select.value;
      select.innerHTML = `<option value="">${id.includes("filter") ? "All Crops" : "Select a crop"}</option>`;
      allCrops.forEach(crop => {
        const option = document.createElement("option");
        option.value = crop.id;
        option.textContent = crop.name;
        select.appendChild(option);
      });
      if (id === "lot-crop") {
        const addOption = document.createElement("option");
        addOption.value = "__add_crop__";
        addOption.textContent = "+ Add a new crop";
        select.appendChild(addOption);
      }
      select.value = currentValue;
    }
  });

  const chips = document.getElementById("lots-filter-chips");
  if (chips) {
    const selectedId = document.getElementById("lots-crop-filter")?.value || "";
    chips.innerHTML = [{ id: "", name: "All" }, ...allCrops.map(crop => ({ id: crop.id, name: crop.name }))]
      .map(crop => `<button type="button" class="filter-chip ${selectedId === crop.id ? "selected" : ""}" data-crop-filter="${escapeHtml(crop.id)}" aria-pressed="${selectedId === crop.id}">${escapeHtml(crop.name)}</button>`).join("");
    if (!chips.dataset.bound) {
      chips.dataset.bound = "true";
      chips.addEventListener("click", event => {
        const button = event.target.closest("[data-crop-filter]");
        if (!button) return;
        const select = document.getElementById("lots-crop-filter");
        select.value = button.dataset.cropFilter;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        chips.querySelectorAll(".filter-chip").forEach(chip => chip.classList.toggle("selected", chip === button));
      });
    }
  }
}

/**
 * Sets up all event listeners for the lots screen.
 */
function setupEventListeners() {
  const section = getScreenElement("lots");
  if (!section) return;
  if (section.dataset.handlersBound === "true") return;
  section.dataset.handlersBound = "true";

  // Add Purchase button
  const btnAddLot = document.getElementById("btn-add-lot");
  if (btnAddLot) {
    btnAddLot.addEventListener("click", () => showLotForm());
  }

  // Cancel buttons
  const btnCancelLot = document.getElementById("btn-cancel-lot");
  if (btnCancelLot) {
    btnCancelLot.addEventListener("click", () => hideLotForm());
  }

  const btnCancelLotForm = document.getElementById("btn-cancel-lot-form");
  if (btnCancelLotForm) {
    btnCancelLotForm.addEventListener("click", () => hideLotForm());
  }

  // Form submission
  const formLot = document.getElementById("form-lot");
  if (formLot) {
    formLot.addEventListener("submit", handleLotSubmit);
  }

  // Crop filter change
  const cropFilter = document.getElementById("lots-crop-filter");
  if (cropFilter) {
    cropFilter.addEventListener("change", (e) => {
      currentFilterCropId = e.target.value;
      renderLotsList();
    });
  }

  const cropSelect = document.getElementById("lot-crop");
  if (cropSelect) cropSelect.addEventListener("change", handleQuickAddCrop);

  // Live calculation updates
  ["lot-num-bags", "lot-kg-per-bag", "lot-rate"].forEach(id => {
    const input = document.getElementById(id);
    if (input) {
      input.addEventListener("input", updateCalculatedFields);
    }
  });

  const chips = document.getElementById("lots-filter-chips");
  const filter = document.getElementById("lots-crop-filter");
  if (chips && filter) {
    chips.innerHTML = [{ id: "", name: "All" }, ...allCrops.map(crop => ({ id: crop.id, name: crop.name }))]
      .map(crop => `<button type="button" class="filter-chip ${filter.value === crop.id ? "selected" : ""}" data-crop-filter="${escapeHtml(crop.id)}" aria-pressed="${filter.value === crop.id}">${escapeHtml(crop.name)}</button>`).join("");
    if (!chips.dataset.bound) {
      chips.dataset.bound = "true";
      chips.addEventListener("click", event => {
        const button = event.target.closest("[data-crop-filter]");
        if (!button) return;
        filter.value = button.dataset.cropFilter;
        filter.dispatchEvent(new Event("change", { bubbles: true }));
        chips.querySelectorAll(".filter-chip").forEach(chip => chip.classList.toggle("selected", chip === button));
      });
    }
  }
}

/**
 * Shows the lot form (for adding or editing).
 * @param {Object|null} lot - Lot object to edit, or null for new
 */
function showLotForm(lot = null) {
  const form = document.getElementById("lot-form");
  const title = document.getElementById("lot-form-title");
  const formEl = document.getElementById("form-lot");

  if (!form || !title || !formEl) return;

  // Reset form
  formEl.reset();
  document.getElementById("lot-id").value = "";
  editingLotId = null;

  if (lot) {
    // Editing existing lot
    title.textContent = "Edit Purchase";
    document.getElementById("lot-id").value = lot.id;
    document.getElementById("lot-crop").value = lot.crop_id;
    document.getElementById("lot-date").value = formatDateInput(lot.purchase_date);
    document.getElementById("lot-seller").value = lot.seller || "";
    document.getElementById("lot-num-bags").value = lot.num_bags || "";
    document.getElementById("lot-kg-per-bag").value = lot.kg_per_bag || "";
    document.getElementById("lot-rate").value = lot.rate_per_quintal || "";
    document.getElementById("lot-notes").value = lot.notes || "";
    editingLotId = lot.id;
  } else {
    // New lot
    title.textContent = "Add New Purchase";
    document.getElementById("lot-date").value = todayInputFormat();
  }

  updateCalculatedFields();
  form.classList.remove("hidden");
  form.scrollIntoView({ behavior: "smooth", block: "start" });
}

/**
 * Hides the lot form.
 */
function hideLotForm() {
  const form = document.getElementById("lot-form");
  if (form) {
    form.classList.add("hidden");
  }
  editingLotId = null;
}

/**
 * Updates the calculated fields display.
 */
function updateCalculatedFields() {
  const numBags = parseFloat(document.getElementById("lot-num-bags").value) || 0;
  const kgPerBag = parseFloat(document.getElementById("lot-kg-per-bag").value) || 0;
  const rate = parseFloat(document.getElementById("lot-rate").value) || 0;

  const qtyQuintals = purchaseQuantity(numBags, kgPerBag);
  const totalCost = purchaseCost({ num_bags: numBags, kg_per_bag: kgPerBag, rate_per_quintal: rate });

  document.getElementById("lot-calc-quantity").textContent = qtyQuintals.toFixed(2);
  document.getElementById("lot-calc-cost").textContent = formatINR(totalCost);
}

/**
 * Handles lot form submission.
 */
async function handleLotSubmit(event) {
  event.preventDefault();

  const formData = new FormData(event.target);
  const cropId = formData.get("crop_id");
  const purchaseDate = formData.get("purchase_date");
  const seller = formData.get("seller");
  const numBags = parseInt(formData.get("num_bags")) || 0;
  const kgPerBag = parseInt(formData.get("kg_per_bag")) || 0;
  const ratePerQuintal = parseFloat(formData.get("rate_per_quintal")) || 0;
  const notes = formData.get("notes") || "";

  // Validation
  if (!cropId || !purchaseDate || !seller || numBags <= 0 || kgPerBag <= 0 || ratePerQuintal <= 0) {
    showToast("Please fill in all required fields");
    return;
  }

  // Strip GENERATED ALWAYS columns (qty_quintals, cost_total) - DB computes them
  let email;
  try {
    email = await requireUserEmail();
  } catch (err) {
    showToast(err.message);
    return;
  }

  const lotData = {
    crop_id: cropId,
    purchase_date: purchaseDate,
    seller: seller.trim(),
    num_bags: numBags,
    kg_per_bag: kgPerBag,
    rate_per_quintal: ratePerQuintal,
    notes: notes.trim(),
    updated_by: email,
    ...(editingLotId ? {} : { created_by: email })
  };

  showLoading(editingLotId ? "Updating purchase..." : "Saving purchase...");

  try {
    if (editingLotId) {
      await lots.updateLot(editingLotId, lotData);
      showToast("Purchase updated successfully");
    } else {
      await lots.createLot(lotData);
      showToast("Purchase saved successfully");
    }

    hideLotForm();
    await loadAndRenderLots();
  } catch (err) {
    console.error("Failed to save lot:", err);
    showToast("Failed to save purchase. Please try again.");
  } finally {
    hideLoading();
  }
}

/**
 * Loads all lots and renders the list.
 */
async function loadAndRenderLots() {
  try {
    [allLots, allSales, allExpenses] = await Promise.all([lots.getAllLots(), sales.getAllSales(), expenses.getAllExpenses()]);
    populateSellerSuggestions();
    renderLotsList();
  } catch (err) {
    console.error("Failed to load lots:", err);
    showToast("Failed to load purchases");
  }
}

/** Reuse seller names from earlier purchases as typing suggestions. */
function populateSellerSuggestions() {
  const datalist = document.getElementById("seller-suggestions");
  if (!datalist) return;
  const sellers = [...new Set(allLots.map(lot => lot.seller).filter(Boolean))];
  datalist.innerHTML = sellers.map(seller => `<option value="${escapeHtml(seller)}"></option>`).join("");
}

/**
 * Renders the lots list based on current filter.
 */
function renderLotsList() {
  const listEl = document.getElementById("lots-list");
  const emptyEl = document.getElementById("lots-empty");

  if (!listEl || !emptyEl) return;

  // Filter lots
  let filteredLots = allLots;
  if (currentFilterCropId) {
    filteredLots = allLots.filter(lot => lot.crop_id === currentFilterCropId);
  }

  if (filteredLots.length === 0) {
    listEl.innerHTML = "";
    emptyEl.classList.remove("hidden");
    return;
  }

  emptyEl.classList.add("hidden");

  // Build lots list HTML
  listEl.innerHTML = filteredLots.map(lot => {
    const crop = allCrops.find(c => c.id === lot.crop_id);
    const cropName = escapeHtml(crop ? crop.name : "Unknown");
    const seller = escapeHtml(lot.seller);
    const result = lotCalculation(lot, allSales, allExpenses);
    const stockRemaining = result.remainingStock;
    const status = resultStatus(result.profit, result.soldQuantity > 0);
    const statusBadge = result.soldQuantity > 0
      ? `<span class="badge ${profitStatusClass(result.profit)}">${status.status} ${formatINR(result.profit)}</span>`
      : `<span class="badge badge-neutral">${status.status}</span>`;

    return `
      <div class="card lot-card" data-lot-id="${lot.id}">
        <div class="flex justify-between items-start">
          <div>
            <h4 class="font-medium">${cropName}</h4>
            <p class="text-sm text-muted">${formatDate(lot.purchase_date)} • ${seller}</p>
          </div>
          <div class="flex gap-sm items-center"><span class="badge badge-neutral">${stockRemaining.toFixed(3)} Qtl left</span>${statusBadge}</div>
        </div>
        <div class="flex justify-between mt-sm text-sm">
          <span>${lot.qty_quintals} Qtl purchased (${lot.num_bags} bags × ${lot.kg_per_bag}kg)</span>
          <span class="font-medium">${formatINR(lot.cost_total)}</span>
        </div>
        <div class="flex justify-between mt-xs text-sm text-muted">
          <span>Purchase rate: ${formatINR(lot.rate_per_quintal)}/Qtl</span>
          <span>Cost with linked expenses: ${formatINR(result.costPerQuintal)}/Qtl</span>
        </div>
        <div class="flex gap-sm mt-sm">
          <button class="btn btn-secondary btn-sm btn-edit-lot" data-lot-id="${lot.id}" aria-label="Edit purchase">
            Edit
          </button>
          <button class="btn btn-danger btn-sm btn-delete-lot" data-lot-id="${lot.id}" aria-label="Delete purchase">
            Delete
          </button>
        </div>
      </div>
    `;
  }).join("");

  // Add event listeners for edit/delete buttons
  listEl.querySelectorAll(".btn-edit-lot").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const lotId = e.currentTarget.dataset.lotId;
      const lot = allLots.find(l => l.id === lotId);
      if (lot) showLotForm(lot);
    });
  });

  listEl.querySelectorAll(".btn-delete-lot").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      const lotId = e.currentTarget.dataset.lotId;
      if (confirm("Delete this purchase? This cannot be undone.")) {
        await deleteLot(lotId);
      }
    });
  });
}

/**
 * Deletes a lot.
 */
async function deleteLot(lotId) {
  showLoading("Deleting purchase...");
  try {
    await lots.deleteLot(lotId);
    showToast("Purchase deleted");
    await loadAndRenderLots();
  } catch (err) {
    console.error("Failed to delete lot:", err);
    showToast("Failed to delete purchase");
  } finally {
    hideLoading();
  }
}

// Register this screen module
registerScreenModule("lots", initLotsScreen);
