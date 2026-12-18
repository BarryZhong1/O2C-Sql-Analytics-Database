"""Read-only localhost demo with no model or database credentials."""
import os
os.environ.update(MODEL_BACKEND="mock",OPENAI_API_KEY="",DATABASE_URL="sqlite:///:memory:")
from fastapi import FastAPI
from fastapi.responses import HTMLResponse
from app.main import health, guided_walkthrough, demo_design, reconcile_page

app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
app.get("/health")(health)
app.get("/demo/walkthrough",response_class=HTMLResponse)(guided_walkthrough)
app.get("/demo/design")(demo_design)
app.get("/reconcile",response_class=HTMLResponse)(reconcile_page)
app.get("/",response_class=HTMLResponse)(reconcile_page)
