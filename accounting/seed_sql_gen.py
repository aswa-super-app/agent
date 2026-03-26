"""
Generate INSERT SQL from CSV files for ASWA Accounting database.
Reads CSVs from the accounting folder and outputs seed.sql ready for execution.

CSV → Prisma model mapping:
  principals_consolidated.csv      → principals
  branches_clean.csv               → branches
  business_codes.csv               → business_codes
  product.csv                      → products
  advisers.csv                     → advisers
  clients.csv                      → clients
  submissionrefactored.csv         → submissions (header rows)
  submissions2025.csv              → enrichment source (adviser/client/principal fields)
  submissionLineItemListings.csv   → submission_lines (detail rows per submission)
"""

import csv
import re
import uuid
from pathlib import Path
from datetime import datetime

CSV_DIR = Path(r"C:\Users\USER\OneDrive\Desktop\aswa.agent\accounting")
OUT = Path(r"C:\Users\USER\OneDrive\Desktop\aswa.agent\accounting\seed.sql")


def esc(val):
    """Escape a string value for SQL, handling None/empty."""
    if val is None or val == "":
        return "NULL"
    s = str(val).replace("'", "''").strip()
    if s == "" or s.lower() == "nan":
        return "NULL"
    return f"'{s}'"


def esc_num(val, default="0"):
    """Clean a numeric value — strip commas, percent signs, whitespace."""
    if val is None or str(val).strip() in ("", "nan", "NaN"):
        return default
    s = str(val).strip().replace(",", "").replace("%", "").replace(" ", "")
    try:
        float(s)
        return s
    except ValueError:
        return default


def parse_date(val, fmt_hint=None):
    """Parse a date string to 'YYYY-MM-DD' format. Returns NULL if invalid."""
    if not val or str(val).strip() in ("", "nan", "NaN"):
        return "NULL"
    s = str(val).strip()
    # Try ISO first
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y", "%d-%m-%Y"):
        try:
            dt = datetime.strptime(s, fmt)
            return f"'{dt.strftime('%Y-%m-%d')}'"
        except ValueError:
            continue
    return "NULL"


def gen_uuid():
    return str(uuid.uuid4())


def read_csv(name):
    """Read CSV file, strip BOM and whitespace from headers."""
    path = CSV_DIR / name
    if not path.exists():
        print(f"  SKIP: {name} not found")
        return []
    with open(path, "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        reader.fieldnames = [h.strip() for h in reader.fieldnames]
        return list(reader)


def main():
    lines = []
    lines.append("-- ASWA Accounting Seed Data")
    lines.append("-- Generated from CSV files")
    lines.append(f"-- Date: {datetime.now().isoformat()}")
    lines.append("BEGIN;")
    lines.append("")

    # ── 1. PRINCIPALS ───────────────────────────────────────────────
    print("Processing principals...")
    rows = read_csv("principals_consolidated.csv")
    principal_codes = set()
    lines.append("-- ═══ PRINCIPALS ═══")
    for r in rows:
        code = r.get("PrincipalID", "").strip()
        if not code:
            continue
        principal_codes.add(code)
        name = r.get("BranchName", "").split(":")[0].strip()  # Use name before colon
        status = r.get("Status", "Active").strip()
        is_active = "true" if status == "Active" else "false"
        sub_count = esc_num(r.get("branchCount", "0"), "0")
        uid = gen_uuid()
        lines.append(
            f"INSERT INTO principals (id, code, name, type, notes, bnm_license_type, product_categories, "
            f"payment_term_days, is_active, submission_count, total_contribution, created_at, updated_at) "
            f"VALUES ('{uid}', {esc(code)}, {esc(name)}, '', '', ARRAY[]::text[], ARRAY[]::text[], "
            f"30, {is_active}, 0, 0, NOW(), NOW()) ON CONFLICT (code) DO NOTHING;"
        )
    lines.append("")

    # ── 2. BRANCHES ─────────────────────────────────────────────────
    print("Processing branches...")
    rows = read_csv("branches_clean.csv")
    lines.append("-- ═══ BRANCHES ═══")
    for r in rows:
        principal_code = r.get("PrincipalID", "").strip()
        branch_name = r.get("BranchName", "").strip()
        branch_code = r.get("BranchID", "").strip()
        address = r.get("BranchAddress", "").strip()
        if not principal_code or not branch_name:
            continue
        # Ensure principal exists
        if principal_code not in principal_codes:
            uid = gen_uuid()
            lines.append(
                f"INSERT INTO principals (id, code, name, type, notes, bnm_license_type, product_categories, "
                f"payment_term_days, is_active, submission_count, total_contribution, created_at, updated_at) "
                f"VALUES ('{uid}', {esc(principal_code)}, {esc(principal_code)}, '', '', ARRAY[]::text[], ARRAY[]::text[], "
                f"30, true, 0, 0, NOW(), NOW()) ON CONFLICT (code) DO NOTHING;"
            )
            principal_codes.add(principal_code)
        lines.append(
            f"INSERT INTO branches (principal_id, branch_name, branch_code, address, created_at, updated_at) "
            f"VALUES ({esc(principal_code)}, {esc(branch_name)}, {esc(branch_code)}, {esc(address)}, NOW(), NOW());"
        )
    lines.append("")

    # ── 3. BUSINESS CODES ───────────────────────────────────────────
    print("Processing business codes...")
    rows = read_csv("business_codes.csv")
    lines.append("-- ═══ BUSINESS CODES ═══")
    for r in rows:
        principal_code = r.get("principalId", "").strip()
        biz_code = r.get("businessCode", "").strip()
        if not principal_code or not biz_code:
            continue
        if principal_code not in principal_codes:
            uid = gen_uuid()
            lines.append(
                f"INSERT INTO principals (id, code, name, type, notes, bnm_license_type, product_categories, "
                f"payment_term_days, is_active, submission_count, total_contribution, created_at, updated_at) "
                f"VALUES ('{uid}', {esc(principal_code)}, {esc(principal_code)}, '', '', ARRAY[]::text[], ARRAY[]::text[], "
                f"30, true, 0, 0, NOW(), NOW()) ON CONFLICT (code) DO NOTHING;"
            )
            principal_codes.add(principal_code)
        uid = gen_uuid()
        lines.append(
            f"INSERT INTO business_codes (id, business_code, principal_id, created_at, updated_at) "
            f"VALUES ('{uid}', {esc(biz_code)}, {esc(principal_code)}, NOW(), NOW()) ON CONFLICT (business_code) DO NOTHING;"
        )
    lines.append("")

    # ── 4. PRODUCTS ─────────────────────────────────────────────────
    print("Processing products...")
    rows = read_csv("product.csv")
    lines.append("-- ═══ PRODUCTS ═══")
    product_codes = set()
    for r in rows:
        principal_code = r.get("principalId", "").strip()
        pcode = r.get("productCode", "").strip()
        pname = r.get("productName", "").strip()
        if not pcode or not principal_code:
            continue
        # Build a stable product code like PDT-XX from CSV productCode
        product_key = f"PDT-{pcode}" if not pcode.startswith("PDT-") else pcode
        if product_key in product_codes:
            continue
        product_codes.add(product_key)

        tx_type = r.get("transactionType", "").strip()
        p_cat = r.get("productCategory", "").strip()
        line_type = r.get("basicriderTpaSstFeeOthers", "Basic").strip()
        bsc = "true" if r.get("productBSC", "").strip().lower() in ("yes", "true", "1") else "false"
        cy1 = esc_num(r.get("commY1", "0"), "0")
        cy2 = esc_num(r.get("commY2", "0"), "0")
        cy3 = esc_num(r.get("commY3", "0"), "0")
        cy4 = esc_num(r.get("CommY4", r.get("commY4", "0")), "0")
        cy5 = esc_num(r.get("commY5", "0"), "0")
        cy6 = esc_num(r.get("commY6", "0"), "0")
        p_details = r.get("productDetails", "").strip()

        if principal_code not in principal_codes:
            uid = gen_uuid()
            lines.append(
                f"INSERT INTO principals (id, code, name, type, notes, bnm_license_type, product_categories, "
                f"payment_term_days, is_active, submission_count, total_contribution, created_at, updated_at) "
                f"VALUES ('{uid}', {esc(principal_code)}, {esc(principal_code)}, '', '', ARRAY[]::text[], ARRAY[]::text[], "
                f"30, true, 0, 0, NOW(), NOW()) ON CONFLICT (code) DO NOTHING;"
            )
            principal_codes.add(principal_code)

        lines.append(
            f"INSERT INTO products (product_code, principal_id, product_name, transaction_type, "
            f"product_category, basic_rider_tpa_sst_fee_others, product_bsc, "
            f"comm_rate_y1, comm_rate_y2, comm_rate_y3, comm_rate_y4, comm_rate_y5, comm_rate_y6, "
            f"created_at, updated_at) "
            f"VALUES ({esc(product_key)}, {esc(principal_code)}, {esc(pname)}, {esc(tx_type)}, "
            f"{esc(p_cat)}, {esc(line_type)}, {bsc}, "
            f"{cy1}, {cy2}, {cy3}, {cy4}, {cy5}, {cy6}, "
            f"NOW(), NOW()) ON CONFLICT (product_code) DO NOTHING;"
        )
    lines.append("")

    # ── 5. ADVISERS ─────────────────────────────────────────────────
    print("Processing advisers...")
    rows = read_csv("advisers.csv")
    lines.append("-- ═══ ADVISERS ═══")
    adviser_name_to_id = {}
    for r in rows:
        adv_id_csv = r.get("adviserId", "").strip()
        name = r.get("adviser_name", "").strip()
        if not name:
            continue
        uid = gen_uuid()
        adviser_name_to_id[name] = uid

        rank = r.get("current_rank", "").strip().upper()
        rank_val = f"'{rank}'" if rank in ("AA", "FAR") else "NULL"
        aa_lic = "true" if r.get("aa_licensed", "").strip().lower() in ("yes", "true", "1") else "false"
        far_lic = "true" if r.get("far_licensed", "").strip().lower() in ("yes", "true", "1") else "false"
        aa_split = float(esc_num(r.get("aa_commission_split_pct", "65"), "0.6500"))
        far_split = float(esc_num(r.get("far_commission_split_pct", "5"), "0.0500"))
        total_split = float(esc_num(r.get("total_adviser_split_pct", "70"), "0.7000"))
        retention = float(esc_num(r.get("fa_aswa_retention_pct", "30"), "0.3000"))

        # Convert percentage strings to decimals if > 1
        if aa_split > 1: aa_split = aa_split / 100
        if far_split > 1: far_split = far_split / 100
        if total_split > 1: total_split = total_split / 100
        if retention > 1: retention = retention / 100

        override = r.get("override_role", "").strip().upper()
        override_val = f"'{override}'" if override in ("ASWA_DIRECT", "SELF", "UNDER") else "NULL"

        aa_date = parse_date(r.get("appointment_date_aa", ""))
        far_date = parse_date(r.get("appointment_date_far", ""))

        fa_name = r.get("fa_name", "").strip()

        lines.append(
            f"INSERT INTO advisers (id, name, email, phone, current_rank, roles, license_number, "
            f"aa_licensed, far_licensed, aa_commission_split_pct, far_commission_split_pct, "
            f"total_adviser_split_pct, fa_aswa_retention_pct, override_role, "
            f"aa_appointment_date, far_appointment_date, principal_ids, notes, total_sales, "
            f"is_active, created_at, updated_at) "
            f"VALUES ('{uid}', {esc(name)}, '', '', {rank_val}, ARRAY[]::text[], '', "
            f"{aa_lic}, {far_lic}, {aa_split}, {far_split}, "
            f"{total_split}, {retention}, {override_val}, "
            f"{aa_date}, {far_date}, ARRAY[]::text[], '', 0, "
            f"true, NOW(), NOW()) ON CONFLICT (name) DO NOTHING;"
        )
    lines.append("")

    # Second pass — link introducer/supervisor
    lines.append("-- ═══ ADVISER RELATIONSHIPS ═══")
    for r in rows:
        name = r.get("adviser_name", "").strip()
        introducer_name = r.get("introducer_name", "").strip()
        if name and introducer_name and introducer_name != name and introducer_name in adviser_name_to_id:
            lines.append(
                f"UPDATE advisers SET introducer_id = '{adviser_name_to_id[introducer_name]}' "
                f"WHERE id = '{adviser_name_to_id[name]}';"
            )
    lines.append("")

    # ── 6. CLIENTS ──────────────────────────────────────────────────
    print("Processing clients...")
    rows = read_csv("clients.csv")
    lines.append("-- ═══ CLIENTS ═══")
    client_ref_to_id = {}
    for r in rows:
        client_id_csv = r.get("clientId", "").strip()
        name = r.get("clientName", "").strip().replace("\n", " ").replace("\r", " ")
        # Collapse multiple spaces
        name = re.sub(r"\s+", " ", name).strip()
        ref_no = r.get("referenceOrCertificateNo", "").strip()
        aa_name = r.get("aaAdviserName", "").strip()

        if not name:
            continue

        uid = gen_uuid()
        if ref_no:
            client_ref_to_id[ref_no] = uid

        adviser_id_val = "NULL"
        if aa_name in adviser_name_to_id:
            adviser_id_val = f"'{adviser_name_to_id[aa_name]}'"

        lines.append(
            f"INSERT INTO clients (id, name, reference_no, email, phone, principal_ids, address, "
            f"notes, total_policies, total_contribution, is_active, adviser_id, created_at, updated_at) "
            f"VALUES ('{uid}', {esc(name)}, {esc(ref_no)}, '', '', ARRAY[]::text[], '', "
            f"'', 0, 0, true, {adviser_id_val}, NOW(), NOW()) ON CONFLICT (reference_no) DO NOTHING;"
        )
    lines.append("")

    # ── 7. SUBMISSIONS (from submissionrefactored.csv) + LINE ITEMS (from submissionLineItemListings.csv) ──
    print("Processing submissions (from submissionrefactored.csv)...")
    ref_rows = read_csv("submissionrefactored.csv")  # header-only rows
    enrich_rows = read_csv("submissions2025.csv")     # full denormalized for adviser/client enrichment
    line_rows = read_csv("submissionLineItemListings.csv")  # line items

    # Build enrichment lookup: submissionId → first row from submissions2025
    enrich_lookup = {}
    for r in enrich_rows:
        sid = r.get("submissionId", "").strip()
        if sid and sid not in enrich_lookup:
            enrich_lookup[sid] = r

    # Build line-item lookup: submissionId → list of line items
    line_lookup = {}
    for lr in line_rows:
        sid = lr.get("submissionId", "").strip()
        if sid:
            line_lookup.setdefault(sid, []).append(lr)

    # Build product lookup from already-processed products for enriching line items
    product_rows = read_csv("product.csv")
    product_lookup = {}
    for pr in product_rows:
        pcode = pr.get("productCode", "").strip()
        pkey = f"PDT-{pcode}" if pcode and not pcode.startswith("PDT-") else pcode
        if pkey and pkey not in product_lookup:
            product_lookup[pkey] = pr

    lines.append("-- ═══ SUBMISSIONS ═══")

    submission_id_map = {}  # submissionId → DB uuid
    seen_sids = set()       # track all seen submissionIds (including skipped)
    skipped_count = 0
    for r in ref_rows:
        sid = r.get("submissionId", "").strip()
        if not sid or sid in seen_sids:
            continue  # skip empty and duplicate submissionIds
        seen_sids.add(sid)

        uid = gen_uuid()

        # Fields from submissionrefactored.csv
        sub_date = parse_date(r.get("submissionDate", ""))
        ref_no = r.get("referenceOrCertificateNo", "").strip()
        biz_code = r.get("businessCode", "").strip()
        cov_start = parse_date(r.get("CoverageStartDate", ""))
        cov_end = parse_date(r.get("CoverageEndDate", ""))
        cov_period = r.get("coveragePeriod", "").strip()
        cov_freq = r.get("coverageFrequency", "Monthly").strip()

        # Enrich missing fields from submissions2025.csv enrichment lookup
        e_pre = enrich_lookup.get(sid, {})
        if not biz_code:
            biz_code = e_pre.get("businessCode", "").strip()
        if cov_end == "NULL":
            e_end = parse_date(e_pre.get("CoverageEndDate", e_pre.get("coverageEndDate", "")))
            if e_end != "NULL":
                cov_end = e_end
        total_contrib = esc_num(r.get("totalContribution", r.get(" totalContribution ", "0")), "0")
        if total_contrib == "0":
            for key in r:
                if "totalcontribution" in key.lower().replace(" ", ""):
                    tc = esc_num(r[key], "0")
                    if tc != "0":
                        total_contrib = tc
                        break

        # Enrich from submissions2025.csv (adviser names, client, principal, etc.)
        e = enrich_lookup.get(sid, {})
        fa_name = e.get("faAdviserName", "").strip()
        far_name = e.get("farAdviserName", "").strip()
        aa_name = e.get("aaAdviserName", "").strip()
        selling_name = e.get("sellingAdviserName", "").strip()
        selling_rank = e.get("sellingAdviserRankOnSubmission", "AA").strip().upper()
        if selling_rank not in ("AA", "FAR"):
            selling_rank = "AA"
        client_cat = e.get("clientContactCategory", "Individual").strip()
        client_name = e.get("clientName", "").strip().replace("\n", " ")
        client_name = re.sub(r"\s+", " ", client_name).strip()
        tx_type = e.get("transactionType", "").strip()
        principal_code = e.get("principalId", "").strip()
        p_cat = e.get("productCategory", "").strip()

        # Skip submissions with missing required fields after enrichment
        if not biz_code or not principal_code or cov_end == "NULL" or cov_start == "NULL":
            skipped_count += 1
            continue

        submission_id_map[sid] = uid

        # Map frequency to enum (PostgreSQL stores the @map() value)
        freq_map = {
            "monthly": "Monthly", "quarterly": "Quarterly",
            "half yearly": "Half Yearly", "yearly": "Yearly",
            "one time": "One Time", "halfyearly": "Half Yearly",
            "onetime": "One Time"
        }
        cov_freq = freq_map.get(cov_freq.lower(), cov_freq)

        # Ensure principal exists
        if principal_code and principal_code not in principal_codes:
            p_uid = gen_uuid()
            lines.append(
                f"INSERT INTO principals (id, code, name, type, notes, bnm_license_type, product_categories, "
                f"payment_term_days, is_active, submission_count, total_contribution, created_at, updated_at) "
                f"VALUES ('{p_uid}', {esc(principal_code)}, {esc(principal_code)}, '', '', ARRAY[]::text[], ARRAY[]::text[], "
                f"30, true, 0, 0, NOW(), NOW()) ON CONFLICT (code) DO NOTHING;"
            )
            principal_codes.add(principal_code)

        # unique_submission_id: use the submissionId itself (not a line-item ID)
        unique_sub_id = sid

        lines.append(
            f"INSERT INTO submissions (id, submission_id_display, unique_submission_id, submission_date, "
            f"fa_adviser_name, far_adviser_name, aa_adviser_name, selling_adviser_name, selling_adviser_rank, "
            f"reference_or_certificate_no, client_contact_category, client_name, transaction_type, "
            f"principal_id, business_code, coverage_start_date, coverage_end_date, coverage_period, "
            f"coverage_frequency, product_category, total_contribution, total_commission_receivable, "
            f"commission_year, is_deleted, version, created_at, updated_at) "
            f"VALUES ('{uid}', {esc(sid)}, {esc(unique_sub_id)}, {sub_date}, "
            f"{esc(fa_name)}, {esc(far_name)}, {esc(aa_name)}, {esc(selling_name)}, '{selling_rank}', "
            f"{esc(ref_no)}, {esc(client_cat)}, {esc(client_name)}, {esc(tx_type)}, "
            f"{esc(principal_code)}, {esc(biz_code)}, {cov_start}, {cov_end}, {esc(cov_period)}, "
            f"'{cov_freq}', {esc(p_cat)}, {total_contrib}, 0, "
            f"1, false, 1, NOW(), NOW()) ON CONFLICT (unique_submission_id) DO NOTHING;"
        )

    sub_count = len(submission_id_map)
    print(f"  → {sub_count} submissions generated, {skipped_count} skipped (missing required fields)")

    # ── SUBMISSION LINES (from submissionLineItemListings.csv) ──
    print("Processing submission line items (from submissionLineItemListings.csv)...")
    for sid, line_items in line_lookup.items():
        db_sub_id = submission_id_map.get(sid)
        if not db_sub_id:
            continue  # Skip orphan lines

        for lr in line_items:
            sl_uid = gen_uuid()
            unique_sub_id = lr.get("uniqueSubmissionId", "").strip()
            pcode_raw = lr.get("productCode", "").strip()
            product_key = f"PDT-{pcode_raw}" if pcode_raw and not pcode_raw.startswith("PDT-") else pcode_raw

            line_contrib = esc_num(lr.get("lineItemContribution", lr.get(" lineItemContribution ", "0")), "0")
            if line_contrib == "0":
                for key in lr:
                    if "lineitemcontribution" in key.lower().replace(" ", ""):
                        lc = esc_num(lr[key], "0")
                        if lc != "0":
                            line_contrib = lc
                            break

            # Enrich from product.csv
            prod = product_lookup.get(product_key, {})
            pname = prod.get("productName", pcode_raw).strip()
            pdetails = f"{product_key} : {pname}" if pname else product_key
            line_type = prod.get("basicriderTpaSstFeeOthers", "Basic").strip()
            bsc = "true" if prod.get("productBSC", "").strip().lower() in ("yes", "true", "1") else "false"
            cy1 = esc_num(prod.get("commY1", "0"), "0")
            cy2 = esc_num(prod.get("commY2", "0"), "0")
            cy3 = esc_num(prod.get("commY3", "0"), "0")
            cy4 = esc_num(prod.get("CommY4", prod.get("commY4", "0")), "0")
            cy5 = esc_num(prod.get("commY5", "0"), "0")
            cy6 = esc_num(prod.get("commY6", "0"), "0")

            lines.append(
                f"INSERT INTO submission_lines (id, submission_id, line_type, product_code, product_name, "
                f"product_details, line_item_contribution, product_bsc, "
                f"comm_y1, comm_y2, comm_y3, comm_y4, comm_y5, comm_y6) "
                f"VALUES ('{sl_uid}', '{db_sub_id}', {esc(line_type)}, {esc(product_key)}, {esc(pname)}, "
                f"{esc(pdetails)}, {line_contrib}, {bsc}, "
                f"{cy1}, {cy2}, {cy3}, {cy4}, {cy5}, {cy6}) "
                f"ON CONFLICT DO NOTHING;"
            )
    lines.append("")

    # ── 8. UPDATE PRINCIPAL AGGREGATES ──────────────────────────────
    lines.append("-- ═══ PRINCIPAL AGGREGATES ═══")
    lines.append(
        "UPDATE principals SET "
        "submission_count = (SELECT COUNT(*) FROM submissions WHERE principal_id = principals.code), "
        "total_contribution = COALESCE((SELECT SUM(total_contribution) FROM submissions WHERE principal_id = principals.code), 0);"
    )
    lines.append("")

    # ── 9. SEED USERS ───────────────────────────────────────────────
    lines.append("-- ═══ USERS ═══")
    lines.append(
        f"INSERT INTO users (id, email, password_hash, display_name, role, is_active, created_at, updated_at) "
        f"VALUES ('{gen_uuid()}', 'admin@aswa.com.my', "
        f"'$2b$10$placeholder_hash_admin', 'Admin', 'admin', true, NOW(), NOW()) "
        f"ON CONFLICT (email) DO NOTHING;"
    )
    lines.append(
        f"INSERT INTO users (id, email, password_hash, display_name, role, is_active, created_at, updated_at) "
        f"VALUES ('{gen_uuid()}', 'accountant@aswa.com.my', "
        f"'$2b$10$placeholder_hash_acct', 'Accountant', 'accountant', true, NOW(), NOW()) "
        f"ON CONFLICT (email) DO NOTHING;"
    )
    lines.append("")

    # ── 10. CHART OF ACCOUNTS (43 accounts from seed.js) ────────────
    lines.append("-- ═══ CHART OF ACCOUNTS ═══")
    accounts = [
        ("1000", "Cash and Bank", "Asset", "Cash & Equivalents"),
        ("1010", "Maybank Current Account", "Asset", "Cash & Equivalents"),
        ("1020", "RHB Current Account", "Asset", "Cash & Equivalents"),
        ("1100", "Accounts Receivable", "Asset", "Receivables"),
        ("1110", "Commission Receivable", "Asset", "Receivables"),
        ("1120", "Premium Receivable", "Asset", "Receivables"),
        ("1130", "BSC Holdback Receivable", "Asset", "Receivables"),
        ("1200", "Prepaid Expenses", "Asset", "Prepaid"),
        ("1300", "Fixed Assets", "Asset", "Fixed Assets"),
        ("1310", "Office Equipment", "Asset", "Fixed Assets"),
        ("1320", "Computer Equipment", "Asset", "Fixed Assets"),
        ("1350", "Accumulated Depreciation", "Asset", "Contra"),
        ("2000", "Accounts Payable", "Liability", "Payables"),
        ("2010", "Adviser Commission Payable", "Liability", "Payables"),
        ("2020", "Premium Payable to Principals", "Liability", "Payables"),
        ("2100", "Accrued Expenses", "Liability", "Accruals"),
        ("2200", "SST Payable", "Liability", "Tax Payable"),
        ("2300", "Unearned Revenue", "Liability", "Deferred"),
        ("2400", "Loan Payable", "Liability", "Borrowings"),
        ("3000", "Owner Equity", "Equity", "Capital"),
        ("3100", "Retained Earnings", "Equity", "Retained"),
        ("3200", "Current Year Earnings", "Equity", "Current"),
        ("4000", "Commission Revenue", "Revenue", "Commission"),
        ("4010", "AA Commission Income", "Revenue", "Commission"),
        ("4020", "FAR Commission Income", "Revenue", "Commission"),
        ("4030", "Override Commission Income", "Revenue", "Commission"),
        ("4100", "Fee Income", "Revenue", "Fees"),
        ("4200", "Interest Income", "Revenue", "Interest"),
        ("4900", "Other Income", "Revenue", "Other"),
        ("5000", "Operating Expenses", "Expense", "Operations"),
        ("5100", "Staff Salaries", "Expense", "Payroll"),
        ("5110", "EPF Contribution", "Expense", "Payroll"),
        ("5120", "SOCSO & EIS", "Expense", "Payroll"),
        ("5200", "Office Rent", "Expense", "Premises"),
        ("5210", "Utilities", "Expense", "Premises"),
        ("5300", "Marketing & Advertising", "Expense", "Marketing"),
        ("5400", "General & Admin", "Expense", "Admin"),
        ("5410", "Professional Fees", "Expense", "Admin"),
        ("5420", "Insurance", "Expense", "Admin"),
        ("5430", "Licences & Permits", "Expense", "Admin"),
        ("5500", "Depreciation Expense", "Expense", "Depreciation"),
        ("5600", "Bank Charges", "Expense", "Banking"),
        ("5900", "Other Expenses", "Expense", "Other"),
    ]
    for code, name, atype, subtype in accounts:
        lines.append(
            f"INSERT INTO accounts (id, code, name, type, subtype, is_active, created_at, updated_at) "
            f"VALUES ('{gen_uuid()}', '{code}', {esc(name)}, '{atype}', {esc(subtype)}, true, NOW(), NOW()) "
            f"ON CONFLICT (code) DO NOTHING;"
        )
    lines.append("")

    lines.append("COMMIT;")
    lines.append("")

    # Write output
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"\nDone! Wrote {len(lines)} lines to {OUT}")
    print(f"  Principals: {len(principal_codes)}")
    print(f"  Products: {len(product_codes)}")
    print(f"  Advisers: {len(adviser_name_to_id)}")
    print(f"  Clients: {len(client_ref_to_id)}")
    print(f"  Submissions: {len(submission_id_map)}")


if __name__ == "__main__":
    main()
