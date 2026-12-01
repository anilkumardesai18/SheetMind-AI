import sys
import unittest
from pathlib import Path

import pandas as pd
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import main  # noqa: E402
from pdf_report import generate_pdf_report, is_currency_metric  # noqa: E402
from sheet_parser import parse_workbook_sheets, pick_default_sheet  # noqa: E402


class TestSheetMindAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(main.app)

    def test_health_endpoints(self) -> None:
        r1 = self.client.get("/health")
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.json(), {"status": "ok"})

        r2 = self.client.get("/")
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.json()["status"], "ok")

    def test_protected_endpoints_require_auth(self) -> None:
        self.assertEqual(self.client.get("/history").status_code, 401)
        self.assertEqual(self.client.get("/files/sample-id/details").status_code, 401)
        self.assertEqual(self.client.get("/files/sample-id/report.pdf").status_code, 401)
        self.assertEqual(self.client.post("/sample-sheet").status_code, 401)
        self.assertEqual(self.client.post("/tts", json={"text": "hello"}).status_code, 401)
        self.assertEqual(
            self.client.post("/explain-card", json={"card_type": "sales", "filename": "x.xlsx"}).status_code,
            401,
        )
        self.assertEqual(
            self.client.post("/ask", json={"question": "Total sales?", "filename": "x.xlsx"}).status_code,
            401,
        )
        self.assertEqual(
            self.client.post(
                "/save-ocr-excel",
                json={"filename": "bill.xlsx", "items": [{"item_name": "Rice", "qty": 1, "price": 50}]},
            ).status_code,
            401,
        )

    def test_compute_ui_insights(self) -> None:
        df = pd.DataFrame(
            [
                {"Item Name": "Rice", "Qty": 2, "Total": 1000},
                {"Item Name": "Oil", "Qty": 3, "Total": 450},
                {"Item Name": "Dal", "Qty": 1, "Total": 150},
            ]
        )
        insights = main.compute_ui_insights(df)
        self.assertEqual(insights["total_sales"], 1600.0)
        self.assertEqual(insights["metric_name"], "Total")
        self.assertEqual(insights["top_items"][0]["full_name"], "Rice")
        self.assertGreater(len(insights["trend"]), 0)

    def test_try_pandas_first_top_items(self) -> None:
        df = pd.DataFrame(
            [
                {"Item Name": "Coffee", "Total": 500},
                {"Item Name": "Tea", "Total": 300},
                {"Item Name": "Sugar", "Total": 200},
            ]
        )
        res = main.try_pandas_first(df, "Top 2 selling items?")
        self.assertIsNotNone(res)
        self.assertEqual(res["chart_type"], "bar")
        self.assertEqual(len(res["chart_data"]["x"]), 2)
        self.assertEqual(res["chart_data"]["x"][0], "Coffee")

    def test_pdf_report_generation_and_currency_detection(self) -> None:
        self.assertTrue(is_currency_metric("Total"))
        self.assertTrue(is_currency_metric("Price"))
        self.assertFalse(is_currency_metric("Qty"))
        self.assertFalse(is_currency_metric("Quantity"))

        df = pd.DataFrame([{"Item Name": "Rice", "Qty": 2, "Total": 1000}])
        pdf_bytes = generate_pdf_report(
            filename="test.xlsx",
            shop_name="Anil Kirana",
            df=df,
            active_metric="Total",
            numeric_totals={"Total": {"sum": 1000, "avg": 1000, "min": 1000, "max": 1000}},
            top_items=[{"name": "Rice", "full_name": "Rice", "value": 1000, "percent": 100.0, "count": 1}],
        )
        self.assertTrue(pdf_bytes.startswith(b"%PDF"))

        multi_df = pd.DataFrame(
            [
                {"Month": "July", "Item Name": "Rice (5kg)", "Qty": 1, "Price": 280, "Total": 280},
                {"Month": "July", "Item Name": "Sugar (1kg)", "Qty": 2, "Price": 45, "Total": 90},
                {"Month": "August", "Item Name": "Rice (5kg)", "Qty": 1, "Price": 310, "Total": 310},
                {"Month": "August", "Item Name": "Sugar (1kg)", "Qty": 1, "Price": 50, "Total": 50},
            ]
        )
        multi_pdf = generate_pdf_report(
            filename="4_months.xlsx",
            shop_name="Anil Kirana",
            df=multi_df,
            active_metric="Total",
            numeric_totals={"Total": {"sum": 730, "avg": 182.5, "min": 50, "max": 310}},
            top_items=[
                {"name": "Rice (5kg)", "full_name": "Rice (5kg)", "value": 590, "percent": 80.8, "count": 2},
                {"name": "Sugar (1kg)", "full_name": "Sugar (1kg)", "value": 140, "percent": 19.2, "count": 2},
            ],
            low_items=[
                {"name": "Sugar (1kg)", "full_name": "Sugar (1kg)", "value": 140, "percent": 19.2, "count": 2},
            ],
            active_category="Item Name",
            report_lang="kn",
        )
        self.assertTrue(multi_pdf.startswith(b"%PDF"))
        self.assertGreater(len(multi_pdf), len(pdf_bytes))

        bilingual_pdf = generate_pdf_report(
            filename="4_months.xlsx",
            shop_name="Anil Kirana",
            df=multi_df,
            active_metric="Total",
            numeric_totals={"Total": {"sum": 730, "avg": 182.5, "min": 50, "max": 310}},
            top_items=[
                {"name": "Rice (5kg)", "full_name": "Rice (5kg)", "value": 590, "percent": 80.8, "count": 2},
                {"name": "Sugar (1kg)", "full_name": "Sugar (1kg)", "value": 140, "percent": 19.2, "count": 2},
            ],
            active_category="Item Name",
            report_lang="bilingual",
        )
        self.assertTrue(bilingual_pdf.startswith(b"%PDF"))

    def test_multi_sheet_and_stacked_csv_parser(self) -> None:
        import tempfile

        csv_text = (
            "Sharma General Store - Item Master,,,,,,\n"
            "Sample shop (fictional),,,,,,\n"
            ",,,,,,\n"
            "Item,Category,Unit,Cost Price,Selling Price,GST,Opening Stock\n"
            "Basmati Rice,Staples,kg,78,95,0,120\n"
            "Sugar,Staples,kg,40,46,0.05,100\n"
            "Sales Register - November 2026,,,,,,,,,\n"
            "Date,Bill No,Item,Unit,Qty,Rate,Amount,GST,Line Total\n"
            "2026-11-01,BILL-2001,Onion,kg,1,32,32,0,32\n"
            "2026-11-01,BILL-2002,Tea Powder,pack,5,115,575,28.75,603.75\n"
            "Total Sales,,,,,,607,28.75,635.75\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "sharma_multi.csv"
            p.write_text(csv_text, encoding="utf-8")
            sheets = parse_workbook_sheets(p)
            self.assertEqual(len(sheets), 2)
            default_sheet = pick_default_sheet(sheets)
            self.assertIn("Sales Register", default_sheet)
            sales_df = sheets[default_sheet]
            # Summary row "Total Sales" must be excluded so total Line Total is 635.75, not 1271.5
            self.assertEqual(len(sales_df), 2)
            self.assertAlmostEqual(float(sales_df["Line Total"].sum()), 635.75, places=2)

    def test_speech_unit_normalization(self) -> None:
        self.assertEqual(main.normalize_speech_text("Sugar 1kg costs ₹46", "en"), "Sugar 1 K G costs 46 rupees")
        self.assertEqual(main.normalize_speech_text("Milk 500ml & Dal 500g", "en"), "Milk 500 M L & Dal 500 grams")


if __name__ == "__main__":
    unittest.main()

