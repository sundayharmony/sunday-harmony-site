"""Credit Karma print (fake data, same layout as the real PDF's column-preserving text)."""

from app.models import ExtractedDocument
from app.parsers.base import parse_document_fallback

REPORT = """\
  View report from
  Nov 29, 2026
  JANE SAMPLE
  612
  Calculated using VantageScore 3.0
  Provided by TransUnion
  ADDRESSES REPORTED
  12 ELM ST
  SPRINGFIELD, IL
  62701-1234
  Accounts
  You can submit a dispute without leaving Credit Karma. Look for Direct Dispute in the details of the
  AUTO LOANS
  SAMPLE AUTO FIN  $3,000.00
  -
  Reported: Nov. 09, 2026  Needs Attention
  Balance  Highest Balance
  $3000  $20000
  Opened  Dec. 09, 2025 (11 mos)
  Current Payment Status  Charge-off
  Account status  Derogatory
  Type  Automobile
  Remarks  Profit and loss write-off
  Times 30/60/90+ days late  1/0/0
  Closed  No Info
  CREDIT CARDS
  SAMPLE CARD  $0.00  -
  Reported: Nov. 02, 2026  In good standing
  Balance  Credit limit
  $0  $500
  Opened  Sep. 03, 2025 (1 yr)
  Current Payment Status  Current
  Account status  Open
  Type  Credit Card
  Times 30/60/90+ days late  0/0/0
  Hard Inquiries
  SAMPLE LENDER  -
  Finance/Personal
  Inquiry: Oct. 02, 2026
  See an error?
  No contact information has been reported by this creditor.
  Credit Unions and Finance
  OTHER CU
  -
  Companies Other Than Personal
  Inquiry: Dec. 09, 2025
  No contact information has been reported by this creditor.
  Collections
  SAMPLE COLLECTOR LLC  $610.00
  -
  Reported: Nov. 25, 2026  Closed
  Balance  Highest Balance
  $610  $610
  Opened  Sep. 23, 2022 (4 yrs)
  Account status  Closed
  Type  Derogatory
  Remarks  Placed for collection
  Account information disputed by consumer
  Original Creditor Name  SAMPLE BANK N A
  Closed  Nov. 12, 2026
  Public Records
"""


def test_reads_credit_karma_accounts_inquiries_and_score():
    doc = ExtractedDocument(text=REPORT, file_type="txt", raw_path="")
    report = parse_document_fallback(doc)
    accounts = [t for t in report.tradelines if t.account_type != "Hard Inquiry"]
    inquiries = [t for t in report.tradelines if t.account_type == "Hard Inquiry"]

    assert [t.creditor for t in accounts] == ["SAMPLE AUTO FIN", "SAMPLE CARD", "SAMPLE COLLECTOR LLC"]
    assert [t.creditor for t in inquiries] == ["SAMPLE LENDER", "OTHER CU"]
    assert report.credit_health.scores.tuc == 612
    assert report.consumer.name == "JANE SAMPLE"
    assert report.consumer.addresses == ["12 ELM ST, SPRINGFIELD, IL 62701-1234"]

    auto, card, collection = accounts
    assert auto.status.startswith("Charge off") and "1/0/0" in auto.status
    assert auto.high_credit == "$20,000.00" and auto.date_opened == "12/09/2025"
    assert card.status == "Current" and card.credit_limit == "$500.00"
    assert collection.is_collection and collection.status == "Collection"
    assert "disputed by consumer" in collection.remarks
    assert "Original creditor: SAMPLE BANK N A" in collection.remarks
    assert all(t.bureaus == ["TUC"] for t in report.tradelines)
