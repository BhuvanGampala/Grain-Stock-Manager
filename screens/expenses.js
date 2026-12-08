/** Expense list and add/edit form behavior. */

import { crops, expenses, lots } from "../db.js";
import { formatDate, formatINR, todayInputFormat } from "../calculations.js";
import { showLoading, hideLoading, showToast } from "../app.js";
import { getScreenElement, registerScreenModule } from "../screens.js";
import { escapeHtml, requireUserEmail } from "./screen-utils.js";

let expenseRows = [];
let lotRows = [];
let cropRows = [];
let cropFilterId = "";
let editingExpenseId = "";

async function initExpensesScreen() {
  const section = getScreenElement("expenses");
  if (!section) return;
  if (section.dataset.handlersBound !== "true") {
    section.dataset.handlersBound = "true";
    document.getElementById("btn-add-expense")?.addEventListener("click", () => showExpenseForm());
    document.getElementById("btn-cancel-expense")?.addEventListener("click", hideExpenseForm);
    document.getElementById("btn-cancel-expense-form")?.addEventListener("click", hideExpenseForm);
    document.getElementById("form-expense")?.addEventListener("submit", handleExpenseSubmit);
    document.getElementById("expenses-crop-filter")?.addEventListener("change", event => {
      cropFilterId = event.target.value;
      renderExpenses();
    });
    document.getElementById("expenses-list")?.addEventListener("click", handleListClick);
  }
  await loadExpenseData();
}

async function loadExpenseData() {
  try {
    [expenseRows, lotRows, cropRows] = await Promise.all([
      expenses.getAllExpenses(), lots.getAllLots(), crops.getAllCrops()
    ]);
    populateFilters();
    populateLotChoices();
    renderExpenses();
  } catch (err) {
    console.error("Failed to load expenses:", err);
    showToast("Could not load expenses. Please try again.");
  }
}

function populateFilters() {
  const select = document.getElementById("expenses-crop-filter");
  if (!select) return;
  const current = cropFilterId;
  select.innerHTML = '<option value="">All Crops</option>';
  cropRows.forEach(crop => select.add(new Option(crop.name, crop.id)));
  select.value = current;
}

function populateLotChoices(selectedId = "") {
  const select = document.getElementById("expense-lot");
  if (!select) return;
  select.innerHTML = '<option value="">No link (general expense)</option>';
  lotRows.forEach(lot => {
    const crop = cropRows.find(row => row.id === lot.crop_id);
    const label = `${crop?.name || "Unknown crop"} · ${formatDate(lot.purchase_date)} · ${lot.seller}`;
    select.add(new Option(label, lot.id));
  });
  select.value = selectedId;
}

function showExpenseForm(expense = null) {
  const form = document.getElementById("form-expense");
  const panel = document.getElementById("expense-form");
  if (!form || !panel) return;
  form.reset();
  editingExpenseId = expense?.id || "";
  document.getElementById("expense-id").value = editingExpenseId;
  document.getElementById("expense-type").value = expense?.type || "";
  document.getElementById("expense-amount").value = expense?.amount ?? "";
  document.getElementById("expense-date").value = expense?.expense_date || todayInputFormat();
  document.getElementById("expense-notes").value = expense?.notes || "";
  document.getElementById("expense-form-title").textContent = expense ? "Edit Expense" : "Add New Expense";
  document.getElementById("btn-save-expense").textContent = expense ? "Save Changes" : "Save Expense";
  populateLotChoices(expense?.lot_id || "");
  panel.classList.remove("hidden");
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function hideExpenseForm() {
  document.getElementById("expense-form")?.classList.add("hidden");
  document.getElementById("form-expense")?.reset();
  editingExpenseId = "";
}

async function handleExpenseSubmit(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const type = String(form.get("type") || "");
  const amount = Number(form.get("amount"));
  const expenseDate = String(form.get("expense_date") || "");
  const lotId = String(form.get("lot_id") || "") || null;
  const notes = String(form.get("notes") || "").trim();
  if (!type || !expenseDate || !Number.isFinite(amount) || amount <= 0) {
    return showToast("Enter the expense type, date, and an amount above zero");
  }

  let email;
  try { email = await requireUserEmail(); }
  catch (err) { return showToast(err.message); }

  const expenseData = {
    type, amount, expense_date: expenseDate, lot_id: lotId, notes,
    updated_by: email,
    ...(editingExpenseId ? {} : { created_by: email })
  };

  showLoading(editingExpenseId ? "Updating expense..." : "Saving expense...");
  try {
    if (editingExpenseId) {
      await expenses.updateExpense(editingExpenseId, expenseData);
      showToast("Expense updated");
    } else {
      await expenses.createExpense(expenseData);
      showToast("Expense saved");
    }
    hideExpenseForm();
    await loadExpenseData();
  } catch (err) {
    console.error("Failed to save expense:", err);
    showToast("Could not save expense. Please try again.");
  } finally {
    hideLoading();
  }
}

function handleListClick(event) {
  const button = event.target.closest("button[data-expense-id]");
  if (!button) return;
  const expense = expenseRows.find(row => row.id === button.dataset.expenseId);
  if (expense && button.dataset.action === "edit") showExpenseForm(expense);
  if (expense && button.dataset.action === "delete") deleteExpense(expense);
}

async function deleteExpense(expense) {
  if (!confirm("Delete this expense? This action will be recorded in history.")) return;
  showLoading("Deleting expense...");
  try {
    await expenses.deleteExpense(expense.id);
    showToast("Expense deleted");
    await loadExpenseData();
  } catch (err) {
    console.error("Failed to delete expense:", err);
    showToast("Could not delete expense");
  } finally {
    hideLoading();
  }
}

function renderExpenses() {
  const list = document.getElementById("expenses-list");
  const empty = document.getElementById("expenses-empty");
  if (!list || !empty) return;
  const visible = expenseRows.filter(expense => {
    if (!cropFilterId) return true;
    const lot = lotRows.find(row => row.id === expense.lot_id);
    return lot?.crop_id === cropFilterId;
  });
  const total = document.getElementById("expenses-total");
  if (total) total.textContent = formatINR(visible.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0));
  empty.classList.toggle("hidden", visible.length > 0);
  list.innerHTML = visible.map(expense => {
    const lot = lotRows.find(row => row.id === expense.lot_id);
    const crop = cropRows.find(row => row.id === lot?.crop_id);
    const linkedTo = lot ? `${crop?.name || "Unknown crop"} · ${lot.seller}` : "General expense";
    return `
      <article class="card">
        <div class="flex justify-between items-start">
          <div><h3 class="list-item-title">${escapeHtml(expense.type)}</h3>
            <p class="list-item-meta">${formatDate(expense.expense_date)} · ${escapeHtml(linkedTo)}</p></div>
          <strong>${formatINR(expense.amount)}</strong>
        </div>
        ${expense.notes ? `<p class="text-sm text-muted">${escapeHtml(expense.notes)}</p>` : ""}
        <div class="flex gap-sm mt-sm">
          <button class="btn btn-secondary btn-sm" data-action="edit" data-expense-id="${escapeHtml(expense.id)}">Edit</button>
          <button class="btn btn-danger btn-sm" data-action="delete" data-expense-id="${escapeHtml(expense.id)}">Delete</button>
        </div>
      </article>`;
  }).join("");
}

registerScreenModule("expenses", initExpensesScreen);
