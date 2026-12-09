/** Buyer and farmer balances, payment entry, and payment history controls. */

import { crops, expenses, lots, payments, sales } from "../db.js";
import { formatDate, formatINR, paymentProgress, pendingBuyer, pendingFarmer, todayInputFormat } from "../calculations.js";
import { hideLoading, showLoading, showScreen, showToast } from "../app.js";
import { getScreenElement, registerScreenModule } from "../screens.js";
import { escapeHtml, requireUserEmail } from "./screen-utils.js";

let data = { payments: [], sales: [], lots: [], crops: [], expenses: [] };
let direction = "received";
let pendingOnly = false;
let cropFilter = "";
let editingPaymentId = "";

/** Bind controls once, then refresh the database rows shown on the screen. */
async function initPayments() {
  const section = getScreenElement("payments");
  if (!section) return;

  if (section.dataset.handlersBound !== "true") {
    section.dataset.handlersBound = "true";
    section.querySelectorAll("[data-direction]").forEach(button => {
      button.addEventListener("click", () => {
        direction = button.dataset.direction;
        render();
      });
    });
    section.querySelectorAll("[data-money-view]").forEach(button => {
      button.addEventListener("click", () => switchMoneyView(button.dataset.moneyView === "expenses"));
    });
    document.getElementById("btn-add-payment")?.addEventListener("click", () => openPaymentForm());
    document.getElementById("btn-cancel-payment")?.addEventListener("click", closePaymentForm);
    document.getElementById("btn-cancel-payment-form")?.addEventListener("click", closePaymentForm);
    document.getElementById("form-payment")?.addEventListener("submit", savePayment);
    document.getElementById("payment-direction")?.addEventListener("change", event => {
      direction = event.target.value;
      fillLinkOptions();
      render();
    });
    document.getElementById("payment-link")?.addEventListener("change", fillParty);
    document.getElementById("pending-only-toggle")?.addEventListener("click", togglePendingOnly);
    document.getElementById("payments-crop-filter")?.addEventListener("change", event => {
      cropFilter = event.target.value;
      render();
      renderExpenses();
    });
    document.getElementById("payments-list")?.addEventListener("click", handlePaymentListClick);
    document.getElementById("open-expenses-btn")?.addEventListener("click", () => showScreen("expenses"));
  }

  try {
    [data.payments, data.sales, data.lots, data.crops, data.expenses] = await Promise.all([
      payments.getAllPayments(), sales.getAllSales(), lots.getAllLots(), crops.getAllCrops(), expenses.getAllExpenses()
    ]);
    const filter = document.getElementById("payments-crop-filter");
    if (filter) {
      const selected = cropFilter || filter.value;
      filter.innerHTML = '<option value="">All Crops</option>' + data.crops
        .map(crop => `<option value="${escapeHtml(crop.id)}">${escapeHtml(crop.name)}</option>`).join("");
      filter.value = data.crops.some(crop => crop.id === selected) ? selected : "";
      cropFilter = filter.value;
    }
    fillLinkOptions();
    render();
    renderExpenses();
  } catch (error) {
    console.error("Failed to load money screen:", error);
    showToast("Could not load payments. Please try again.");
  }
}

/** Show either the payment ledger or the existing expense screen shortcut. */
function switchMoneyView(expensesMode) {
  const section = getScreenElement("payments");
  section?.querySelectorAll("[data-money-view]").forEach(button => {
    button.classList.toggle("active", (button.dataset.moneyView === "expenses") === expensesMode);
  });
  section?.querySelectorAll("[data-direction]").forEach(button => {
    button.closest(".segment-row")?.classList.toggle("hidden", expensesMode);
  });
  document.querySelector("#money-total")?.closest(".money-total")?.classList.toggle("hidden", expensesMode);
  document.getElementById("pending-only-toggle")?.classList.toggle("hidden", expensesMode);
  document.getElementById("btn-add-payment")?.classList.toggle("hidden", expensesMode);
  document.getElementById("payments-crop-filter")?.classList.toggle("hidden", expensesMode);
  document.getElementById("payment-form")?.classList.add("hidden");
  document.getElementById("payments-list")?.classList.toggle("hidden", expensesMode);
  document.getElementById("payments-empty")?.classList.toggle("hidden", expensesMode);
  document.getElementById("money-expenses-view")?.classList.toggle("hidden", !expensesMode);
  document.getElementById("form-payment")?.reset();
  editingPaymentId = "";
  document.getElementById("payment-form-title").textContent = "Record Payment";
  document.getElementById("btn-save-payment").textContent = "Save Payment";
}

/** Toggle the list between all linked records and only records with a balance. */
function togglePendingOnly(event) {
  pendingOnly = !pendingOnly;
  event.currentTarget.setAttribute("aria-pressed", String(pendingOnly));
  event.currentTarget.textContent = pendingOnly ? "Showing pending only" : "Show only pending";
  render();
}

/** Match a sale or purchase to the selected crop. */
function belongsToFilter(record, recordDirection) {
  if (!cropFilter) return true;
  const lot = recordDirection === "received" ? data.lots.find(item => item.id === record?.lot_id) : record;
  return lot?.crop_id === cropFilter;
}

/** Return the remaining balance for a record using the supplied payment rows. */
function balance(record, recordDirection, paymentRows = data.payments) {
  return paymentProgress(record, recordDirection, paymentRows).pending;
}

/** Render buyer or farmer balances, including the payments already recorded. */
function render() {
  const list = document.getElementById("payments-list");
  const empty = document.getElementById("payments-empty");
  if (!list || !empty) return;

  document.querySelectorAll("[data-direction]").forEach(button => {
    button.classList.toggle("active", button.dataset.direction === direction);
  });
  const directionInput = document.getElementById("payment-direction");
  if (directionInput) directionInput.value = direction;
  document.getElementById("money-total-label").textContent = direction === "received" ? "Pending from buyers" : "Owed to farmers";

  const records = direction === "received" ? data.sales : data.lots;
  const pendingTotal = records
    .filter(record => belongsToFilter(record, direction))
    .reduce((sum, record) => sum + balance(record, direction), 0);
  document.getElementById("money-total").textContent = formatINR(pendingTotal);

  const visible = records
    .filter(record => belongsToFilter(record, direction))
    .filter(record => !pendingOnly || balance(record, direction) > 0);
  empty.classList.toggle("hidden", visible.length > 0);
  document.getElementById("payments-empty-title").textContent = pendingOnly
    ? "No pending balances"
    : direction === "received" ? "No sales yet" : "No purchases yet";
  document.getElementById("payments-empty-copy").textContent = pendingOnly
    ? "Every balance in this view has been settled."
    : direction === "received" ? "Sales with buyer balances will appear here." : "Purchases with farmer balances will appear here.";

  list.innerHTML = visible.map(renderBalanceCard).join("");
  fillLinkOptions();
}

/** Build one card with the due amount and its dated payment entries. */
function renderBalanceCard(record) {
  const recordDirection = direction;
  const lot = recordDirection === "received" ? data.lots.find(item => item.id === record.lot_id) : record;
  const crop = data.crops.find(item => item.id === lot?.crop_id);
  const progress = paymentProgress(record, recordDirection, data.payments);
  const status = recordDirection === "received" ? pendingBuyer(record, data.payments) : pendingFarmer(record, data.payments);
  const party = recordDirection === "received" ? record.buyer_name : record.seller;
  const recordDate = recordDirection === "received" ? record.sale_date : record.purchase_date;
  const linkedPayments = data.payments
    .filter(payment => payment.direction === recordDirection && payment.link_id === record.id)
    .sort((a, b) => String(b.payment_date).localeCompare(String(a.payment_date)));
  const paymentHistory = linkedPayments.length
    ? `<div class="payment-history">${linkedPayments.map(payment => `
        <div class="payment-history-row">
          <div><strong>${formatDate(payment.payment_date)} · ${formatINR(payment.amount)}</strong>
            <p>${escapeHtml(payment.mode === "bank" ? "Bank transfer" : "Cash")}${payment.reference_note ? ` · ${escapeHtml(payment.reference_note)}` : ""}</p></div>
          <div class="payment-row-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-payment-action="edit" data-payment-id="${escapeHtml(payment.id)}">Edit</button>
            <button type="button" class="btn btn-danger btn-sm" data-payment-action="delete" data-payment-id="${escapeHtml(payment.id)}">Delete</button>
          </div>
        </div>`).join("")}</div>`
    : '<p class="list-item-meta">No payments recorded yet.</p>';

  return `<article class="ledger-card">
    <div class="ledger-card-top"><h3>${escapeHtml(party)}</h3><span class="list-item-meta">${formatDate(recordDate)}</span></div>
    <p class="list-item-meta">${escapeHtml(crop?.name || "Grain")} · ${recordDirection === "received" ? "Buyer" : "Farmer"}</p>
    <div class="ledger-pair"><span>Total due</span><strong>${formatINR(progress.total)}</strong></div>
    <div class="ledger-pair"><span>Paid so far</span><strong>${formatINR(progress.paid)}</strong></div>
    <div class="ledger-pair"><span>Still pending</span><strong class="${progress.pending ? "negative" : "positive"}">${formatINR(progress.pending)}</strong></div>
    <div class="ledger-card-actions"><span class="status-pill ${status.status === "Paid" ? "status-paid" : status.status === "Part paid" ? "status-part-paid" : "status-pending"}">${status.status}</span>${progress.pending > 0 ? `<button class="text-action" data-record-id="${escapeHtml(record.id)}">Record payment</button>` : ""}</div>
    <details class="payment-history-details"><summary>Payment history (${linkedPayments.length})</summary>${paymentHistory}</details>
  </article>`;
}

/** Open an add form, or preload a recorded payment for correction. */
function openPaymentForm(recordId = "", payment = null) {
  const form = document.getElementById("form-payment");
  const panel = document.getElementById("payment-form");
  if (!form || !panel) return;
  form.reset();
  editingPaymentId = payment?.id || "";
  direction = payment?.direction || direction;
  document.getElementById("payment-id").value = editingPaymentId;
  document.getElementById("payment-direction").value = direction;
  document.getElementById("payment-date").value = payment ? payment.payment_date : todayInputFormat();
  document.getElementById("payment-amount").value = payment?.amount ?? "";
  document.getElementById("payment-mode").value = payment?.mode || "cash";
  document.getElementById("payment-reference").value = payment?.reference_note || "";
  document.getElementById("payment-form-title").textContent = payment ? "Edit Payment" : "Record Payment";
  document.getElementById("btn-save-payment").textContent = payment ? "Save Changes" : "Save Payment";
  fillLinkOptions(recordId || payment?.link_id || "");
  panel.classList.remove("hidden");
  render();
  if (payment) document.getElementById("payment-party").value = payment.party_name || "";
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

/** Populate the linked sale or purchase options without dropping an edited row. */
function fillLinkOptions(selectedId = "") {
  const select = document.getElementById("payment-link");
  if (!select) return;
  const selected = selectedId || select.value;
  const records = direction === "received" ? data.sales : data.lots;
  const otherPayments = data.payments.filter(payment => payment.id !== editingPaymentId);
  const options = records
    .filter(record => belongsToFilter(record, direction) && (balance(record, direction, otherPayments) > 0 || record.id === selected))
    .map(record => {
      const lot = direction === "received" ? data.lots.find(item => item.id === record.lot_id) : record;
      const crop = data.crops.find(item => item.id === lot?.crop_id)?.name || "Crop";
      const party = direction === "received" ? record.buyer_name : record.seller;
      const due = balance(record, direction, otherPayments);
      return `<option value="${escapeHtml(record.id)}">${escapeHtml(party)} · ${escapeHtml(crop)} · ${formatINR(due)} due</option>`;
    }).join("");
  select.innerHTML = '<option value="">Choose a record</option>' + options;
  select.value = selected;
  fillParty();
}

/** Fill the party name from the selected buyer sale or farmer purchase. */
function fillParty() {
  const record = (direction === "received" ? data.sales : data.lots)
    .find(item => item.id === document.getElementById("payment-link")?.value);
  const party = document.getElementById("payment-party");
  if (party && record) party.value = direction === "received" ? record.buyer_name : record.seller;
}

/** Hide and reset the payment form. */
function closePaymentForm() {
  document.getElementById("payment-form")?.classList.add("hidden");
  document.getElementById("form-payment")?.reset();
  editingPaymentId = "";
  document.getElementById("payment-form-title").textContent = "Record Payment";
  document.getElementById("btn-save-payment").textContent = "Save Payment";
  render();
}

/** Validate a partial payment against the latest displayed balance and save it. */
async function savePayment(event) {
  event.preventDefault();
  const saveButton = document.getElementById("btn-save-payment");
  if (saveButton) saveButton.disabled = true;
  const form = new FormData(event.currentTarget);
  const paymentIdToEdit = editingPaymentId;
  const isEditing = Boolean(paymentIdToEdit);
  const paymentDirection = String(form.get("direction") || "");
  const recordId = String(form.get("link_id") || "");
  const records = paymentDirection === "received" ? data.sales : data.lots;
  const record = records.find(item => item.id === recordId);
  const amount = Number(form.get("amount"));
  const cents = Math.round(amount * 100);
  const available = record
    ? balance(record, paymentDirection, data.payments.filter(payment => payment.id !== paymentIdToEdit))
    : 0;
  const paymentDate = String(form.get("payment_date") || "");
  const mode = String(form.get("mode") || "");
  const partyName = String(form.get("party_name") || "").trim();

  if (!["received", "paid"].includes(paymentDirection) || !record || !Number.isFinite(amount) || amount <= 0 || Math.abs(amount * 100 - cents) > 0.000001
    || cents / 100 > available || !paymentDate || !["cash", "bank"].includes(mode) || !partyName) {
    if (saveButton) saveButton.disabled = false;
    return showToast("Enter a valid payment that does not exceed the remaining balance");
  }

  let email;
  try {
    email = await requireUserEmail();
  } catch (error) {
    if (saveButton) saveButton.disabled = false;
    return showToast(error.message);
  }

  const payload = {
    direction: paymentDirection,
    link_id: record.id,
    payment_date: paymentDate,
    amount: cents / 100,
    mode,
    party_name: partyName,
    reference_note: String(form.get("reference_note") || "").trim(),
    updated_by: email,
    ...(isEditing ? {} : { created_by: email })
  };
  showLoading(isEditing ? "Updating payment..." : "Saving payment...");
  try {
    if (isEditing) await payments.updatePayment(paymentIdToEdit, payload);
    else await payments.createPayment(payload);
    closePaymentForm();
    showToast(isEditing ? "Payment updated" : "Payment saved");
    await initPayments();
  } catch (error) {
    console.error("Failed to save payment:", error);
    showToast("Could not save payment. Please try again.");
  } finally {
    hideLoading();
    if (saveButton) saveButton.disabled = false;
  }
}

/** Open payment editing/deletion controls or the add-payment form from a balance card. */
function handlePaymentListClick(event) {
  const paymentButton = event.target.closest("[data-payment-action]");
  if (paymentButton) {
    const payment = data.payments.find(item => item.id === paymentButton.dataset.paymentId);
    if (!payment) return;
    if (paymentButton.dataset.paymentAction === "edit") openPaymentForm(payment.link_id, payment);
    if (paymentButton.dataset.paymentAction === "delete") deletePayment(payment);
    return;
  }
  const recordButton = event.target.closest("[data-record-id]");
  if (recordButton) openPaymentForm(recordButton.dataset.recordId);
}

/** Delete a payment after confirmation; the database history trigger keeps its old values. */
async function deletePayment(payment) {
  if (!confirm("Delete this payment? The deletion will be recorded in History.")) return;
  showLoading("Deleting payment...");
  try {
    await payments.deletePayment(payment.id);
    showToast("Payment deleted");
    await initPayments();
  } catch (error) {
    console.error("Failed to delete payment:", error);
    showToast("Could not delete payment");
  } finally {
    hideLoading();
  }
}

/** Show general expenses and expenses linked to the selected crop. */
function renderExpenses() {
  const list = document.getElementById("money-expenses-list");
  if (!list) return;
  const visible = data.expenses.filter(expense => !cropFilter
    || data.lots.find(lot => lot.id === expense.lot_id)?.crop_id === cropFilter
    || !expense.lot_id);
  document.getElementById("money-expenses-total").textContent = formatINR(
    visible.reduce((sum, expense) => sum + Number(expense.amount || 0), 0)
  );
  list.innerHTML = visible.map(expense => `<article class="ledger-card">
    <div class="ledger-card-top"><h3>${escapeHtml(expense.type)}</h3><strong>${formatINR(expense.amount)}</strong></div>
    <p class="list-item-meta">${formatDate(expense.expense_date)} · ${expense.lot_id ? "Linked purchase" : "General expense"}</p>
    ${expense.notes ? `<p>${escapeHtml(expense.notes)}</p>` : ""}
  </article>`).join("");
}

registerScreenModule("payments", initPayments);
