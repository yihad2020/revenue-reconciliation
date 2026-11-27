from io import BytesIO
from pathlib import Path
import math
import pandas as pd
from flask import Flask, jsonify, request, send_from_directory
from reconcile import (
    DATA_DIR, ORDER_COLUMNS, FINANCE_COLUMNS, CHANNEL_MAP, CAD_TO_USD_RATE,
    MATCH_TOLERANCE, require_columns, validate_sources, prepare_orders,
    build_working_reconciliation,
)

app = Flask(__name__, static_folder="web", static_url_path="/assets")
app.config["MAX_CONTENT_LENGTH"] = 12 * 1024 * 1024


def normalize(orders, finance):
    require_columns(orders, ORDER_COLUMNS, "Orders")
    require_columns(finance, FINANCE_COLUMNS, "Finance")
    for frame, columns in ((orders, ORDER_COLUMNS), (finance, FINANCE_COLUMNS)):
        if frame[list(columns)].isna().any().any():
            raise ValueError("Required fields cannot be empty.")
    for frame, columns in ((orders, ["gross", "refund"]), (finance, ["revenue_usd"])):
        for column in columns:
            frame[column] = pd.to_numeric(frame[column], errors="raise")
            if not frame[column].map(math.isfinite).all():
                raise ValueError(f"{column} must contain finite numbers.")
    flags = orders["is_test_order"].astype(str).str.strip().str.lower()
    if not flags.isin(["true", "false"]).all():
        raise ValueError("is_test_order must be true or false.")
    orders["is_test_order"] = flags.eq("true")
    if not orders["currency"].isin(["USD", "CAD"]).all():
        raise ValueError("Only USD and CAD currencies are supported.")
    if not orders["status"].isin(["paid", "cancelled"]).all():
        raise ValueError("Only paid and cancelled order statuses are supported.")
    if not finance["channel"].isin(set(CHANNEL_MAP.values())).all():
        raise ValueError("Finance contains an unsupported channel.")
    finance["date"] = pd.to_datetime(finance["date"], errors="raise").dt.date.astype(str)
    validate_sources(orders, finance)
    return prepare_orders(orders), finance


def compare(orders, finance, sample=False):
    orders, finance = normalize(orders, finance)
    _, comparison = build_working_reconciliation(orders, finance)
    rows = []
    for row in comparison.sort_values(["date", "channel"]).itertuples(index=False):
        reported = None if pd.isna(row.revenue_usd) else float(row.revenue_usd)
        calculated = None if pd.isna(row.reconciled_revenue_usd) else float(row.reconciled_revenue_usd)
        difference = None if reported is None or calculated is None else round(reported - calculated, 2)
        status = ("Missing source" if difference is None else
                  "Matched" if abs(difference) <= MATCH_TOLERANCE else "Variance")
        rows.append({"date": row.date, "channel": row.channel, "finance": reported,
                     "reconciled": calculated, "difference": difference, "status": status})
    evidence = {}
    if sample:
        for line in (Path(__file__).parent / "DISCREPANCY_NOTE.md").read_text(encoding="utf-8").splitlines():
            if line.startswith("| 2026-"):
                cells = [cell.strip() for cell in line.strip("|").split("|")]
                if len(cells) == 7:
                    evidence[(cells[0], cells[1])] = {"review": cells[5], "explanation": cells[6].replace("`", "")}
    for row in rows:
        row.update(evidence.get((row["date"], row["channel"]), {}))
    return {"rows": rows, "sample": sample, "rate": CAD_TO_USD_RATE,
            "orders": len(orders), "uniqueOrders": int(orders["order_id"].nunique()),
            "financeRows": len(finance)}


@app.get("/")
def home():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/api/sample")
def sample():
    return jsonify(compare(pd.read_csv(DATA_DIR / "orders.csv", dtype={"order_id": str}),
                           pd.read_csv(DATA_DIR / "finance_export.csv"), sample=True))


@app.post("/api/reconcile")
def reconcile_upload():
    try:
        orders = request.files.get("orders")
        finance = request.files.get("finance")
        if not orders or not finance:
            raise ValueError("Select both CSV files.")
        return jsonify(compare(pd.read_csv(BytesIO(orders.read()), dtype={"order_id": str}),
                               pd.read_csv(BytesIO(finance.read()))))
    except (ValueError, TypeError, UnicodeError, pd.errors.ParserError) as exc:
        return jsonify(error=str(exc)), 400


@app.errorhandler(413)
def too_large(_):
    return jsonify(error="The combined upload must be under 12 MB."), 413


if __name__ == "__main__":
    app.run(port=8000)
