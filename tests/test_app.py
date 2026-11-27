import unittest
from app import app

class DashboardTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_sample(self):
        response = self.client.get("/api/sample")
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertEqual(len(data["rows"]), 145)
        self.assertEqual(sum(row["status"] == "Matched" for row in data["rows"]), 128)
        self.assertEqual(sum("explanation" in row for row in data["rows"]), 17)

    def test_missing_upload(self):
        self.assertEqual(self.client.post("/api/reconcile").status_code, 400)

    def test_home(self):
        self.assertEqual(self.client.get("/").status_code, 200)

if __name__ == "__main__":
    unittest.main()
