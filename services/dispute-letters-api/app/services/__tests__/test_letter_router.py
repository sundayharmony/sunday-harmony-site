"""Selected inquiries must appear in bureau letters even without a typed reason."""

from __future__ import annotations

from app.models import ConsumerInfo, DisputePlanRequest, ParsedReport, Tradeline, TradelineSelection
from app.services.letter_router import build_plan


def test_selected_inquiry_with_empty_reason_is_in_experian_letter():
    inquiry = Tradeline(
        id="td-bank",
        creditor="TD BANK N.A.",
        account_exp="—",
        account_type="Inquiry",
        status="Inquiry",
        bureaus=["EXP"],
        dispute_bureaus=["EXP"],
        item_category="inquiry",
        selected=True,
        dispute_reason="",
        suggested_dispute_reason="",
        dispute_furnisher=False,
        analysis_notes="Recent bank inquiry; part of inquiry cluster during credit-seeking period.",
    )
    collection = Tradeline(
        id="verizon",
        creditor="VERIZON WIRELESS",
        account_exp="327445XXXXXXXX",
        status="Collection",
        is_collection=True,
        bureaus=["EXP"],
        dispute_bureaus=["EXP"],
        item_category="collection",
        selected=True,
        dispute_reason="Request complete deletion of this closed collection tradeline.",
        dispute_furnisher=False,
    )
    report = ParsedReport(
        consumer=ConsumerInfo(name="Test Client"),
        tradelines=[inquiry, collection],
    )
    request = DisputePlanRequest(
        session_id="s1",
        selections=[
            TradelineSelection(id="td-bank", selected=True, dispute_reason=""),
            TradelineSelection(id="verizon", selected=True, dispute_reason=collection.dispute_reason),
        ],
    )
    result = build_plan("s1", report, request)
    experian = next(p for p in result.plans if p.letter_type == "bureau_experian")
    creditors = [item.creditor for item in experian.items]
    assert "TD BANK N.A." in creditors
    assert "VERIZON WIRELESS" in creditors
    td = next(item for item in experian.items if item.creditor == "TD BANK N.A.")
    assert "§604" in td.dispute_reason
    assert "1681b" in td.dispute_reason


def _account_from_id(tid: str) -> str:
    digits = "".join(ch for ch in tid if ch.isdigit())
    if not digits:
        digits = str(sum(ord(ch) for ch in tid) % 10000)
    return digits.zfill(4)[-4:]


def _exp_tradeline(tid: str, creditor: str, account_exp: str | None = None) -> Tradeline:
    return Tradeline(
        id=tid,
        creditor=creditor,
        account_exp=account_exp or _account_from_id(tid),
        account_type="Credit Card",
        status="Open",
        bureaus=["EXP"],
        dispute_bureaus=["EXP"],
        selected=True,
        dispute_reason="Request deletion of inaccurate reporting.",
    )


def test_round1_disputed_status_keeps_grouped_bureau_letters():
    """In-progress statuses must not switch Round 1 onto per-item follow-up letters."""
    one = _exp_tradeline("one", "CAPITAL ONE")
    two = _exp_tradeline("two", "DISCOVER")
    report = ParsedReport(consumer=ConsumerInfo(name="Test Client"), tradelines=[one, two])
    request = DisputePlanRequest(
        session_id="s1",
        round_number=1,
        selections=[
            TradelineSelection(id="one", selected=True, item_status="disputed"),
            TradelineSelection(id="two", selected=True, item_status="selected_for_round"),
        ],
    )
    result = build_plan("s1", report, request)
    experian = [p for p in result.plans if p.letter_type == "bureau_experian"]
    assert len(experian) == 1
    creditors = {item.creditor for item in experian[0].items}
    assert creditors == {"CAPITAL ONE", "DISCOVER"}
    assert not any(p.letter_type == "method_of_verification" for p in result.plans)


def test_round2_verified_routes_to_method_of_verification():
    tl = _exp_tradeline("one", "CAPITAL ONE")
    report = ParsedReport(consumer=ConsumerInfo(name="Test Client"), tradelines=[tl])
    request = DisputePlanRequest(
        session_id="s1",
        round_number=2,
        selections=[TradelineSelection(id="one", selected=True, item_status="verified")],
    )
    result = build_plan("s1", report, request)
    assert [p.letter_type for p in result.plans] == ["method_of_verification"]
    assert result.plans[0].items[0].creditor == "CAPITAL ONE"


def test_round2_no_response_routes_to_warning():
    tl = _exp_tradeline("one", "CAPITAL ONE")
    report = ParsedReport(consumer=ConsumerInfo(name="Test Client"), tradelines=[tl])
    request = DisputePlanRequest(
        session_id="s1",
        round_number=2,
        selections=[TradelineSelection(id="one", selected=True, item_status="no_response")],
    )
    result = build_plan("s1", report, request)
    assert [p.letter_type for p in result.plans] == ["warning_intent"]


def test_round1_chunks_bureau_letters_at_seven_items():
    tradelines = [_exp_tradeline(f"t{i}", f"CREDITOR {i}") for i in range(8)]
    report = ParsedReport(consumer=ConsumerInfo(name="Test Client"), tradelines=tradelines)
    request = DisputePlanRequest(
        session_id="s1",
        round_number=1,
        selections=[TradelineSelection(id=f"t{i}", selected=True) for i in range(8)],
    )
    result = build_plan("s1", report, request)
    experian = [p for p in result.plans if p.letter_type == "bureau_experian"]
    assert len(experian) == 2
    assert [len(p.items) for p in experian] == [7, 1]
    assert experian[0].recipient_name == "Experian (letter 1 of 2)"
    assert experian[1].recipient_name == "Experian (letter 2 of 2)"


def test_round1_skips_renamed_duplicate_with_same_last4():
    short = _exp_tradeline("kikoff", "KIKOFF", "****1111")
    long = _exp_tradeline("kikoff-llc", "KIKOFF LENDING LLC", "XXXX1111")
    other = _exp_tradeline("cap-one", "CAPITAL ONE", "2222")
    report = ParsedReport(consumer=ConsumerInfo(name="Test Client"), tradelines=[short, long, other])
    request = DisputePlanRequest(
        session_id="s1",
        round_number=1,
        selections=[
            TradelineSelection(id="kikoff", selected=True),
            TradelineSelection(id="kikoff-llc", selected=True),
            TradelineSelection(id="cap-one", selected=True),
        ],
    )
    result = build_plan("s1", report, request)
    experian = next(p for p in result.plans if p.letter_type == "bureau_experian")
    creditors = [item.creditor for item in experian.items]
    assert creditors.count("KIKOFF") + creditors.count("KIKOFF LENDING LLC") == 1
    assert "CAPITAL ONE" in creditors


def test_round2_skips_renamed_duplicate_with_same_last4():
    short = _exp_tradeline("kikoff", "KIKOFF", "****1111")
    long = _exp_tradeline("kikoff-llc", "KIKOFF LENDING LLC", "XXXX1111")
    report = ParsedReport(consumer=ConsumerInfo(name="Test Client"), tradelines=[short, long])
    request = DisputePlanRequest(
        session_id="s1",
        round_number=2,
        selections=[
            TradelineSelection(id="kikoff", selected=True, item_status="verified"),
            TradelineSelection(id="kikoff-llc", selected=True, item_status="verified"),
        ],
    )
    result = build_plan("s1", report, request)
    mov = [p for p in result.plans if p.letter_type == "method_of_verification"]
    assert len(mov) == 1
    assert len(mov[0].items) == 1


def _round1_experian(*tradelines: Tradeline) -> list[str]:
    report = ParsedReport(consumer=ConsumerInfo(name="Test Client"), tradelines=list(tradelines))
    request = DisputePlanRequest(
        session_id="s1",
        round_number=1,
        selections=[TradelineSelection(id=t.id, selected=True) for t in tradelines],
    )
    result = build_plan("s1", report, request)
    return [item.creditor for p in result.plans if p.letter_type == "bureau_experian" for item in p.items]


def test_different_creditors_with_same_last4_both_get_disputed():
    creditors = _round1_experian(
        _exp_tradeline("a", "BANK A", "XXXX1234"),
        _exp_tradeline("b", "BANK B", "XXXX1234"),
    )
    assert creditors == ["BANK A", "BANK B"] or sorted(creditors) == ["BANK A", "BANK B"]


def test_masked_tail_numbers_are_not_treated_as_last4():
    """Two cards from one bank shown as "517800XXXXXXXXXX" are different accounts."""
    creditors = _round1_experian(
        _exp_tradeline("c1", "FST PREMIER", "517800XXXXXXXXXX"),
        _exp_tradeline("c2", "FST PREMIER", "517800XXXXXXXXXX"),
    )
    assert creditors.count("FST PREMIER") == 2


def test_round2_item_without_bureau_is_not_sent_to_transunion():
    tl = _exp_tradeline("nob", "NO BUREAU BANK")
    tl.bureaus = []
    tl.dispute_bureaus = []
    report = ParsedReport(consumer=ConsumerInfo(name="Test Client"), tradelines=[tl])
    request = DisputePlanRequest(
        session_id="s1",
        round_number=2,
        selections=[TradelineSelection(id="nob", selected=True, item_status="verified")],
    )
    result = build_plan("s1", report, request)
    assert not any("TransUnion" in p.recipient_name for p in result.plans)


def test_letters_to_the_same_party_in_one_run_get_distinct_titles():
    from app.models import LetterPlan
    from app.services.letter_jobs import _party_labels

    plans = [
        LetterPlan(id=f"p{i}", letter_type="cfpb_complaint", recipient_name="Consumer Financial Protection Bureau",
                   recipient_lines=[], statute="", items=[])
        for i in range(3)
    ] + [LetterPlan(id="tu", letter_type="bureau_transunion", recipient_name="TransUnion LLC",
                    recipient_lines=[], statute="", items=[])]
    labels = _party_labels(plans)
    assert labels["p1"] == "Consumer Financial Protection Bureau (letter 2 of 3)"
    assert len({labels["p0"], labels["p1"], labels["p2"]}) == 3
    assert labels["tu"] == "TransUnion"


if __name__ == "__main__":
    test_selected_inquiry_with_empty_reason_is_in_experian_letter()
    test_round1_disputed_status_keeps_grouped_bureau_letters()
    test_round2_verified_routes_to_method_of_verification()
    test_round2_no_response_routes_to_warning()
    test_round1_chunks_bureau_letters_at_seven_items()
    test_round1_skips_renamed_duplicate_with_same_last4()
    test_round2_skips_renamed_duplicate_with_same_last4()
    print("letter_router tests passed")


def _round2_request(count: int, **kwargs) -> tuple[ParsedReport, DisputePlanRequest]:
    tradelines = [_exp_tradeline(f"t{i}", f"CREDITOR {i}") for i in range(count)]
    report = ParsedReport(consumer=ConsumerInfo(name="Test Client"), tradelines=tradelines)
    request = DisputePlanRequest(
        session_id="s1",
        round_number=2,
        selections=[TradelineSelection(id=f"t{i}", selected=True) for i in range(count)],
        **kwargs,
    )
    return report, request


def _experian_item_count(result) -> int:
    return sum(len(p.items) for p in result.plans if p.letter_type == "bureau_experian")


def test_round2_defaults_to_one_item_per_bureau():
    report, request = _round2_request(5)
    assert _experian_item_count(build_plan("s1", report, request)) == 1


def test_admin_cap_sets_items_per_bureau_in_round2():
    report, request = _round2_request(5, max_items_per_bureau=3)
    assert _experian_item_count(build_plan("s1", report, request)) == 3


def test_admin_all_items_in_round2():
    report, request = _round2_request(5, force_one_item_per_bureau=False)
    assert _experian_item_count(build_plan("s1", report, request)) == 5


def test_admin_cap_limits_round1_bureau_letter():
    tradelines = [_exp_tradeline(f"t{i}", f"CREDITOR {i}") for i in range(6)]
    report = ParsedReport(consumer=ConsumerInfo(name="Test Client"), tradelines=tradelines)
    request = DisputePlanRequest(
        session_id="s1",
        round_number=1,
        max_items_per_bureau=2,
        selections=[TradelineSelection(id=f"t{i}", selected=True) for i in range(6)],
    )
    assert _experian_item_count(build_plan("s1", report, request)) == 2


def _report_for_missing_details() -> ParsedReport:
    merged = Tradeline(
        id="ally",
        creditor="ALLY FINANCIAL",
        account_tu="123456789****",
        account_exp="—",
        status="Open",
        bureaus=["TUC", "EXP", "EQF"],
        dispute_bureaus=["TUC", "EXP", "EQF"],
        dispute_reason="Late payment history is inaccurate.",
    )
    unknown_bureau = Tradeline(
        id="westlake",
        creditor="WESTLAKE FINANCIAL",
        status="Charge-off",
        remarks="Charged off; Account number: 9988XXXX",
        bureaus=["EXP"],
        dispute_bureaus=["EXP"],
        dispute_reason="Please delete.",
    )
    inquiry = Tradeline(
        id="inq-exeter",
        creditor="EXETER FINANCE",
        account_type="Hard Inquiry",
        date_opened="03/14/2026",
        bureaus=["EQF"],
        dispute_bureaus=["EQF"],
    )
    return ParsedReport(consumer=ConsumerInfo(name="Test Client"), tradelines=[merged, unknown_bureau, inquiry])


def test_every_bureau_letter_shows_the_account_number_and_inquiry_date():
    report = _report_for_missing_details()
    request = DisputePlanRequest(
        session_id="s1",
        selections=[TradelineSelection(id=t.id) for t in report.tradelines],
        max_items_per_bureau=10,
    )
    items = [it for p in build_plan("s1", report, request).plans for it in p.items]
    for it in items:
        if it.tradeline_id == "ally":
            assert it.account_number == "123456789****", it.bureau
        if it.tradeline_id == "westlake":
            assert it.account_number == "9988XXXX"
    inquiry = next(it for it in items if it.tradeline_id == "inq-exeter")
    assert inquiry.inquiry_date == "03/14/2026"
    assert {it.bureau for it in items if it.tradeline_id == "ally"} == {"TUC", "EXP", "EQF"}


def test_letter_text_prints_inquiry_date_and_fills_old_saved_plans():
    from app.models import LetterItem, LetterPlan
    from app.services.letter_generator import generate_letter

    report = _report_for_missing_details()
    # A plan saved before the fix: blank account number, no inquiry date.
    plan = LetterPlan(
        id="p1",
        letter_type="bureau_experian",
        recipient_name="Experian",
        recipient_lines=["P.O. Box 4500", "Allen, TX 75013"],
        statute="FCRA §611 (15 U.S.C. §1681i)",
        items=[
            LetterItem(tradeline_id="ally", creditor="ALLY FINANCIAL", account_number="", bureau="EXP"),
            LetterItem(tradeline_id="inq-exeter", creditor="EXETER FINANCE", account_number="", bureau="EQF"),
        ],
    )
    text = generate_letter(plan, report.consumer, report)
    assert "Account Number: 123456789****" in text
    assert "Inquiry Date: 03/14/2026" in text
    assert "Account Number: Not Reported" not in text
