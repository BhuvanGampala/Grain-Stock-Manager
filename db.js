/**
 * Grain Stock Manager - Database Layer (Supabase CRUD)
 * All Supabase operations go through this single module.
 * Exported as a named object with functions for each table.
 */

import { remainingStock as calculateRemainingStock, totalProfit as calculateTotalProfit } from "./calculations.js";

// Initialize Supabase client - will be set by app.js after config.js is loaded
let supabase;
const PAGE_SIZE = 1000;
// Supabase caps single responses (default 1000 rows). Fetch all rows in pages so
// lists, dashboard math, and balances never silently omit records as the ledger grows.
async function fetchAllRows(table, orderColumn, ascending = false) {
  const rows = [];
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .order(orderColumn, { ascending })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return rows;
}
// Set Supabase client (called once from app.js)
export const setSupabase = (client) => {
  supabase = client;
};

// Crops CRUD operations
export const crops = {
  async createCrop(cropData) {
    const { data, error } = await supabase
      .from('crops')
      .insert(cropData)
      .select('*');
    if (error) throw error;
    return data[0];
  },

  async getAllCrops() {
    return fetchAllRows('crops', 'name', true);
  },

  async getCropById(id) {
    const { data, error } = await supabase
      .from('crops')
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data;
  },

  async updateCrop(id, cropData) {
    const { data, error } = await supabase
      .from('crops')
      .update(cropData)
      .eq('id', id)
      .select('*');
    if (error) throw error;
    return data[0];
  },

  async deleteCrop(id) {
    const { error } = await supabase
      .from('crops')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }
};

// Lots CRUD operations
export const lots = {
  async createLot(lotData) {
    const { data, error } = await supabase
      .from('lots')
      .insert(lotData)
      .select('*');
    if (error) throw error;
    return data[0];
  },

  async getAllLots() {
    return fetchAllRows('lots', 'purchase_date', false);
  },

  async getLotById(id) {
    const { data, error } = await supabase
      .from('lots')
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data;
  },

  async updateLot(id, lotData) {
    const { data, error } = await supabase
      .from('lots')
      .update(lotData)
      .eq('id', id)
      .select('*');
    if (error) throw error;
    return data[0];
  },

  async deleteLot(id) {
    const { error } = await supabase
      .from('lots')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }
};

// Sales CRUD operations
export const sales = {
  async createSale(saleData) {
    const { data, error } = await supabase
      .from('sales')
      .insert(saleData)
      .select('*');
    if (error) throw error;
    return data[0];
  },

  async getAllSales() {
    return fetchAllRows('sales', 'sale_date', false);
  },

  async getSaleById(id) {
    const { data, error } = await supabase
      .from('sales')
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data;
  },

  async updateSale(id, saleData) {
    const { data, error } = await supabase
      .from('sales')
      .update(saleData)
      .eq('id', id)
      .select('*');
    if (error) throw error;
    return data[0];
  },

  async deleteSale(id) {
    const { error } = await supabase
      .from('sales')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }
};

// Expenses CRUD operations
export const expenses = {
  async createExpense(expenseData) {
    const { data, error } = await supabase
      .from('expenses')
      .insert(expenseData)
      .select('*');
    if (error) throw error;
    return data[0];
  },

  async getAllExpenses() {
    return fetchAllRows('expenses', 'expense_date', false);
  },

  async getExpenseById(id) {
    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data;
  },

  async updateExpense(id, expenseData) {
    const { data, error } = await supabase
      .from('expenses')
      .update(expenseData)
      .eq('id', id)
      .select('*');
    if (error) throw error;
    return data[0];
  },

  async deleteExpense(id) {
    const { error } = await supabase
      .from('expenses')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }
};

// Payments CRUD operations
export const payments = {
  async createPayment(paymentData) {
    const { data, error } = await supabase
      .from('payments')
      .insert(paymentData)
      .select('*');
    if (error) throw error;
    return data[0];
  },

  async getAllPayments() {
    return fetchAllRows('payments', 'payment_date', false);
  },

  async getPaymentById(id) {
    const { data, error } = await supabase
      .from('payments')
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data;
  },

  async updatePayment(id, paymentData) {
    const { data, error } = await supabase
      .from('payments')
      .update(paymentData)
      .eq('id', id)
      .select('*');
    if (error) throw error;
    return data[0];
  },

  async deletePayment(id) {
    const { error } = await supabase
      .from('payments')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }
};

// Read-only audit trail written by database triggers.
export const history = {
  async getAllHistory() {
    return fetchAllRows('history', 'changed_at', false);
  }
};

// Helper functions for common operations
export const helpers = {
  /**
   * Calculate remaining stock for a lot (quantity bought - quantity sold)
   * @param {string} lotId - The lot ID
   * @returns {Promise<number>} Remaining quantity in quintals
   */
  async remainingStock(lotId) {
    const { data: lotData, error: lotError } = await supabase
      .from('lots')
      .select('*')
      .eq('id', lotId)
      .single();

    if (lotError) throw lotError;
    const { data: salesData, error: salesError } = await supabase
      .from('sales')
      .select('lot_id, quantity_quintals')
      .eq('lot_id', lotId);

    if (salesError) throw salesError;
    return calculateRemainingStock(lotData, salesData || []);
  },

  /**
   * Calculate total profit across all sales
   * @returns {Promise<number>} Total profit in rupees
   */
  async totalProfit() {
    const [salesData, lotsData, expensesData] = await Promise.all([
      fetchAllRows('sales', 'sale_date', false),
      fetchAllRows('lots', 'purchase_date', false),
      fetchAllRows('expenses', 'expense_date', false)
    ]);
    return calculateTotalProfit(salesData || [], lotsData || [], expensesData || []).totalProfit;
  }
};
