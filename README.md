# Revenue Reconciliation

Compare storefront orders against daily Finance revenue by channel. The Python/pandas reconciliation engine remains the source of the calculations; the browser dashboard displays the results and supports CSV uploads.

## Run

```bash
python -m venv .venv
# Activate the virtual environment for your operating system.
python -m pip install -r requirements-web.txt
python app.py
```

Open http://localhost:8000. The supplied dataset loads automatically. Filter the comparison by channel, date or status, inspect documented discrepancies, or export the filtered results. Upload both CSV files to reconcile another dataset using the same working rules.

For the original command-line investigation, run `python reconcile.py`.

## Sample results

741 storefront rows, 736 unique orders, 145 date/channel groups, 128 matches and 17 discrepancies. See [DISCREPANCY_NOTE.md](DISCREPANCY_NOTE.md) for the underlying evidence and unresolved business questions.

## Revenue definition

Unique paid non-test orders; gross less refunds; CAD converted at 0.74 USD; normalized channels; UTC order date; aggregate before rounding. Missing groups remain missing. The exchange rate and source schema are fixed working assumptions, not general accounting rules.

## Implementation

- `reconcile.py` — original analysis and reconciliation
- `app.py` — Flask API and upload validation
- `web/` — HTML, CSS and JavaScript dashboard

Uploads are processed in memory on the server, not stored by the application. Sample explanations are not applied to uploaded data. The dashboard is intended for local use; public deployment would require appropriate authentication and operational controls.

```bash
python -m unittest discover -s tests
```
