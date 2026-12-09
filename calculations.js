/**
 * Grain Stock Manager - Calculations Module
 * ALL business logic lives here. No math in screen files.
 * Import functions as needed: import { remainingStock, profitOnSale, ... } from './calculations.js';
 */

/**
 * Calculate remaining stock for a lot (quantity bought - quantity sold)
 * @param {Object} lot - Lot object from DB (must have qty_quintals)
 * @param {Array} sales - Array of sales for this lot
 * @returns {number} Remaining quantity in quintals
 */
export function remainingStock(lot, sales = []) {
  const purchased = numberOrZero(lot?.qty_quintals);
  const sold = sales.reduce((sum, sale) => sum + numberOrZero(sale.quantity_quintals), 0);
  return Math.max(0, purchased - sold);
}

/** Convert a value from a database row or form into a finite number. */
function numberOrZero(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

/** Calculate purchased quintals from bag count and kilograms per bag. */
export function purchaseQuantity(numBags, kgPerBag) {
  const bags = typeof numBags === "object" ? numberOrZero(numBags?.num_bags) : numberOrZero(numBags);
  const kilograms = typeof numBags === "object" ? numberOrZero(numBags?.kg_per_bag) : numberOrZero(kgPerBag);
  return (bags * kilograms) / 100;
}

/** Return the purchase total, using the database generated value when present. */
export function purchaseCost(lot) {
  if (lot?.cost_total !== null && lot?.cost_total !== undefined) return numberOrZero(lot.cost_total);
  return purchaseQuantity(lot) * numberOrZero(lot?.rate_per_quintal);
}

/**
 * Validate a sale against remaining stock
 * @param {Object} lot - Lot object
 * @param {Array} existingSales - Existing sales for this lot
 * @param {number} newSaleQty - Quantity of new sale in quintals
 * @returns {Object} { valid: boolean, available: number, message: string }
 */
export function validateSale(lot, existingSales, newSaleQty) {
  const available = remainingStock(lot, existingSales);
  const qty = parseFloat(newSaleQty) || 0;

  if (qty <= 0) {
    return { valid: false, available, message: 'Sale quantity must be greater than 0' };
  }
  if (qty > available) {
    return { valid: false, available, message: `Cannot sell ${qty} Qtl. Only ${available} Qtl available.` };
  }
  return { valid: true, available, message: 'Valid sale' };
}

/**
 * Calculate cost per quintal for a lot
 * (purchase cost + direct expenses) / quantity_quintals, EXCLUDING godown rent
 * @param {Object} lot - Lot object (must have cost_total, qty_quintals)
 * @param {Array} expenses - Direct expenses linked to this lot
 * @returns {number} Cost per quintal in rupees
 */
export function costPerQuintal(lot, expenses = []) {
  const totalQty = numberOrZero(lot?.qty_quintals) || purchaseQuantity(lot);
  if (totalQty === 0) return 0;

  const lotPurchaseCost = purchaseCost(lot);
  const directExpenses = expenses
    .filter(e => e.lot_id === lot?.id)
    .reduce((sum, e) => sum + numberOrZero(e.amount), 0);

  return (lotPurchaseCost + directExpenses) / totalQty;
}

/**
 * Calculate profit on a single sale
 * revenue - (qty sold × cost per quintal) - godown rent paid
 * @param {Object} sale - Sale object
 * @param {Object} lot - Corresponding lot object
 * @param {Array} expenses - All expenses (to find direct expenses for this lot)
 * @returns {number} Profit in rupees (can be negative for loss)
 */
export function profitOnSale(sale, lot, expenses = []) {
  return saleCalculation(sale, lot, expenses).profit;
}

/** Calculate a sale's revenue, allocated lot cost, rent, and profit together. */
export function saleCalculation(sale, lot, expenses = []) {
  const quantity = numberOrZero(sale?.quantity_quintals);
  const revenue = saleRevenue(sale);
  const costPerQtl = lot ? costPerQuintal(lot, expenses) : 0;
  const costOfGoods = quantity * costPerQtl;
  const rent = numberOrZero(sale?.godown_rent_paid);
  return { revenue, costPerQuintal: costPerQtl, costOfGoods, rent, profit: revenue - costOfGoods - rent };
}

/** Calculate stock, average cost, and accumulated sale profit for one lot. */
export function lotCalculation(lot, sales = [], expenses = []) {
  const lotSales = sales.filter(sale => sale.lot_id === lot?.id);
  return {
    remainingStock: remainingStock(lot, lotSales),
    costPerQuintal: costPerQuintal(lot, expenses),
    soldQuantity: lotSales.reduce((sum, sale) => sum + numberOrZero(sale.quantity_quintals), 0),
    profit: lotSales.reduce((sum, sale) => sum + profitOnSale(sale, lot, expenses), 0)
  };
}

/**
 * Calculate total profit across all sales
 * Sum of sale profits; general expenses (not linked to lots) subtracted for net profit
 * @param {Array} sales - All sales
 * @param {Array} lots - All lots
 * @param {Array} expenses - All expenses
 * @returns {Object} { totalProfit, netProfit, generalExpenses }
 */
export function totalProfit(sales, lots, expenses) {
  // Create lot lookup
  const lotMap = new Map(lots.map(l => [l.id, l]));

  let totalSaleProfit = 0;
  sales.forEach(sale => {
    const lot = lotMap.get(sale.lot_id);
    if (lot) {
      totalSaleProfit += profitOnSale(sale, lot, expenses);
    }
  });

  // General expenses (not linked to any lot)
  const generalExpenses = expenses
    .filter(e => !e.lot_id)
    .reduce((sum, e) => sum + numberOrZero(e.amount), 0);

  const netProfit = totalSaleProfit - generalExpenses;

  return {
    totalProfit: totalSaleProfit,
    generalExpenses,
    netProfit
  };
}

/** Calculate overall and per-crop stock, investment, cost, and sale-profit figures. */
export function ledgerCalculations(crops = [], lots = [], sales = [], expenses = []) {
  const cropStats = new Map(crops.map(crop => [crop.id, {
    cropId: crop.id, cropName: crop.name, purchasedQuantity: 0, sold: 0,
    stock: 0, invested: 0, costPerQuintal: 0, profit: 0
  }]));
  const lotMap = new Map(lots.map(lot => [lot.id, lot]));
  const directExpensesByLot = new Map();
  expenses.forEach(expense => {
    if (expense.lot_id && lotMap.has(expense.lot_id)) {
      const amount = numberOrZero(expense.amount);
      directExpensesByLot.set(expense.lot_id, (directExpensesByLot.get(expense.lot_id) || 0) + amount);
    }
  });

  lots.forEach(lot => {
    const stat = cropStats.get(lot.crop_id);
    if (!stat) return;
    const quantity = numberOrZero(lot.qty_quintals) || purchaseQuantity(lot);
    stat.purchasedQuantity += quantity;
    stat.invested += purchaseCost(lot) + (directExpensesByLot.get(lot.id) || 0);
  });

  sales.forEach(sale => {
    const lot = lotMap.get(sale.lot_id);
    const stat = lot && cropStats.get(lot.crop_id);
    if (!stat) return;
    stat.sold += numberOrZero(sale.quantity_quintals);
    stat.profit += profitOnSale(sale, lot, expenses);
  });

  const cropResults = Array.from(cropStats.values()).map(stat => ({
    ...stat,
    stock: Math.max(0, stat.purchasedQuantity - stat.sold),
    costPerQuintal: stat.purchasedQuantity > 0 ? stat.invested / stat.purchasedQuantity : 0
  }));
  const totalQuantity = cropResults.reduce((sum, stat) => sum + stat.purchasedQuantity, 0);
  const totalInvested = cropResults.reduce((sum, stat) => sum + stat.invested, 0);
  const soldQuantity = cropResults.reduce((sum, stat) => sum + stat.sold, 0);
  const profit = totalProfit(sales, lots, expenses);

  return {
    total: {
      purchasedQuantity: totalQuantity,
      soldQuantity,
      stock: Math.max(0, totalQuantity - soldQuantity),
      invested: totalInvested,
      costPerQuintal: totalQuantity > 0 ? totalInvested / totalQuantity : 0,
      profit: profit.totalProfit,
      netProfit: profit.netProfit
    },
    generalExpenses: profit.generalExpenses,
    crops: cropResults
  };
}

/**
 * Calculate profit grouped by crop
 * @param {Array} sales - All sales
 * @param {Array} lots - All lots
 * @param {Array} crops - All crops
 * @param {Array} expenses - All expenses
 * @returns {Array} Crop-level stock, investment, weighted cost, and sale-profit figures
 */
export function profitByCrop(sales, lots, crops, expenses) {
  return ledgerCalculations(crops, lots, sales, expenses).crops;
}

/**
 * Determine result status for display
 * @param {number} amount - Profit/loss amount
 * @param {boolean} isSold - Whether the item has been sold
 * @returns {Object} { status: string, class: string } - status text and CSS class
 */
export function resultStatus(amount, isSold = true) {
  if (!isSold) {
    return { status: 'Not sold yet', class: 'text-muted' };
  }
  const num = parseFloat(amount) || 0;
  if (num > 0) return { status: 'Profit', class: 'text-success' };
  if (num < 0) return { status: 'Loss', class: 'text-danger' };
  return { status: 'Break-even', class: 'text-warning' };
}

/**
 * Calculate storage days for a lot
 * From purchase date to latest sale date, or today if unsold
 * @param {Object} lot - Lot object
 * @param {Array} sales - Sales for this lot
 * @returns {number} Number of days
 */
export function storageDays(lot, sales = []) {
  const purchaseDate = new Date(lot.purchase_date);
  if (isNaN(purchaseDate.getTime())) return 0;

  if (sales.length === 0) {
    // Unsold - days from purchase to today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffTime = today - purchaseDate;
    return Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
  }

  // Sold - days from purchase to latest sale
  const saleDates = sales.map(s => new Date(s.sale_date)).filter(d => !isNaN(d.getTime()));
  const latestSale = new Date(Math.max(...saleDates));
  const diffTime = latestSale - purchaseDate;
  return Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
}

/** Calculate the total, paid amount, and remaining balance for a sale or purchase. */
export function paymentProgress(record, direction, payments = [], excludedPaymentId = "") {
  const total = direction === "received" ? saleRevenue(record) : purchaseCost(record);
  const paid = payments
    .filter(payment => payment.id !== excludedPaymentId && payment.direction === direction && payment.link_id === record?.id)
    .reduce((sum, payment) => sum + numberOrZero(payment.amount), 0);
  return { total, paid, pending: Math.max(0, total - paid) };
}

/** Calculate pending buyer money and its readable status. */
export function pendingBuyer(sale, payments = []) {
  return paymentStatus(paymentProgress(sale, "received", payments));
}

/** Calculate pending farmer money and its readable status. */
export function pendingFarmer(lot, payments = []) {
  return paymentStatus(paymentProgress(lot, "paid", payments));
}

/** Convert a payment balance into Paid, Part paid, or Pending status. */
function paymentStatus(progress) {
  if (progress.pending <= 0) return { ...progress, status: "Paid", statusClass: "badge-success" };
  if (progress.paid > 0) return { ...progress, status: "Part paid", statusClass: "badge-warning" };
  return { ...progress, status: "Pending", statusClass: "badge-danger" };
}

/**
 * Format number as Indian Rupees (₹1,25,000)
 * @param {number} num - Number to format
 * @returns {string} Formatted string with ₹ symbol
 */
export function formatINR(num) {
  const value = parseFloat(num) || 0;
  // Indian numbering: lakh (1,00,000), crore (1,00,00,000)
  const formatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  });
  return formatter.format(value);
}

/**
 * Format number as compact Indian Rupees (₹1.25L, ₹1.25Cr)
 * @param {number} num - Number to format
 * @returns {string} Formatted compact string
 */
export function formatINRCompact(num) {
  const value = parseFloat(num) || 0;

  if (Math.abs(value) >= 10000000) { // 1 Crore
    return '₹' + (value / 10000000).toFixed(2) + 'Cr';
  }
  if (Math.abs(value) >= 100000) { // 1 Lakh
    return '₹' + (value / 100000).toFixed(2) + 'L';
  }
  if (Math.abs(value) >= 1000) { // 1 Thousand
    return '₹' + (value / 1000).toFixed(1) + 'K';
  }
  return '₹' + value.toFixed(0);
}

/**
 * Format date as DD-MM-YYYY
 * @param {string|Date} date - Date string or Date object
 * @returns {string} Formatted date
 */
export function formatDate(date) {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

/**
 * Format date for input[type="date"] (YYYY-MM-DD)
 * @param {string|Date} date - Date string or Date object
 * @returns {string} Formatted date for HTML date input
 */
export function formatDateInput(date) {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Get today's date as YYYY-MM-DD for input
 * @returns {string}
 */
export function todayInputFormat() {
  return formatDateInput(new Date());
}

/**
 * Calculate sale revenue
 * @param {Object} sale - Sale object
 * @returns {number}
 */
export function saleRevenue(sale) {
  return (parseFloat(sale.quantity_quintals) || 0) * (parseFloat(sale.rate_per_quintal) || 0);
}

/**
 * Calculate lot cost per quintal (simple, from lot only)
 * @param {Object} lot - Lot object
 * @returns {number}
 */
export function lotCostPerQuintal(lot) {
  const totalQty = parseFloat(lot.qty_quintals) || 0;
  if (totalQty === 0) return 0;
  return (parseFloat(lot.cost_total) || 0) / totalQty;
}

/**
 * Get payment status badge class
 * @param {string} status - 'Paid' | 'Part paid' | 'Pending'
 * @returns {string} CSS class
 */
export function paymentStatusClass(status) {
  switch (status) {
    case 'Paid': return 'badge-success';
    case 'Part paid': return 'badge-warning';
    case 'Pending': return 'badge-danger';
    default: return 'badge-muted';
  }
}

/**
 * Get profit status badge class
 * @param {number} profit - Profit amount
 * @returns {string} CSS class
 */
export function profitStatusClass(profit) {
  const num = parseFloat(profit) || 0;
  if (num > 0) return 'badge-success';
  if (num < 0) return 'badge-danger';
  return 'badge-warning';
}
