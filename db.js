/**
 * Grain Stock Manager - Database Layer (Supabase CRUD)
 * All Supabase operations go through this single module.
 * Exported as a named object with functions for each table.
 */

// Initialize Supabase client - will be set by app.js after config.js is loaded
let supabase;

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
    const { data, error } = await supabase
      .from('crops')
      .select('*')
      .order('name');
    if (error) throw error;
    return data;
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
    const { data, error } = await supabase
      .from('lots')
      .select('*')
      .order('purchase_date', { ascending: false });
    if (error) throw error;
    return data;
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
    const { data, error } = await supabase
      .from('sales')
      .select('*')
      .order('sale_date', { ascending: false });
    if (error) throw error;
    return data;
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
    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .order('expense_date', { ascending: false });
    if (error) throw error;
    return data;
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
    const { data, error } = await supabase
      .from('payments')
      .select('*')
      .order('payment_date', { ascending: false });
    if (error) throw error;
    return data;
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
    const { data, error } = await supabase
      .from('history')
      .select('*')
      .order('changed_at', { ascending: false });
    if (error) throw error;
    return data;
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
    // Get total purchased quantity (qty_quintals from lots table)
    const { data: lotData, error: lotError } = await supabase
      .from('lots')
      .select('qty_quintals')
      .eq('id', lotId)
      .single();

    if (lotError) throw lotError;
    const purchased = parseFloat(lotData.qty_quintals) || 0;

    // Get total sold quantity
    const { data: salesData, error: salesError } = await supabase
      .from('sales')
      .select('quantity_quintals')
      .eq('lot_id', lotId);

    if (salesError) throw salesError;
    const sold = salesData ? (salesData.reduce((sum, sale) => sum + parseFloat(sale.quantity_quintals), 0)) : 0;

    return purchased - sold;
  },

  /**
   * Calculate total profit across all sales
   * @returns {Promise<number>} Total profit in rupees
   */
  async totalProfit() {
    const { data, error } = await supabase
      .from('sales')
      .select('quantity_quintals, rate_per_quintal, godown_rent_paid');
    if (error) throw error;

    let totalProfit = 0;
    data.forEach(sale => {
      const revenue = parseFloat(sale.quantity_quintals) * parseFloat(sale.rate_per_quintal);
      const cogs = parseFloat(sale.quantity_quintals) *
        ( // Simplified: assume cost per quintal is avg of lot cost
          (sale.lot_cost_total || 0) /
          (sale.lot_qty_quintals || 1)
        );
      const profit = revenue - cogs - parseFloat(sale.godown_rent_paid);
      totalProfit += profit;
    });

    return totalProfit;
  }
};
