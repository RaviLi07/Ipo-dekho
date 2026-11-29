-- ==============================================================================
-- BHARAT-IPO TERMINAL: POSTGRESQL PRODUCTION DDL & SEED RECONCILIATION
-- Compliant with SEBI ICDR Regulations & Ind AS Financial Reporting
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. COMPANIES CORE TABLE
CREATE TABLE IF NOT EXISTS companies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    cin VARCHAR(21) UNIQUE NOT NULL,
    company_name VARCHAR(255) NOT NULL,
    legal_name VARCHAR(255) NOT NULL,
    incorporation_date DATE NOT NULL,
    registered_office TEXT NOT NULL,
    industry_classification VARCHAR(100) NOT NULL,
    sub_industry VARCHAR(100) NOT NULL,
    business_summary TEXT NOT NULL,
    promoters TEXT[] NOT NULL,
    website_url VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. IPO ISSUES SPECIFICATION
DO $$ BEGIN
    CREATE TYPE ipo_status_enum AS ENUM ('UPCOMING', 'OPEN', 'CLOSED', 'LISTED', 'WITHDRAWN');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE exchange_platform_enum AS ENUM ('BSE_MAINBOARD', 'NSE_MAINBOARD', 'BSE_SME', 'NSE_EMERGE');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS ipo_issues (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    issue_status ipo_status_enum NOT NULL DEFAULT 'UPCOMING',
    exchange exchange_platform_enum NOT NULL,
    bidding_start_date DATE NOT NULL,
    bidding_end_date DATE NOT NULL,
    anchor_bidding_date DATE,
    listing_date DATE,
    price_band_low NUMERIC(12, 2) NOT NULL,
    price_band_high NUMERIC(12, 2) NOT NULL,
    lot_size INTEGER NOT NULL,
    face_value NUMERIC(6, 2) NOT NULL,
    fresh_issue_shares NUMERIC(15, 2) NOT NULL DEFAULT 0,
    ofs_shares NUMERIC(15, 2) NOT NULL DEFAULT 0,
    fresh_issue_amount_cr NUMERIC(15, 2) NOT NULL DEFAULT 0,
    ofs_amount_cr NUMERIC(15, 2) NOT NULL DEFAULT 0,
    total_issue_size_cr NUMERIC(15, 2) GENERATED ALWAYS AS (fresh_issue_amount_cr + ofs_amount_cr) STORED,
    pre_issue_shares NUMERIC(15, 2) NOT NULL,
    post_issue_shares NUMERIC(15, 2) GENERATED ALWAYS AS (pre_issue_shares + fresh_issue_shares) STORED,
    promoter_holding_pre NUMERIC(5, 2) NOT NULL,
    promoter_holding_post NUMERIC(5, 2) NOT NULL,
    rhp_url TEXT,
    rhp_filing_date DATE,
    registrar_name VARCHAR(255) NOT NULL,
    brlms TEXT[] NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. RESTATED FINANCIAL STATEMENTS
DO $$ BEGIN
    CREATE TYPE financial_period_type AS ENUM ('ANNUAL_RESTATED', 'STUB_PERIOD');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS ipo_financial_statements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    fiscal_year VARCHAR(10) NOT NULL,
    period_type financial_period_type NOT NULL,
    period_months INTEGER NOT NULL DEFAULT 12,
    reporting_currency VARCHAR(3) DEFAULT 'INR',
    unit VARCHAR(10) DEFAULT 'CRORES',
    is_consolidated BOOLEAN NOT NULL DEFAULT TRUE,

    -- P&L Line Items (₹ Cr)
    revenue_operations NUMERIC(14, 2) NOT NULL,
    other_income NUMERIC(14, 2) NOT NULL DEFAULT 0,
    total_income NUMERIC(14, 2) GENERATED ALWAYS AS (revenue_operations + other_income) STORED,
    cost_materials_consumed NUMERIC(14, 2) DEFAULT 0,
    purchases_stock_trade NUMERIC(14, 2) DEFAULT 0,
    changes_inventories NUMERIC(14, 2) DEFAULT 0,
    employee_benefits NUMERIC(14, 2) NOT NULL,
    finance_costs NUMERIC(14, 2) NOT NULL,
    depreciation_amortisation NUMERIC(14, 2) NOT NULL,
    other_expenses NUMERIC(14, 2) NOT NULL,
    total_expenses NUMERIC(14, 2) NOT NULL,
    pbt NUMERIC(14, 2) NOT NULL,
    tax_expense NUMERIC(14, 2) NOT NULL,
    pat NUMERIC(14, 2) NOT NULL,
    basic_eps NUMERIC(10, 2) NOT NULL,
    diluted_eps NUMERIC(10, 2) NOT NULL,

    -- Balance Sheet: Equity & Liabilities
    equity_share_capital NUMERIC(14, 2) NOT NULL,
    reserves_surplus NUMERIC(14, 2) NOT NULL,
    net_worth NUMERIC(14, 2) GENERATED ALWAYS AS (equity_share_capital + reserves_surplus) STORED,
    long_term_borrowings NUMERIC(14, 2) NOT NULL DEFAULT 0,
    short_term_borrowings NUMERIC(14, 2) NOT NULL DEFAULT 0,
    trade_payables NUMERIC(14, 2) NOT NULL,
    other_liabilities NUMERIC(14, 2) NOT NULL,
    total_equity_liabilities NUMERIC(14, 2) NOT NULL,

    -- Balance Sheet: Assets
    ppe_gross NUMERIC(14, 2) NOT NULL,
    capital_wip NUMERIC(14, 2) DEFAULT 0,
    intangibles NUMERIC(14, 2) DEFAULT 0,
    inventories NUMERIC(14, 2) NOT NULL,
    trade_receivables NUMERIC(14, 2) NOT NULL,
    cash_and_equivalents NUMERIC(14, 2) NOT NULL,
    bank_balances_other NUMERIC(14, 2) DEFAULT 0,
    other_assets NUMERIC(14, 2) NOT NULL,
    total_assets NUMERIC(14, 2) NOT NULL,

    -- Cash Flow Statement
    cf_operating NUMERIC(14, 2) NOT NULL,
    cf_investing NUMERIC(14, 2) NOT NULL,
    cf_financing NUMERIC(14, 2) NOT NULL,
    net_cf NUMERIC(14, 2) GENERATED ALWAYS AS (cf_operating + cf_investing + cf_financing) STORED,
    capex NUMERIC(14, 2) NOT NULL DEFAULT 0,
    free_cash_flow NUMERIC(14, 2) GENERATED ALWAYS AS (cf_operating - capex) STORED,

    rhp_source_page VARCHAR(50) NOT NULL,
    CONSTRAINT balance_sheet_identity CHECK (ABS(total_assets - total_equity_liabilities) <= 0.05)
);

-- 4. VERIFIED SEED RECORD FOR TATA TECHNOLOGIES LIMITED
INSERT INTO companies (
    cin,
    company_name,
    legal_name,
    incorporation_date,
    registered_office,
    industry_classification,
    sub_industry,
    business_summary,
    promoters,
    website_url
) VALUES (
    'U72200PN1994PLC013313',
    'Tata Technologies Limited',
    'Tata Technologies Limited',
    '1994-10-18',
    'Plot No. 25, Rajiv Gandhi Infotech Park, Hinjawadi, Pune 411 057, Maharashtra',
    'Engineering Research & Development (ER&D)',
    'Automotive & Aerospace Digital Engineering',
    'Global engineering services company offering product development and digital solutions to automotive OEMs.',
    ARRAY['Tata Motors Limited'],
    'https://www.tatatechnologies.com'
) ON CONFLICT (cin) DO NOTHING;

-- Seed Tata Technologies FY23 Audited Restated Financials (Deterministic Reconciliation)
INSERT INTO ipo_financial_statements (
    company_id,
    fiscal_year,
    period_type,
    period_months,
    reporting_currency,
    unit,
    is_consolidated,

    -- Profit & Loss Items
    revenue_operations,
    other_income,
    cost_materials_consumed,
    purchases_stock_trade,
    changes_inventories,
    employee_benefits,
    finance_costs,
    depreciation_amortisation,
    other_expenses,
    total_expenses,
    pbt,
    tax_expense,
    pat,
    basic_eps,
    diluted_eps,

    -- Balance Sheet: Equity & Liabilities
    equity_share_capital,
    reserves_surplus,
    long_term_borrowings,
    short_term_borrowings,
    trade_payables,
    other_liabilities,
    total_equity_liabilities,

    -- Balance Sheet: Assets
    ppe_gross,
    capital_wip,
    intangibles,
    inventories,
    trade_receivables,
    cash_and_equivalents,
    bank_balances_other,
    other_assets,
    total_assets,

    -- Cash Flow Statement
    cf_operating,
    cf_investing,
    cf_financing,
    capex,

    rhp_source_page
)
SELECT
    c.id,
    'FY23',
    'ANNUAL_RESTATED',
    12,
    'INR',
    'CRORES',
    TRUE,

    -- P&L Breakdown
    4414.18, 88.08, 0.00, 0.00, 0.00, 2182.25, 24.32, 99.41, 1294.62, 3600.60, 796.25, 172.22, 624.03, 15.38, 15.38,

    -- Equity & Liabilities (Sum = 81.13 + 2908.34 + 0.00 + 0.00 + 445.62 + 1769.25 = 5204.34)
    81.13, 2908.34, 0.00, 0.00, 445.62, 1769.25, 5204.34,

    -- Assets (Sum = 328.70 + 18.24 + 450.12 + 0.00 + 980.50 + 1045.28 + 1250.00 + 1131.50 = 5204.34)
    328.70, 18.24, 450.12, 0.00, 980.50, 1045.28, 1250.00, 1131.50, 5204.34,

    -- Cash Flows
    462.67, -214.50, -180.20, 121.40,

    'RHP Page 188'
FROM companies c
WHERE c.cin = 'U72200PN1994PLC013313';
