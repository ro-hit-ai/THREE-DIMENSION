from fastapi.testclient import TestClient

from app.config import API_SCHEMA
from app.main import app

client = TestClient(app)


def test_health_ok():
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["app"]
    assert body["version"]
    assert body["schema"] == API_SCHEMA


def test_unknown_route_is_404():
    assert client.get("/api/nope").status_code == 404
