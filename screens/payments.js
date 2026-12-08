import { payments, sales, lots, crops, expenses } from "../db.js";
import { formatDate, formatINR, pendingBuyer, pendingFarmer, todayInputFormat } from "../calculations.js";
import { showLoading, hideLoading, showToast, showScreen } from "../app.js";
import { getScreenElement, registerScreenModule } from "../screens.js";
import { escapeHtml, requireUserEmail } from "./screen-utils.js";

let data = { payments: [], sales: [], lots: [], crops: [], expenses: [] };
let direction = "received";
let pendingOnly = false;
let cropFilter = "";

async function initPayments() {
  const section = getScreenElement("payments");
  if (!section) return;
  if (section.dataset.handlersBound !== "true") {
    section.dataset.handlersBound = "true";
    section.querySelectorAll("[data-direction]").forEach(button => button.addEventListener("click", () => { direction = button.dataset.direction; render(); }));
    section.querySelectorAll("[data-money-view]").forEach(button => button.addEventListener("click", () => {
      const expensesMode = button.dataset.moneyView === "expenses";
      section.querySelectorAll("[data-money-view]").forEach(item => item.classList.toggle("active", item === button));
      section.querySelectorAll("[data-direction]").forEach(item => item.closest(".segment-row").classList.toggle("hidden", expensesMode));
      document.getElementById("money-total").closest(".money-total").classList.toggle("hidden", expensesMode);
      document.getElementById("pending-only-toggle").classList.toggle("hidden", expensesMode);
      document.getElementById("btn-add-payment").classList.toggle("hidden", expensesMode);
      document.getElementById("payments-crop-filter").classList.toggle("hidden", expensesMode);
      document.getElementById("payment-form").classList.add("hidden");
      document.getElementById("payments-list").classList.toggle("hidden", expensesMode);
      document.getElementById("payments-empty").classList.toggle("hidden", expensesMode);
      document.getElementById("money-expenses-view").classList.toggle("hidden", !expensesMode);
    }));
    document.getElementById("btn-add-payment")?.addEventListener("click", openPaymentForm);
    document.getElementById("btn-cancel-payment")?.addEventListener("click", closePaymentForm);
    document.getElementById("btn-cancel-payment-form")?.addEventListener("click", closePaymentForm);
    document.getElementById("form-payment")?.addEventListener("submit", savePayment);
    document.getElementById("payment-direction")?.addEventListener("change", event => { direction = event.target.value; fillLinkOptions(); });
    document.getElementById("payment-link")?.addEventListener("change", fillParty);
    document.getElementById("pending-only-toggle")?.addEventListener("click", event => { pendingOnly = !pendingOnly; event.currentTarget.setAttribute("aria-pressed", String(pendingOnly)); event.currentTarget.textContent = pendingOnly ? "✓ Showing pending only" : "□ Show only pending"; render(); });
    document.getElementById("payments-crop-filter")?.addEventListener("change", event => { cropFilter = event.target.value; render(); });
    document.getElementById("payments-list")?.addEventListener("click", event => { const button = event.target.closest("[data-record-id]"); if (button) openPaymentForm(button.dataset.recordId); });
    document.getElementById("open-expenses-btn")?.addEventListener("click", () => showScreen("expenses"));
  }
  try {
    [data.payments, data.sales, data.lots, data.crops, data.expenses] = await Promise.all([
      payments.getAllPayments(), sales.getAllSales(), lots.getAllLots(), crops.getAllCrops(), expenses.getAllExpenses()
    ]);
    const email = document.getElementById("family-email");
    if (email) email.textContent = "";
    const filter = document.getElementById("payments-crop-filter");
    const selected = filter.value;
    filter.innerHTML = '<option value="">All Crops</option>' + data.crops.map(crop => `<option value="${escapeHtml(crop.id)}">${escapeHtml(crop.name)}</option>`).join("");
    filter.value = cropFilter || selected;
    fillLinkOptions(); render(); renderExpenses();
  } catch (error) { console.error("Failed to load money screen:", error); showToast("Could not load payments. Please try again."); }
}

function belongsToFilter(record, dir) { if (!cropFilter) return true; const lot = dir === "received" ? data.lots.find(item => item.id === record?.lot_id) : record; return lot?.crop_id === cropFilter; }
function balance(record, dir) { return dir === "received" ? pendingBuyer(record, data.payments).pending : pendingFarmer(record, data.payments).pending; }

function render() {
  const list = document.getElementById("payments-list");
  if (!list) return;
  document.querySelectorAll("[data-direction]").forEach(button => button.classList.toggle("active", button.dataset.direction === direction));
  document.getElementById("payment-direction").value = direction;
  document.getElementById("money-total-label").textContent = direction === "received" ? "Pending from buyers" : "Owed to farmers";
  const records = direction === "received" ? data.sales : data.lots;
  const pending = records.filter(record => belongsToFilter(record, direction) && balance(record, direction) > 0).reduce((sum, record) => sum + balance(record, direction), 0);
  document.getElementById("money-total").textContent = formatINR(pending);
  const visible = records.filter(record => belongsToFilter(record, direction))
    .filter(record => !pendingOnly || balance(record, direction) > 0);
  document.getElementById("payments-empty").classList.toggle("hidden", visible.length > 0);
  list.innerHTML = visible.map(record => {
    const lot = direction === "received" ? data.lots.find(item => item.id === record?.lot_id) : record;
    const crop = data.crops.find(item => item.id === lot?.crop_id);
    const due = record ? balance(record, direction) : 0;
    const total = direction === "received" ? Number(record?.quantity_quintals || 0) * Number(record?.rate_per_quintal || 0) : Number(record?.cost_total || 0);
    const party = direction === "received" ? record.buyer_name : record.seller;
    const recordDate = direction === "received" ? record.sale_date : record.purchase_date;
    return `<article class="ledger-card"><div class="ledger-card-top"><h3>${escapeHtml(party)}</h3><span class="list-item-meta">${formatDate(recordDate)}</span></div><p class="list-item-meta">${escapeHtml(crop?.name || "Grain")} · ${direction === "received" ? "Buyer" : "Farmer"}</p><div class="ledger-pair"><span>Total</span><strong>${formatINR(total)}</strong></div><div class="ledger-pair"><span>Paid so far</span><strong>${formatINR(total - due)}</strong></div><div class="ledger-pair"><span>Still pending</span><strong class="${due ? "negative" : "positive"}">${formatINR(due)}</strong></div><div class="ledger-card-actions"><span class="status-pill ${due ? "status-pending" : "status-paid"}">${due ? ((total - due) > 0 ? "Part paid" : "Pending") : "Paid"}</span>${due ? `<button class="text-action" data-record-id="${escapeHtml(record.id)}">Record payment</button>` : ""}</div></article>`;
  }).join("");
  fillLinkOptions();
}

function fillLinkOptions() {
  const select = document.getElementById("payment-link");
  if (!select) return;
  const current = select.value;
  const records = direction === "received" ? data.sales : data.lots;
  const options = records.filter(record => belongsToFilter(record, direction) && balance(record, direction) > 0)
    .map(record => {
      const lot = direction === "received" ? data.lots.find(item => item.id === record.lot_id) : record;
      const crop = data.crops.find(item => item.id === lot?.crop_id)?.name || "Crop";
      const party = direction === "received" ? record.buyer_name : record.seller;
      return `<option value="${escapeHtml(record.id)}">${escapeHtml(party)} · ${escapeHtml(crop)} · ${formatINR(balance(record, direction))} due</option>`;
    }).join("");
  select.innerHTML = '<option value="">Choose a record</option>' + options;
  if (records.some(record => record.id === current && balance(record, direction) > 0)) select.value = current;
  fillParty();
}

function fillParty() {
  const record = (direction === "received" ? data.sales : data.lots).find(item => item.id === document.getElementById("payment-link")?.value);
  const party = document.getElementById("payment-party");
  if (party && record) party.value = direction === "received" ? record.buyer_name : record.seller;
}

function openPaymentForm(recordId = "") {
  const form = document.getElementById("form-payment");
  form.reset();
  document.getElementById("payment-date").value = todayInputFormat();
  document.getElementById("payment-direction").value = direction;
  document.getElementById("payment-mode").value = "cash";
  document.getElementById("payment-form").classList.remove("hidden");
  fillLinkOptions();
  if (recordId) { document.getElementById("payment-link").value = recordId; fillParty(); }
  document.getElementById("payment-form").scrollIntoView({ behavior: "smooth", block: "start" });
}
function closePaymentForm() { document.getElementById("payment-form")?.classList.add("hidden"); document.getElementById("form-payment")?.reset(); }

async function savePayment(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const record = (direction === "received" ? data.sales : data.lots).find(item => item.id === form.get("link_id"));
  const amount = Number(form.get("amount"));
  if (!record || amount <= 0 || amount > balance(record, direction) || !form.get("payment_date")) return showToast("Enter a valid amount within the remaining balance");
  let email;
  try { email = await requireUserEmail(); } catch (error) { return showToast(error.message); }
  const payload = { direction, link_id: record.id, payment_date: String(form.get("payment_date")), amount, mode: String(form.get("mode")), party_name: String(form.get("party_name")).trim(), reference_note: String(form.get("reference_note") || "").trim(), created_by: email, updated_by: email };
  if (!payload.party_name) return showToast("Choose a record with a party name");
  showLoading("Saving payment...");
  try { await payments.createPayment(payload); closePaymentForm(); showToast("Payment saved"); await initPayments(); }
  catch (error) { console.error("Failed to save payment:", error); showToast("Could not save payment"); }
  finally { hideLoading(); }
}

function renderExpenses() {
  const list = document.getElementById("money-expenses-list");
  if (!list) return;
  const visible = data.expenses.filter(expense => !cropFilter || data.lots.find(lot => lot.id === expense.lot_id)?.crop_id === cropFilter || !expense.lot_id);
  document.getElementById("money-expenses-total").textContent = formatINR(visible.reduce((sum, expense) => sum + Number(expense.amount || 0), 0));
  list.innerHTML = visible.map(expense => `<article class="ledger-card"><div class="ledger-card-top"><h3>${escapeHtml(expense.type)}</h3><strong>${formatINR(expense.amount)}</strong></div><p class="list-item-meta">${formatDate(expense.expense_date)} · ${expense.lot_id ? "Linked purchase" : "General expense"}</p>${expense.notes ? `<p>${escapeHtml(expense.notes)}</p>` : ""}</article>`).join("");
}
registerScreenModule("payments", initPayments);
