"""Route checks for the offline reconciliation page in the FastAPI app."""
from pathlib import Path

from app.main import app, reconcile_page


def test_reconciliation_serves_offline_html():
    assets = Path(__file__).resolve().parents[1] / "app" / "static"
    assert 'href="/reconcile"' in (assets / "index.html").read_text(encoding="utf-8")
    response = reconcile_page()
    assert response.status_code == 200
    assert response.body == (assets / "O2C-Check.html").read_bytes()
    assert "connect-src 'none'" in response.headers["Content-Security-Policy"]
    assert response.headers["Cache-Control"] == "no-store"


def test_reconciliation_has_no_upload_endpoint():
    routes = [route for route in app.routes if route.path == "/reconcile"]
    assert len(routes) == 1
    assert routes[0].methods == {"GET"}
