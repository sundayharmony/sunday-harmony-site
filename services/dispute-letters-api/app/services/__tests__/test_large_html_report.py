"""Large HTML reports must not freeze the API: Render restarts it when /health stalls. Fake data."""
from __future__ import annotations

import asyncio
import threading
import time

import app.main as main
from app.models import ExtractedDocument, ParsedReport
from app.services.bureau_scores import scores_from_text


def test_score_scan_stays_fast_with_many_bureau_names():
    # 20,000 bureau cells took minutes when each one rescanned the whole file.
    text = "<td>TransUnion account Equifax account Experian account</td>\n" * 20_000
    started = time.monotonic()
    scores = scores_from_text(text)
    assert time.monotonic() - started < 15
    assert scores.tuc is None and scores.exp is None and scores.eqf is None


def test_analysis_runs_off_the_event_loop(monkeypatch, tmp_path):
    report_file = tmp_path / "x.html"
    report_file.write_text("<html></html>")
    doc = ExtractedDocument(
        file_type="html", raw_path="", text="x", html="x", ocr_used=False, extraction_quality="low"
    )
    used = []

    def fake_analyze(*_a, **_k):
        used.append(threading.current_thread())
        return ParsedReport()

    monkeypatch.setattr(main, "get_session_row", lambda _sid: {"id": "s1"})
    monkeypatch.setattr(main, "set_session_status", lambda *a, **k: None)
    monkeypatch.setattr(main, "update_session_report", lambda *a, **k: None)
    monkeypatch.setattr(main, "write_temp_report", lambda *a, **k: report_file)
    monkeypatch.setattr(main, "ingest_file", lambda _p: doc)
    monkeypatch.setattr(main, "analyze_report", fake_analyze, raising=False)

    for ocr_text in ("", "some text"):
        asyncio.run(main._run_analyze_job("s1", "p/x.html", "x.html", ocr_text))
    assert len(used) == 2
    assert all(t is not threading.main_thread() for t in used)
