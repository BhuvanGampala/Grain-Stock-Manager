import test from "node:test";
import assert from "node:assert/strict";
import {
  remainingStock,
  purchaseQuantity,
  purchaseCost,
  validateSale,
  costPerQuintal,
  profitOnSale,
  saleCalculation,
  lotCalculation,
  ledgerCalculations,
  totalProfit,
  profitByCrop,
  pendingBuyer,
  pendingFarmer,
  formatINR,
  formatDate
} from "../calculations.js";

const crop = { id: "crop-1", name: "Maize" };
const lot = {
  id: "lot-1", crop_id: crop.id, qty_quintals: 100, cost_total: 200000,
  purchase_date: "2026-12-01", seller: "Farmer"
};
const sale = {
  id: "sale-1", lot_id: lot.id, quantity_quintals: 40,
  rate_per_quintal: 2300, godown_rent_paid: 800,
  sale_date: "2026-12-05"
};
const expenses = [
  { id: "expense-1", lot_id: lot.id, amount: 5000 },
  { id: "expense-2", lot_id: null, amount: 6000 }
];
const payments = [
  { direction: "received", link_id: sale.id, amount: 50000 },
  { direction: "paid", link_id: lot.id, amount: 120000 }
];

test("remaining stock and sale validation respect lot quantity", () => {
  assert.equal(remainingStock(lot, [sale]), 60);
  assert.deepEqual(validateSale(lot, [sale], 60), { valid: true, available: 60, message: "Valid sale" });
  assert.equal(validateSale(lot, [sale], 61).valid, false);
  assert.equal(validateSale(lot, [sale], 0).valid, false);
});

test("purchase calculations convert bags and kilograms into quintals and cost", () => {
  assert.equal(purchaseQuantity(200, 50), 100);
  assert.equal(purchaseQuantity({ num_bags: 200, kg_per_bag: 50 }), 100);
  assert.equal(purchaseCost({ num_bags: 200, kg_per_bag: 50, rate_per_quintal: 2000 }), 200000);
  assert.equal(purchaseQuantity(0, 50), 0);
});

test("cost per quintal and sale profit include direct expenses and rent", () => {
  assert.equal(costPerQuintal(lot, expenses), 2050);
  assert.equal(profitOnSale(sale, lot, expenses), 9200);
});

test("sale and lot breakdowns share the complete Stage 5 calculation", () => {
  assert.deepEqual(saleCalculation(sale, lot, expenses), {
    revenue: 92000,
    costPerQuintal: 2050,
    costOfGoods: 82000,
    rent: 800,
    profit: 9200
  });
  assert.deepEqual(lotCalculation(lot, [sale], expenses), {
    remainingStock: 60,
    costPerQuintal: 2050,
    soldQuantity: 40,
    profit: 9200
  });
});

test("profit summary separates trading profit from general expenses", () => {
  assert.deepEqual(totalProfit([sale], [lot], expenses), {
    totalProfit: 9200,
    generalExpenses: 6000,
    netProfit: 3200
  });
});

test("crop summary reports remaining stock, invested amount, sales, and profit", () => {
  const [summary] = profitByCrop([sale], [lot], [crop], expenses);
  assert.equal(summary.cropName, "Maize");
  assert.equal(summary.stock, 60);
  assert.equal(summary.invested, 205000);
  assert.equal(summary.sold, 40);
  assert.equal(summary.profit, 9200);
});

test("ledger summary reports weighted total and per-crop figures without assigning general expenses to a crop", () => {
  const summary = ledgerCalculations([crop], [lot], [sale], expenses);
  assert.deepEqual(summary.total, {
    purchasedQuantity: 100,
    soldQuantity: 40,
    stock: 60,
    invested: 205000,
    costPerQuintal: 2050,
    profit: 9200,
    netProfit: 3200
  });
  assert.equal(summary.generalExpenses, 6000);
  assert.deepEqual(summary.crops[0], {
    cropId: crop.id,
    cropName: crop.name,
    purchasedQuantity: 100,
    sold: 40,
    stock: 60,
    invested: 205000,
    costPerQuintal: 2050,
    profit: 9200
  });
});

test("buyer and farmer balances subtract linked payments", () => {
  assert.equal(pendingBuyer(sale, payments).pending, 42000);
  assert.equal(pendingFarmer(lot, payments).pending, 80000);
});

test("Indian currency and display date formats are stable", () => {
  assert.equal(formatINR(125000), "₹1,25,000");
  assert.equal(formatDate("2026-12-08"), "08-12-2026");
});
