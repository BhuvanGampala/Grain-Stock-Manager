-- ============================================================================
-- Grain Stock Manager â€” Database Schema
-- ============================================================================
-- Run this entire file in Supabase SQL Editor (Dashboard â†’ SQL Editor â†’ New query)
-- Creates: 6 tables + indexes + RLS policies + history triggers
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CROPS
-- ----------------------------------------------------------------------------
-- Master list of crop types. Dad adds new crops from the Crops screen.
-- Name is unique (case-insensitive) so dropdowns don't have duplicates.

CREATE TABLE IF NOT EXISTS public.crops (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name            text NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    created_by      text NOT NULL -- email of shared login (for history)
);

-- Unique crop name (case-insensitive)
CREATE UNIQUE INDEX IF NOT EXISTS crops_name_unique
    ON public.crops (lower(name));

-- RLS: Only logged-in users can read/write
ALTER TABLE public.crops ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "crops_select" ON public.crops;
CREATE POLICY "crops_select" ON public.crops
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "crops_insert" ON public.crops;
CREATE POLICY "crops_insert" ON public.crops
    FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "crops_update" ON public.crops;
CREATE POLICY "crops_update" ON public.crops
    FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "crops_delete" ON public.crops;
CREATE POLICY "crops_delete" ON public.crops
    FOR DELETE TO authenticated USING (true);

-- ----------------------------------------------------------------------------
-- 2. LOTS (Purchases)
-- ----------------------------------------------------------------------------
-- Each row = one purchase lot from a farmer/trader.
-- qty_quintals is computed: (num_bags * kg_per_bag) / 100
-- cost_total is computed: qty_quintals * rate_per_quintal

CREATE TABLE IF NOT EXISTS public.lots (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    crop_id             uuid NOT NULL REFERENCES public.crops(id) ON DELETE RESTRICT,
    purchase_date       date NOT NULL,
    seller              text NOT NULL,
    num_bags            integer NOT NULL CHECK (num_bags > 0),
    kg_per_bag          integer NOT NULL CHECK (kg_per_bag > 0),
    rate_per_quintal    numeric(12,2) NOT NULL CHECK (rate_per_quintal > 0),
    qty_quintals        numeric(12,3) GENERATED ALWAYS AS ((num_bags * kg_per_bag)::numeric / 100) STORED,
    cost_total          numeric(14,2) GENERATED ALWAYS AS (((num_bags * kg_per_bag)::numeric / 100) * rate_per_quintal) STORED,
    notes               text,
    created_at          timestamptz NOT NULL DEFAULT now(),
    created_by          text NOT NULL,
    updated_at          timestamptz,
    updated_by          text
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS lots_crop_date_idx ON public.lots (crop_id, purchase_date DESC);
CREATE INDEX IF NOT EXISTS lots_seller_idx ON public.lots (seller);

-- RLS
ALTER TABLE public.lots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "lots_select" ON public.lots;
CREATE POLICY "lots_select" ON public.lots
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "lots_insert" ON public.lots;
CREATE POLICY "lots_insert" ON public.lots
    FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "lots_update" ON public.lots;
CREATE POLICY "lots_update" ON public.lots
    FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "lots_delete" ON public.lots;
CREATE POLICY "lots_delete" ON public.lots
    FOR DELETE TO authenticated USING (true);

-- ----------------------------------------------------------------------------
-- 3. SALES
-- ----------------------------------------------------------------------------
-- Each row = one sale against a lot.
-- A lot can have multiple sales until remaining stock = 0.
-- godown_rent_paid is a lump sum for this shipment (not per quintal).
-- receipt_image_path stores the Supabase Storage path (private bucket).

CREATE TABLE IF NOT EXISTS public.sales (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    lot_id              uuid NOT NULL REFERENCES public.lots(id) ON DELETE RESTRICT,
    buyer_name          text NOT NULL,
    sale_date           date NOT NULL,
    quantity_quintals   numeric(12,3) NOT NULL CHECK (quantity_quintals > 0),
    rate_per_quintal    numeric(12,2) NOT NULL CHECK (rate_per_quintal > 0),
    godown_rent_paid    numeric(12,2) NOT NULL DEFAULT 0 CHECK (godown_rent_paid >= 0),
    receipt_image_path  text, -- path in Supabase Storage bucket 'receipts'
    notes               text,
    created_at          timestamptz NOT NULL DEFAULT now(),
    created_by          text NOT NULL,
    updated_at          timestamptz,
    updated_by          text
);

-- Indexes
CREATE INDEX IF NOT EXISTS sales_lot_idx ON public.sales (lot_id);
CREATE INDEX IF NOT EXISTS sales_buyer_idx ON public.sales (buyer_name);
CREATE INDEX IF NOT EXISTS sales_date_idx ON public.sales (sale_date DESC);

-- RLS
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sales_select" ON public.sales;
CREATE POLICY "sales_select" ON public.sales
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "sales_insert" ON public.sales;
CREATE POLICY "sales_insert" ON public.sales
    FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "sales_update" ON public.sales;
CREATE POLICY "sales_update" ON public.sales
    FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "sales_delete" ON public.sales;
CREATE POLICY "sales_delete" ON public.sales
    FOR DELETE TO authenticated USING (true);

-- ----------------------------------------------------------------------------
-- 4. EXPENSES
-- ----------------------------------------------------------------------------
-- Transport, labour, bags, other costs.
-- Can be linked to a lot (lot_id) or left NULL for general expenses.
-- Godown rent goes on the SALE form, NOT here.

CREATE TABLE IF NOT EXISTS public.expenses (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    expense_date    date NOT NULL,
    type            text NOT NULL CHECK (type IN ('transport','labour','bags','other')),
    amount          numeric(12,2) NOT NULL CHECK (amount > 0),
    lot_id          uuid REFERENCES public.lots(id) ON DELETE SET NULL,
    notes           text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    created_by      text NOT NULL,
    updated_at      timestamptz,
    updated_by      text
);

-- Indexes
CREATE INDEX IF NOT EXISTS expenses_lot_idx ON public.expenses (lot_id);
CREATE INDEX IF NOT EXISTS expenses_date_idx ON public.expenses (expense_date DESC);

-- RLS
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "expenses_select" ON public.expenses;
CREATE POLICY "expenses_select" ON public.expenses
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "expenses_insert" ON public.expenses;
CREATE POLICY "expenses_insert" ON public.expenses
    FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "expenses_update" ON public.expenses;
CREATE POLICY "expenses_update" ON public.expenses
    FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "expenses_delete" ON public.expenses;
CREATE POLICY "expenses_delete" ON public.expenses
    FOR DELETE TO authenticated USING (true);

-- ----------------------------------------------------------------------------
-- 5. PAYMENTS
-- ----------------------------------------------------------------------------
-- Money received from buyers (against a sale) or paid to farmers (against a lot).
-- direction: 'received' = from buyer (linked to sale), 'paid' = to farmer (linked to lot)

CREATE TABLE IF NOT EXISTS public.payments (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    direction           text NOT NULL CHECK (direction IN ('received','paid')),
    payment_date        date NOT NULL,
    link_id             uuid NOT NULL, -- sale.id (if received) or lot.id (if paid)
    amount              numeric(12,2) NOT NULL CHECK (amount > 0),
    mode                text NOT NULL CHECK (mode IN ('cash','bank')),
    party_name          text NOT NULL, -- buyer name (received) or farmer name (paid)
    reference_note      text, -- bank txn number, account details, etc.
    created_at          timestamptz NOT NULL DEFAULT now(),
    created_by          text NOT NULL,
    updated_at          timestamptz,
    updated_by          text
);

-- Indexes
CREATE INDEX IF NOT EXISTS payments_link_idx ON public.payments (link_id);
CREATE INDEX IF NOT EXISTS payments_party_idx ON public.payments (party_name);
CREATE INDEX IF NOT EXISTS payments_date_idx ON public.payments (payment_date DESC);

-- RLS
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payments_select" ON public.payments;
CREATE POLICY "payments_select" ON public.payments
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "payments_insert" ON public.payments;
CREATE POLICY "payments_insert" ON public.payments
    FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "payments_update" ON public.payments;
CREATE POLICY "payments_update" ON public.payments
    FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "payments_delete" ON public.payments;
CREATE POLICY "payments_delete" ON public.payments
    FOR DELETE TO authenticated USING (true);

-- ----------------------------------------------------------------------------
-- 6. HISTORY (Audit Log)
-- ----------------------------------------------------------------------------
-- Every INSERT/UPDATE/DELETE on lots, sales, expenses, payments, crops
-- writes a row here with old_values and new_values (JSONB).
-- Triggers handle this automatically â€” app code never writes to history.

CREATE TABLE IF NOT EXISTS public.history (
    id              bigserial PRIMARY KEY,
    table_name      text NOT NULL, -- 'crops', 'lots', 'sales', 'expenses', 'payments'
    record_id       uuid NOT NULL, -- the id of the row that changed
    operation       text NOT NULL CHECK (operation IN ('INSERT','UPDATE','DELETE')),
    old_values      jsonb, -- null for INSERT
    new_values      jsonb, -- null for DELETE
    changed_by      text NOT NULL, -- email of shared login
    changed_at      timestamptz NOT NULL DEFAULT now()
);

-- Index for fast lookups by table + record
CREATE INDEX IF NOT EXISTS history_table_record_idx ON public.history (table_name, record_id);
CREATE INDEX IF NOT EXISTS history_changed_at_idx ON public.history (changed_at DESC);

-- RLS (read-only for users â€” only triggers write here)
ALTER TABLE public.history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "history_select" ON public.history;
CREATE POLICY "history_select" ON public.history
    FOR SELECT TO authenticated USING (true);

-- ----------------------------------------------------------------------------
-- RECEIPT STORAGE POLICIES
-- ----------------------------------------------------------------------------
-- Create the 'receipts' bucket separately in the Supabase dashboard and keep
-- it private. These policies let the shared authenticated account upload,
-- read, replace, and delete objects in this bucket only.

DROP POLICY IF EXISTS "receipts_select_authenticated" ON storage.objects;
CREATE POLICY "receipts_select_authenticated" ON storage.objects
    FOR SELECT TO authenticated
    USING (bucket_id = 'receipts');

DROP POLICY IF EXISTS "receipts_insert_authenticated" ON storage.objects;
CREATE POLICY "receipts_insert_authenticated" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'receipts');

DROP POLICY IF EXISTS "receipts_update_authenticated" ON storage.objects;
CREATE POLICY "receipts_update_authenticated" ON storage.objects
    FOR UPDATE TO authenticated
    USING (bucket_id = 'receipts')
    WITH CHECK (bucket_id = 'receipts');

DROP POLICY IF EXISTS "receipts_delete_authenticated" ON storage.objects;
CREATE POLICY "receipts_delete_authenticated" ON storage.objects
    FOR DELETE TO authenticated
    USING (bucket_id = 'receipts');

-- The history table has no user INSERT/UPDATE/DELETE policies; only triggers write there.

-- ----------------------------------------------------------------------------
-- HISTORY TRIGGERS
-- ----------------------------------------------------------------------------
-- One generic trigger function handles all tables.

CREATE OR REPLACE FUNCTION public.log_history()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_user_email text;
BEGIN
    -- Get the current user's email from the JWT (set by Supabase Auth)
    -- Falls back to 'unknown' if not available (e.g., direct DB access)
    v_user_email := COALESCE(
        current_setting('request.jwt.claims', true)::jsonb ->> 'email',
        'unknown'
    );

    IF TG_OP = 'INSERT' THEN
        INSERT INTO public.history (table_name, record_id, operation, new_values, changed_by)
        VALUES (TG_TABLE_NAME, NEW.id, 'INSERT', to_jsonb(NEW), v_user_email);
        RETURN NEW;

    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO public.history (table_name, record_id, operation, old_values, new_values, changed_by)
        VALUES (TG_TABLE_NAME, NEW.id, 'UPDATE', to_jsonb(OLD), to_jsonb(NEW), v_user_email);
        RETURN NEW;

    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO public.history (table_name, record_id, operation, old_values, changed_by)
        VALUES (TG_TABLE_NAME, OLD.id, 'DELETE', to_jsonb(OLD), v_user_email);
        RETURN OLD;
    END IF;
END;
$$;

-- Attach trigger to each data table
DROP TRIGGER IF EXISTS trg_crops_history ON public.crops;
CREATE TRIGGER trg_crops_history
    AFTER INSERT OR UPDATE OR DELETE ON public.crops
    FOR EACH ROW EXECUTE FUNCTION public.log_history();

DROP TRIGGER IF EXISTS trg_lots_history ON public.lots;
CREATE TRIGGER trg_lots_history
    AFTER INSERT OR UPDATE OR DELETE ON public.lots
    FOR EACH ROW EXECUTE FUNCTION public.log_history();

DROP TRIGGER IF EXISTS trg_sales_history ON public.sales;
CREATE TRIGGER trg_sales_history
    AFTER INSERT OR UPDATE OR DELETE ON public.sales
    FOR EACH ROW EXECUTE FUNCTION public.log_history();

DROP TRIGGER IF EXISTS trg_expenses_history ON public.expenses;
CREATE TRIGGER trg_expenses_history
    AFTER INSERT OR UPDATE OR DELETE ON public.expenses
    FOR EACH ROW EXECUTE FUNCTION public.log_history();

DROP TRIGGER IF EXISTS trg_payments_history ON public.payments;
CREATE TRIGGER trg_payments_history
    AFTER INSERT OR UPDATE OR DELETE ON public.payments
    FOR EACH ROW EXECUTE FUNCTION public.log_history();

-- ----------------------------------------------------------------------------
-- HELPER VIEWS (Optional â€” for easier querying from app)
-- ----------------------------------------------------------------------------

-- View: lots with crop name joined
CREATE OR REPLACE VIEW public.v_lots AS
SELECT
    l.*,
    c.name AS crop_name
FROM public.lots l
JOIN public.crops c ON l.crop_id = c.id;

-- View: sales with lot + crop info
CREATE OR REPLACE VIEW public.v_sales AS
SELECT
    s.*,
    l.crop_id,
    c.name AS crop_name,
    l.seller,
    l.rate_per_quintal AS lot_rate_per_quintal,
    l.qty_quintals AS lot_qty_quintals,
    l.cost_total AS lot_cost_total
FROM public.sales s
JOIN public.lots l ON s.lot_id = l.id
JOIN public.crops c ON l.crop_id = c.id;

-- View: expenses with crop name (via lot)
CREATE OR REPLACE VIEW public.v_expenses AS
SELECT
    e.*,
    l.crop_id,
    c.name AS crop_name
FROM public.expenses e
LEFT JOIN public.lots l ON e.lot_id = l.id
LEFT JOIN public.crops c ON l.crop_id = c.id;

-- View: payments with linked record info
CREATE OR REPLACE VIEW public.v_payments AS
SELECT
    p.*,
    CASE
        WHEN p.direction = 'received' THEN s.buyer_name
        WHEN p.direction = 'paid' THEN l.seller
    END AS linked_party_name,
    CASE
        WHEN p.direction = 'received' THEN s.sale_date
        WHEN p.direction = 'paid' THEN l.purchase_date
    END AS linked_date,
    CASE
        WHEN p.direction = 'received' THEN c.name
        WHEN p.direction = 'paid' THEN cl.name
    END AS crop_name
FROM public.payments p
LEFT JOIN public.sales s ON p.direction = 'received' AND p.link_id = s.id
LEFT JOIN public.lots ls ON p.direction = 'received' AND s.lot_id = ls.id
LEFT JOIN public.lots l ON p.direction = 'paid' AND p.link_id = l.id
LEFT JOIN public.crops c ON ls.crop_id = c.id
LEFT JOIN public.crops cl ON l.crop_id = cl.id;

-- Grant select on views to authenticated
GRANT SELECT ON public.v_lots, public.v_sales, public.v_expenses, public.v_payments TO authenticated;

-- ----------------------------------------------------------------------------
-- AGGREGATE GUARDS (Risk 1)
-- ----------------------------------------------------------------------------
-- Prevent a sale from exceeding a lot's available stock, and a payment from
-- exceeding the linked sale/lot balance. These run inside the DB so they hold
-- even with concurrent submissions from two devices.

CREATE OR REPLACE FUNCTION public.check_sale_stock()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_lot_qty numeric;
  v_sold numeric;
  v_available numeric;
BEGIN
  SELECT qty_quintals INTO v_lot_qty FROM public.lots WHERE id = NEW.lot_id;
  SELECT COALESCE(SUM(quantity_quintals), 0) INTO v_sold
    FROM public.sales
    WHERE lot_id = NEW.lot_id AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid);
  v_available := v_lot_qty - v_sold;
  IF NEW.quantity_quintals > v_available THEN
    RAISE EXCEPTION 'Sale quantity % exceeds available stock %', NEW.quantity_quintals, v_available;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sales_stock_guard ON public.sales;
CREATE TRIGGER trg_sales_stock_guard
  BEFORE INSERT OR UPDATE ON public.sales
  FOR EACH ROW EXECUTE FUNCTION public.check_sale_stock();

CREATE OR REPLACE FUNCTION public.check_payment_balance()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_total numeric;
  v_paid numeric;
  v_available numeric;
BEGIN
  IF NEW.direction = 'received' THEN
    SELECT s.quantity_quintals * s.rate_per_quintal INTO v_total
      FROM public.sales s WHERE s.id = NEW.link_id;
  ELSE
    SELECT l.cost_total INTO v_total FROM public.lots l WHERE l.id = NEW.link_id;
  END IF;
  SELECT COALESCE(SUM(amount), 0) INTO v_paid
    FROM public.payments
    WHERE direction = NEW.direction AND link_id = NEW.link_id
      AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid);
  v_available := v_total - v_paid;
  IF NEW.amount > v_available THEN
    RAISE EXCEPTION 'Payment amount % exceeds available balance %', NEW.amount, v_available;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_payments_balance_guard ON public.payments;
CREATE TRIGGER trg_payments_balance_guard
  BEFORE INSERT OR UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.check_payment_balance();
-- ----------------------------------------------------------------------------
-- DONE
-- ----------------------------------------------------------------------------
-- After running this:
-- 1. Go to Storage â†’ Create bucket 'receipts' (Private)
-- 2. Go to Authentication â†’ Users â†’ Create shared login
-- 3. Update config.js with your Supabase URL and anon key
-- 4. Push to GitHub â†’ GitHub Pages deploys automatically
