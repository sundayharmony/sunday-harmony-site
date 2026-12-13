"""Clean accounts must stay positive, including sessions saved by older reads (fake data)."""

from app.models import ParsedReport, Tradeline
from app.services.credit_health import build_health_summary, classify_category, enrich_tradeline


def _tl(**kw) -> Tradeline:
    base = {"id": kw.pop("id", "t1"), "creditor": kw.pop("creditor", "TEST BANK"), "bureaus": ["TUC"]}
    return Tradeline(**base, **kw)


def test_zero_late_counts_are_clean():
    tl = enrich_tradeline(_tl(status="Open. As Agreed", payment_history="Times late 30/60/90: 0/0/0", past_due="$0.00"))
    assert tl.item_category == "positive"
    assert tl.repair_priority in ("low", "none")


def test_real_late_count_still_late():
    tl = enrich_tradeline(_tl(status="Open. As Agreed", payment_history="Times late 30/60/90: 1/0/0", past_due="$0.00"))
    assert tl.item_category == "late_payment"


def test_closed_paid_as_agreed_is_not_a_removal_target():
    for status, remarks in (
        ("Closed. As Agreed", "Closed Or Paid"),
        ("Paid, Closed/Never late.", "Terms: 36 Months; Responsibility: Individual"),
    ):
        tl = enrich_tradeline(_tl(status=status, remarks=remarks, past_due="$0.00", balance="$0.00"))
        assert tl.item_category == "closed", status
        assert tl.repair_priority == "low", status
        assert "obsolete_negative" not in tl.legal_flags
        assert "closed_derogatory" not in tl.legal_flags


def test_stale_saved_flags_are_recomputed():
    tl = enrich_tradeline(
        _tl(
            status="Closed",
            past_due="$0.00",
            payment_history="Times late 30/60/90: 0/0/0",
            legal_flags=["closed_account", "obsolete_negative", "closed_derogatory", "already_disputed"],
        )
    )
    assert classify_category(tl) != "closed_derogatory"
    assert tl.legal_flags[:1] == ["already_disputed"]
    assert "closed_derogatory" not in tl.legal_flags


def test_closed_with_late_history_stays_derogatory():
    tl = enrich_tradeline(_tl(status="Paid, Closed.", payment_history="Late payments: 30 days x1"))
    assert tl.item_category == "closed_derogatory"
    assert tl.repair_priority == "high"


def test_health_counts_only_real_negatives():
    report = ParsedReport(
        tradelines=[
            _tl(id="a", status="Open. As Agreed", payment_history="Times late 30/60/90: 0/0/0"),
            _tl(id="b", status="Closed. As Agreed", remarks="Closed Or Paid", past_due="$0.00"),
            _tl(id="c", status="Closed. Charge Off", past_due="$500.00"),
        ]
    )
    health = build_health_summary(report)
    assert health.negative_count == 1
    assert health.high_priority_count == 1
    assert health.rules_version >= 2
