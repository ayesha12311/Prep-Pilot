from fastapi.testclient import TestClient
from app.main import app
c = TestClient(app)
r = c.post("/api/v1/aptitude/practice/start", json={"session_id": 1, "category": "Cooking", "count": 2})
print("unknown category ->", r.status_code, r.json())
r = c.post("/api/v1/aptitude/practice/start", json={"session_id": 1, "category": "Operating Systems", "count": 2})
print("known category   ->", r.status_code)
r = c.get("/api/v1/aptitude/practice/analysis/1")
print("analysis         ->", r.status_code)
