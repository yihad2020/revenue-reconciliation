# Revenue Reconciliation

Reconciliation of an order-level storefront export against Finance's daily revenue-by-channel export.

## Results at a glance

| Metric | Supplied dataset |
| --- | ---: |
| Storefront rows | 741 |
| Unique order IDs | 736 |
| Finance date/channel groups | 145 |
| Exact matches under working rules | 128 |
| Remaining discrepancies | 17 |

The remaining differences are investigated in the [discrepancy note](DISCREPANCY_NOTE.md). These are assessment dataset results, not production metrics.

**Review the evidence:** [Python implementation](reconcile.py) · [Reconciled output](output/reconciled_revenue.csv) · [Findings and assumptions](DISCREPANCY_NOTE.md)

## Architecture

```mermaid
flowchart LR
  A[Storefront orders CSV] --> C[Validate and normalize]
  B[Finance export CSV] --> C
  C --> D[Compare revenue definitions]
  D --> E[Infer FX and aggregate]
  E --> F[Compare daily totals]
  F --> G[Reconciled CSV and diagnostics]
```

## Engineering highlights

- Validates required fields and the expected grain of both sources.
- Rejects conflicting duplicate order IDs rather than silently selecting a record.
- Uses USD-only groups to compare alternative revenue definitions.
- Infers a dataset-specific CAD conversion rate from clean groups.
- Preserves unresolved discrepancies for business review.

## Deliverables

- `output/reconciled_revenue.csv` — reconciled daily revenue by channel
- `DISCREPANCY_NOTE.md` — findings, discrepancy inventory, working assumptions, and client questions
- `reconcile.py` — reproducible reconciliation and diagnostic script

## Project structure

```text
revenue-reconciliation/
├── data/
│   ├── orders.csv
│   └── finance_export.csv
├── output/
│   └── reconciled_revenue.csv
├── .gitignore
├── DISCREPANCY_NOTE.md
├── README.md
├── reconcile.py
└── requirements.txt
```

## Run

```bash
git clone https://github.com/yihad2020/revenue-reconciliation.git
cd revenue-reconciliation
python -m venv .venv
# macOS/Linux: source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python reconcile.py
```

The script validates the source grain, profiles the extracts, tests competing revenue definitions on USD-only groups, infers the CAD-to-USD rate from clean groups, prints the remaining mismatches, and writes the final CSV.

## Working revenue definition

The reconciliation uses:

- one row per unique `order_id`
- paid orders only
- test orders excluded
- revenue net of refunds (`gross - refund`)
- CAD converted at `1 CAD = 0.74 USD`
- storefront channels normalized to Finance's channel taxonomy
- revenue grouped by the UTC storefront order date

Unresolved cancellation timing and the February 4 Finance cutoff are documented in `DISCREPANCY_NOTE.md` rather than silently adjusted.

## Scope

Python and pandas are used for reproducible batch analysis. The inferred exchange rate applies to the supplied dataset, not live currency conversion. Cancellation and refund timing require additional business metadata. This project is an analytical exercise, not a production accounting system.

## Author

[Yihad Salek](https://github.com/yihad2020) · [Portfolio](https://yihadsalek.vercel.app/)
