/** Crop list and create/rename form behavior. */

import { crops, lots } from "../db.js";
import { showLoading, hideLoading, showToast, showScreen } from "../app.js";
import { getScreenElement, registerScreenModule } from "../screens.js";
import { escapeHtml, requireUserEmail } from "./screen-utils.js";

let cropRows = [];
let lotRows = [];

async function initCropsScreen() {
  const section = getScreenElement("crops");
  if (!section) return;
  if (section.dataset.handlersBound !== "true") {
    section.dataset.handlersBound = "true";
    document.getElementById("btn-add-crop")?.addEventListener("click", () => showCropForm());
    document.getElementById("btn-cancel-crop")?.addEventListener("click", hideCropForm);
    document.getElementById("btn-cancel-crop-form")?.addEventListener("click", hideCropForm);
    document.getElementById("form-crop")?.addEventListener("submit", handleCropSubmit);
    document.getElementById("crops-list")?.addEventListener("click", handleListClick);
    document.querySelector("#crops-screen [data-open-screen='more']")?.addEventListener("click", () => showScreen("more"));
  }
  await loadCrops();
}

async function loadCrops() {
  try {
    [cropRows, lotRows] = await Promise.all([crops.getAllCrops(), lots.getAllLots()]);
    renderCrops();
  } catch (err) {
    console.error("Failed to load crops:", err);
    showToast("Could not load crops. Please try again.");
  }
}

function showCropForm(crop = null) {
  const form = document.getElementById("form-crop");
  const panel = document.getElementById("crop-form");
  if (!form || !panel) return;
  form.reset();
  document.getElementById("crop-id").value = crop?.id || "";
  document.getElementById("crop-name").value = crop?.name || "";
  document.getElementById("crop-form-title").textContent = crop ? "Rename Crop" : "Add New Crop";
  document.getElementById("btn-save-crop").textContent = crop ? "Save Name" : "Save Crop";
  panel.classList.remove("hidden");
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function hideCropForm() {
  document.getElementById("crop-form")?.classList.add("hidden");
  document.getElementById("form-crop")?.reset();
}

async function handleCropSubmit(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const id = String(form.get("id") || "");
  const name = String(form.get("name") || "").trim();
  if (!name) return showToast("Enter a crop name");

  let email;
  try {
    email = await requireUserEmail();
  } catch (err) {
    return showToast(err.message);
  }

  showLoading(id ? "Updating crop..." : "Saving crop...");
  try {
    if (id) {
      await crops.updateCrop(id, { name });
      showToast("Crop name updated");
    } else {
      await crops.createCrop({ name, created_by: email });
      showToast("Crop added");
    }
    hideCropForm();
    await loadCrops();
  } catch (err) {
    console.error("Failed to save crop:", err);
    showToast(err.code === "23505" ? "That crop name already exists" : "Could not save crop");
  } finally {
    hideLoading();
  }
}

function handleListClick(event) {
  const button = event.target.closest("button[data-crop-id]");
  if (!button) return;
  const crop = cropRows.find(row => row.id === button.dataset.cropId);
  if (!crop) return;
  if (button.dataset.action === "delete") deleteCrop(crop);
  else showCropForm(crop);
}

async function deleteCrop(crop) {
  const hasLots = lotRows.some(lot => lot.crop_id === crop.id);
  if (hasLots) return showToast("A crop with purchases cannot be deleted");
  if (!confirm(`Delete ${crop.name}? This action will be recorded in history.`)) return;
  showLoading("Deleting crop...");
  try {
    await crops.deleteCrop(crop.id);
    showToast("Crop deleted");
    await loadCrops();
  } catch (err) {
    console.error("Failed to delete crop:", err);
    showToast("Could not delete crop");
  } finally {
    hideLoading();
  }
}

function renderCrops() {
  const list = document.getElementById("crops-list");
  const empty = document.getElementById("crops-empty");
  if (!list || !empty) return;
  empty.classList.toggle("hidden", cropRows.length > 0);
  list.innerHTML = cropRows.map(crop => {
    const hasLots = lotRows.some(lot => lot.crop_id === crop.id);
    return `
      <article class="card list-item">
        <div class="list-item-main"><h3 class="list-item-title">${escapeHtml(crop.name)}</h3>
          ${hasLots ? '<p class="list-item-meta">Used by existing purchases</p>' : ""}</div>
        <div class="list-item-actions">
          <button class="btn btn-secondary btn-sm" data-action="rename" data-crop-id="${escapeHtml(crop.id)}" aria-label="Rename ${escapeHtml(crop.name)}">Rename</button>
          ${hasLots ? "" : `<button class="btn btn-danger btn-sm" data-action="delete" data-crop-id="${escapeHtml(crop.id)}">Delete</button>`}
        </div>
      </article>`;
  }).join("");
}

registerScreenModule("crops", initCropsScreen);
