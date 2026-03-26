import psycopg2

conn = psycopg2.connect(
    host="127.0.0.1",
    port=5433,
    dbname="aswa_accounting",
    user="appuser",
    password="AswaApp2026!"
)
cur = conn.cursor()

# Prisma-expected columns per table (column_name -> prisma_field_name)
# Using the @map column names from Prisma schema, or field name if no @map
prisma_tables = {
    "bills": [
        "id", "bill_number", "vendor", "date", "due_date", "subtotal", "tax", "total",
        "amount_paid", "status", "notes", "principal_id", "expense_code", "currency",
        "exchange_rate", "functional_amount", "version", "created_at", "updated_at"
    ],
    "submissions": [
        "id", "submission_id_display", "unique_submission_id", "submission_date",
        "fa_adviser_name", "far_adviser_name", "aa_adviser_name", "selling_adviser_name",
        "selling_adviser_rank", "reference_or_certificate_no", "client_contact_category",
        "client_name", "transaction_type", "principal_id", "business_code",
        "coverage_start_date", "coverage_end_date", "coverage_period", "coverage_frequency",
        "product_category", "total_contribution", "total_commission_receivable",
        "commission_year", "journal_ref", "commission_status", "confirmed_date",
        "is_deleted", "version", "created_at", "updated_at"
    ],
    "principals": [
        "id", "code", "name", "type", "notes", "bnm_license_type", "product_categories",
        "agreement_date", "payment_term_days", "is_active", "submission_count",
        "total_contribution", "created_at", "updated_at"
    ],
    "advisers": [
        "id", "name", "email", "phone", "current_rank", "roles", "license_number",
        "aa_licensed", "far_licensed", "aa_commission_split_pct", "far_commission_split_pct",
        "total_adviser_split_pct", "fa_aswa_retention_pct", "override_role", "introducer_id",
        "supervisor_id", "aa_appointment_date", "far_appointment_date", "principal_ids",
        "notes", "total_sales", "is_active", "created_at", "updated_at"
    ],
    "clients": [
        "id", "name", "reference_no", "email", "phone", "category", "principal_ids",
        "address", "notes", "total_policies", "total_contribution", "is_active",
        "adviser_id", "created_at", "updated_at"
    ],
    "invoices": [
        "id", "invoice_number", "client", "client_id", "date", "due_date", "subtotal",
        "tax", "total", "amount_paid", "status", "notes", "document_type", "principal_id",
        "policy_number", "class_of_business", "inception_date", "expiry_date", "sum_insured",
        "stamp_duty", "currency", "exchange_rate", "functional_amount", "remittance_status",
        "remitted_date", "remitted_amount", "original_document_id", "original_document_number",
        "version", "created_at", "updated_at"
    ],
    "payments": [
        "id", "date", "reference", "invoice_id", "invoice_number", "from_to", "method",
        "amount", "status", "notes", "bank_code", "payment_category", "currency",
        "exchange_rate", "functional_amount", "version", "created_at", "updated_at"
    ],
    "journal_entries": [
        "id", "date", "reference", "description", "total_debit", "total_credit", "status",
        "reversal_of", "reversed_by_ref", "is_auto_reversing", "source_type", "source_id",
        "version", "created_by", "approved_by", "approved_at", "created_at", "updated_at"
    ],
    "accounting_periods": [
        "id", "year", "month", "status", "closed_at", "closed_by", "reopened_at",
        "reopened_by", "mbb_reconciled", "rhb_reconciled"
    ],
    "accounts": [
        "id", "code", "name", "type", "subtype", "description", "is_active",
        "created_at", "updated_at"
    ],
    "commission_schedules": [
        "id", "principal_id", "product_code", "product_name", "line_type",
        "product_category", "coverage_frequency", "has_bsc", "comm_y1", "comm_y2",
        "comm_y3", "comm_y4", "comm_y5", "comm_y6", "effective_from", "effective_to",
        "submission_count", "created_at", "updated_at"
    ],
    # Additional tables that may also be queried
    "remittances": [
        "id", "remittance_number", "principal_id", "date", "total_amount", "status",
        "notes", "bank_code", "currency", "exchange_rate", "functional_amount",
        "version", "created_at", "updated_at"
    ],
    "users": [
        "id", "email", "password_hash", "name", "role", "is_active", "created_at", "updated_at"
    ],
}

print("=" * 80)
print("PRISMA SCHEMA vs ACTUAL DATABASE COLUMN COMPARISON")
print("=" * 80)

for table, expected_cols in sorted(prisma_tables.items()):
    cur.execute("""
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = %s
        ORDER BY ordinal_position
    """, (table,))
    actual_cols = [row[0] for row in cur.fetchall()]

    if not actual_cols:
        print(f"\n### {table}: TABLE DOES NOT EXIST IN DB ###")
        continue

    expected_set = set(expected_cols)
    actual_set = set(actual_cols)

    missing_in_db = expected_set - actual_set
    extra_in_db = actual_set - expected_set

    status = "OK" if not missing_in_db else "MISMATCH"
    print(f"\n### {table} [{status}]")
    print(f"  Expected columns: {len(expected_cols)}")
    print(f"  Actual columns:   {len(actual_cols)}")

    if missing_in_db:
        print(f"  MISSING in DB (Prisma expects but DB lacks): {sorted(missing_in_db)}")
    if extra_in_db:
        print(f"  EXTRA in DB (DB has but Prisma doesn't expect): {sorted(extra_in_db)}")
    if not missing_in_db and not extra_in_db:
        print(f"  All columns match perfectly.")

cur.close()
conn.close()
