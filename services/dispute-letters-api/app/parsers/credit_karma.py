"""Credit Karma printed report (TransUnion or Equifax), saved from the browser as a PDF.

Layout (column-preserving text, see identityiq_text.layout_text):

    AUTO LOANS
    KIA FIN AM  $3,516.00
    Reported: Nov. 09, 2026  Needs Attention
    Balance  Highest Balance
    $3516  $21780
    Opened  Dec. 09, 2025 (11 mos)
    Current Payment Status  Charge-off
    Account status  Derogatory
    Type  Automobile
    Times 30/60/90+ days late  1/0/0
    ...
    Hard Inquiries
    FOURSIGHT CA  -
    Finance/Personal
    Inquiry: Oct. 02, 2026

Credit Karma does not print account numbers.
"""

from __future__ import annotations

import re
import uuid
from datetime import datetime

from app.models import BureauCode, ConsumerInfo, ExtractedDocument, ParsedReport, Tradeline
from app.parsers.identityiq_text import layout_text

_BUREAUS: dict[str, BureauCode] = {"transunion": "TUC", "equifax": "EQF", "experian": "EXP"}

# Section heading -> account type for its cards.
_SECTIONS = {
    "auto loans": "Auto Loan (Installment)",
    "credit cards": "Credit Card (Revolving)",
    "other loans": "Installment Loan",
    "student loans": "Educational (Installment)",
    "mortgages": "Mortgage",
    "real estate": "Mortgage",
    "other accounts": "",
    "collections": "Collection",
}
_STOP = re.compile(r"^\s*(Hard Inquiries|Public Records|Suggested for your credit)\b")
_CARD = re.compile(r"^\s*(\S.*?)\s{2,}\$([\d,]+\.\d{2})(?:\s+-)?\s*$")
_REPORTED = re.compile(r"^\s*Reported:\s*([A-Z][a-z]{2}\.? \d{1,2}, \d{4})\s*(.*)$")
_INQUIRY = re.compile(r"^\s*Inquiry:\s*([A-Z][a-z]{2}\.? \d{1,2}, \d{4})")


def can_parse_text(text: str) -> bool:
    return "Credit Karma" in text and bool(re.search(r"Provided by (TransUnion|Equifax)", text))


def parse(doc: ExtractedDocument) -> ParsedReport:
    text = layout_text(doc)
    # A screenshot saved as PDF has no text layer: its text is OCR, without the column
    # spacing ("NAME  $0.00") a real Credit Karma print has.
    ocr = doc.ocr_used or not any(_CARD.match(line) for line in text.splitlines())
    if ocr:
        text = doc.text or text
    lines = [ln.rstrip() for ln in text.splitlines()]
    # The bureau comes only from "Provided by"; Credit Karma's Equifax pages still say
    # "ongoing dispute with TransUnion" under every account.
    bureau = _BUREAUS.get(_first(r"Provided by (TransUnion|Equifax)", text).lower(), "TUC")
    if ocr:
        tradelines = _ocr_accounts(lines, bureau) + _ocr_inquiries(lines, bureau)
    else:
        tradelines = _accounts(lines, bureau) + _inquiries(lines, bureau)
    report = ParsedReport(
        source="fallback_parser",
        report_date=_date(_first(r"View report from\s+([A-Z][a-z]{2}\.? \d{1,2}, \d{4})", text)),
        consumer=_consumer(lines),
        tradelines=tradelines,
        file_type=doc.file_type,
        ocr_used=doc.ocr_used,
        extraction_quality=doc.extraction_quality,
    )
    score = _first(r"\n\s*(\d{3})\s*\n\s*Calculated using VantageScore", text)
    if ocr:
        report.analysis_summary = "Read from a Credit Karma screenshot (OCR). Check names and amounts against the report."
    if score:
        setattr(report.credit_health.scores, bureau.lower(), int(score))
    return report


def _accounts(lines: list[str], bureau: BureauCode) -> list[Tradeline]:
    out: list[Tradeline] = []
    section = ""
    starts: list[tuple[int, str]] = []
    for i, line in enumerate(lines):
        if _STOP.match(line) and not line.strip().startswith("Collections"):
            # Inquiries and public records sit between the loan sections and Collections.
            section = "stop"
        heading = line.strip().lower()
        if heading in _SECTIONS:
            section = heading
            continue
        if section in ("", "stop"):
            continue
        card = _CARD.match(line)
        after = [lines[j] for j in range(i + 1, min(i + 6, len(lines))) if lines[j].strip() not in ("", "-")]
        reported = _REPORTED.match(after[0]) if after else None
        if card and reported:
            starts.append((i, section))
    for k, (start, sec) in enumerate(starts):
        end = starts[k + 1][0] if k + 1 < len(starts) else len(lines)
        block = lines[start:end]
        cut = next((j for j, ln in enumerate(block) if _STOP.match(ln) or ln.strip() == "Collections"), None)
        if cut and cut > 0:
            block = block[:cut]
        tl = _account(block, sec, bureau)
        if tl:
            out.append(tl)
    return out


def _account(block: list[str], section: str, bureau: BureauCode) -> Tradeline | None:
    card = _CARD.match(block[0])
    if not card:
        return None
    body = "\n".join(ln.strip() for ln in block)
    reported = next((m for m in map(_REPORTED.match, block[1:6]) if m), None)
    standing = reported.group(2).strip() if reported else ""

    def field(label: str) -> str:
        value = _first(rf"(?m)^{label}\s{{2,}}(.+)$", body)
        return "" if value in ("No Info", "-") else value

    pair = _pairs(block)
    payment = field("Current Payment Status")
    account_status = field("Account status")
    late = field(r"Times 30/60/90\+ days late").replace(" ", "")
    late_history = f"Times late 30/60/90: {late}" if late and any(b != "0" for b in late.split("/")) else ""
    worst = field("Worst Payment Status")
    collection = section == "collections"

    status = _status(payment, account_status, standing, collection)
    if late_history and late_history not in status:
        status = f"{status}; {late_history}".strip("; ")
    elif not late_history and re.search(r"(?i)\d+.\d+ days late|120\+", worst) and not re.search(r"(?i)late", status):
        status = f"{status}; Worst: {worst}".strip("; ")

    remarks = _remarks(block)
    original = field("Original Creditor Name")
    if original:
        remarks.append(f"Original creditor: {original}")
    responsibility = field("Responsibility")
    if responsibility:
        remarks.insert(0, f"Responsibility: {responsibility}")
    closed = _date(field("Closed"))
    if closed and not re.search(r"(?i)closed", " ".join(remarks)):
        remarks.append(f"Closed {closed}")

    account_type = _SECTIONS.get(section, "")
    card_type = field("Type")
    if not collection and card_type and card_type.lower() != "derogatory" and section in ("other loans", "other accounts"):
        account_type = f"{card_type} (Installment)" if section == "other loans" else card_type

    return Tradeline(
        id=str(uuid.uuid4()),
        creditor=card.group(1).strip(),
        account_type=account_type,
        status=status,
        balance=_money(pair.get("Balance") or f"${card.group(2)}"),
        past_due=_money(field("Amount past due")),
        credit_limit=_money(pair.get("Credit limit", "")),
        high_credit=_money(pair.get("Highest Balance", "")),
        date_opened=_date(re.sub(r"\s*\(.*\)$", "", field("Opened"))),
        last_reported=_date(reported.group(1)) if reported else "",
        monthly_payment=_money(field("Monthly payment")),
        payment_history=late_history,
        remarks="; ".join(remarks),
        bureaus=[bureau],
        dispute_bureaus=[bureau],
        is_collection=collection or bool(re.search(r"(?i)collection", f"{payment} {status}")),
        analysis_notes="Credit Karma does not show account numbers; get them from the bureau report before mailing.",
    )


_LABELS = re.compile(
    r"^(Times 30/60/90|Original Creditor Name|Closed\s{2,}|Closed$|See an error|Account status|Type\s{2,}|"
    r"Responsibility|Creditor Information|Dispute$)"
)


def _remarks(block: list[str]) -> list[str]:
    """'Remarks  Placed for collection' plus the remark lines under it, each once."""
    out: list[str] = []
    for i, line in enumerate(block):
        first = re.match(r"^\s*Remarks\s{2,}(.+)$", line)
        if not first:
            continue
        candidates = [first.group(1).strip()]
        for nxt in block[i + 1 : i + 8]:
            text = nxt.strip()
            if not text or _LABELS.match(text):
                break
            candidates.append(text)
        for remark in candidates:
            if remark not in ("No Info", "-") and remark not in out:
                out.append(remark)
        break
    return out


def _status(payment: str, account_status: str, standing: str, collection: bool) -> str:
    if collection:
        return "Collection"
    pay = payment.strip()
    late = re.match(r"(?i)(\d+)\+?(?:-\d+)?\s+days late", pay)
    if late:
        pay = f"Late {late.group(1)} Days"
    elif re.match(r"(?i)charge.?off", pay):
        pay = "Charge off"
    if re.match(r"(?i)closed", standing) or account_status.lower() == "closed":
        if pay and pay.lower() not in ("closed", "current"):
            return f"Closed. {pay}"
        return "Closed" if pay.lower() != "current" else "Closed. Current"
    return pay or account_status or standing


def _pairs(block: list[str]) -> dict[str, str]:
    """'Balance  Highest Balance' then '$3516  $21780': a two-column label row and its values."""
    out: dict[str, str] = {}
    for i, line in enumerate(block[:-1]):
        labels = re.split(r"\s{2,}", line.strip())
        if labels and labels[0] == "Balance":
            values = re.split(r"\s{2,}", block[i + 1].strip())
            out.update({label: value for label, value in zip(labels, values) if value not in ("No Info", "-")})
            break
    return out


def _inquiries(lines: list[str], bureau: BureauCode) -> list[Tradeline]:
    start = next((i for i, ln in enumerate(lines) if ln.strip() == "Hard Inquiries"), None)
    if start is None:
        return []
    end = next((i for i in range(start + 1, len(lines)) if re.match(r"^\s*(Collections|Public Records)\s*$", lines[i])), len(lines))
    out: list[Tradeline] = []
    pending: list[str] = []  # all-caps lines seen since the previous inquiry ended
    for line in lines[start + 1 : end]:
        text = line.strip()
        if not text or text == "-":
            continue
        date = _INQUIRY.match(text)
        if date:
            name = pending[0] if pending else ""
            if name:
                out.append(
                    Tradeline(
                        id=str(uuid.uuid4()),
                        creditor=name,
                        account_type="Hard Inquiry",
                        date_opened=_date(date.group(1)),
                        last_reported=_date(date.group(1)),
                        bureaus=[bureau],
                        dispute_bureaus=[bureau],
                    )
                )
            pending = []
            continue
        if text.startswith(("See an error", "Find out how", "No contact information")):
            pending = []
            continue
        name = re.sub(r"\s+-$", "", text)
        # Names are capitals ("TD AUTO FIN"); industries are Title Case ("Finance/Personal").
        if name == name.upper() and re.search(r"[A-Z]", name) and not re.search(r"\(\d{3}\)|\d{5}", name):
            pending.append(name)
    return out


def _consumer(lines: list[str]) -> ConsumerInfo:
    name = ""
    for i, line in enumerate(lines[:60]):
        if re.match(r"^\s*Calculated using VantageScore", line):
            # The name is the capitals line above the score ("JAMAL GEORGE", "552"); OCR can
            # drop the big score, so look for the name itself rather than counting lines.
            above = [ln.strip() for ln in lines[max(0, i - 6) : i] if ln.strip()]
            name = next((ln for ln in reversed(above) if re.fullmatch(r"[A-Z][A-Z .'\-]{2,}", ln)), "")
            break
    addresses: list[str] = []
    try:
        at = next(i for i, ln in enumerate(lines) if ln.strip() == "ADDRESSES REPORTED")
    except StopIteration:
        return ConsumerInfo(name=name)
    chunk: list[str] = []
    for line in lines[at + 1 : at + 30]:
        text = line.strip()
        if not text:
            continue
        if text == "Accounts":
            break
        chunk.append(text)
        if re.fullmatch(r"\d{5}(?:-\d{4})?", text):
            street, city = (chunk[:-2], chunk[-2]) if len(chunk) >= 3 else (chunk[:-1], "")
            addresses.append(f"{' '.join(street)}, {city} {text}".replace(" ,", ","))
            chunk = []
    return ConsumerInfo(name=name, addresses=addresses)


def _money(value: str) -> str:
    value = (value or "").strip()
    match = re.fullmatch(r"\$?([\d,]+)(?:\.(\d{2}))?", value)
    if not match:
        return ""
    return f"${int(match.group(1).replace(',', '')):,}.{match.group(2) or '00'}"


def _date(value: str) -> str:
    value = (value or "").strip().replace(".", "")
    for fmt in ("%b %d, %Y",):
        try:
            return datetime.strptime(value, fmt).strftime("%m/%d/%Y")
        except ValueError:
            pass
    return ""


def _first(pattern: str, text: str) -> str:
    match = re.search(pattern, text or "")
    return match.group(1).strip() if match else ""


# --- OCR (screenshot) mode -------------------------------------------------
# Two-column rows merge ("Current Payment Status Charge-off Closed No Info"), labels and
# values are one space apart and headers can be garbled ("j Reportec:"), so cards are found
# by their "Reported" line and fields by label plus a known value shape.

_OCR_REPORTED = re.compile(r"^(?:[\W_]|[jl|]\s)*Report\w*:?\s*([A-Z][a-z]{2}\.? \d{1,2}, \d{4})?\s*(.*)$")
_OCR_SECTIONS = {**_SECTIONS, "other accounts": ""}
_PAY = r"(Charge-?off|Collection|Current|Paid|Repossession|Foreclosure|\d+\+?(?:-\d+)? Days Late)"


def _ocr_name(line: str) -> tuple[str, str]:
    """'| CHIMEFIN/STRIDE BANK' / 'Lead Bank $0.00 _' -> (name, '$0.00')."""
    text = re.sub(r"^[|\W]+", "", line.strip())
    amount = _first(r"(\$[\d,]+\.\d{2})", text)
    name = re.sub(r"\s*\$[\d,]+\.\d{2}.*$", "", text)
    name = re.sub(r"[\s_\-|]+$", "", name).strip()
    return name, amount


def _ocr_accounts(lines: list[str], bureau: BureauCode) -> list[Tradeline]:
    starts: list[tuple[int, int, str]] = []  # (name line, reported line, section)
    section = ""
    for i, line in enumerate(lines):
        text = line.strip()
        if text.lower() in _OCR_SECTIONS:
            section = text.lower()
            continue
        if re.match(r"^(Hard Inquiries|Public Records)\b", text):
            section = "stop"
            continue
        if section in ("", "stop") or not _OCR_REPORTED.match(text) or not text.lower().lstrip("|j ").startswith("report"):
            continue
        # The name line is just above; skip garbled copies of the "Reported:" line.
        prev = next(
            (k for k in range(i - 1, max(i - 4, -1), -1) if lines[k].strip() and not re.match(r"^\W*\w+:\s", lines[k].strip())),
            None,
        )
        if prev is None:
            continue
        name, _ = _ocr_name(lines[prev])
        if name and len(name) >= 2 and name.lower() not in _OCR_SECTIONS:
            starts.append((prev, i, section))
    out: list[Tradeline] = []
    for k, (name_at, rep_at, section) in enumerate(starts):
        end = starts[k + 1][0] if k + 1 < len(starts) else len(lines)
        block = lines[name_at:end]
        # Details of a card stop at its dispute box; text after it belongs to the layout.
        stop = next((j for j, ln in enumerate(block) if "Go to" in ln and "center" in ln), None)
        if stop:
            block = block[: stop + 1]
        cut = next((j for j, ln in enumerate(block) if re.match(r"^\s*(Hard Inquiries|Public Records)\b", ln)), None)
        if cut:
            block = block[:cut]
        out.append(_ocr_account(block, lines[rep_at], section, bureau))
    return out


def _ocr_account(block: list[str], reported_line: str, section: str, bureau: BureauCode) -> Tradeline:
    name, header_amount = _ocr_name(block[0])
    body = "\n".join(ln.strip() for ln in block)
    reported = _OCR_REPORTED.match(reported_line.strip())
    standing = (reported.group(2) or "").strip() if reported else ""
    collection = section == "collections"
    payment = _first(rf"(?i)Current Payment Status\s+{_PAY}", body)
    account_status = _first(r"(?i)Account status\s+(Paid and Closed|Open|Closed|Derogatory|Transferred)", body)
    raw_late = _first(r"Times 30/\d0/90\+ days late\s+(\S+)", body)
    late = raw_late.translate(str.maketrans({"o": "0", "O": "0", "l": "1", "I": "1"}))
    late = late if re.fullmatch(r"\d+/\d+/\d+", late) else ""
    # OCR misreads 0 as 9 or 90: trust "100% of payments on time", and treat counts above 36
    # (three years of monthly lates) as unreadable rather than real.
    if re.search(r"made 100% of payments", body):
        late = "0/0/0"
    elif late and any(int(n) > 36 for n in late.split("/")):
        late = ""
    unreadable = bool(raw_late) and not late
    late_history = f"Times late 30/60/90: {late}" if late and any(b != "0" for b in late.split("/")) else ""
    status = _status(payment, account_status, standing, collection)
    if late_history and late_history not in status:
        status = f"{status}; {late_history}".strip("; ")

    pair_label = re.search(r"(?m)^Balance\s+(Highest Balance|Credit limit)\b", body)
    balance = other = ""
    if pair_label:
        after = body[pair_label.end() :].lstrip("\n").split("\n", 1)[0]
        values = re.findall(r"\$[\d,]+|No Info", after)
        balance = values[0] if values else ""
        other = values[1] if len(values) > 1 else ""
    remarks: list[str] = []
    for match in re.finditer(r"(?m)Remarks\s+(.+)$", body):
        remark = re.sub(r"\s+(Times 30/60/90.*|Closed\s+.*)$", "", match.group(1)).strip()
        if remark and remark not in ("No Info",) and remark not in remarks:
            remarks.append(remark)
    card_type = _first(r"(?m)\bType\s+([A-Z][A-Za-z ]{1,40}?)\s*$", body)
    account_type = _OCR_SECTIONS.get(section, "")
    if not collection and card_type and section in ("other loans", "other accounts"):
        account_type = f"{card_type} (Installment)" if section == "other loans" else card_type
    return Tradeline(
        id=str(uuid.uuid4()),
        creditor=name,
        account_type=account_type,
        status=status,
        balance=_money(header_amount) or _money(balance),
        past_due=_money(_first(r"Amount past due\s+(\$[\d,]+)", body)),
        credit_limit=_money(other) if pair_label and "limit" in pair_label.group(1).lower() else "",
        high_credit=_money(other) if pair_label and "Highest" in pair_label.group(1) else "",
        date_opened=_date(_first(r"Opened\s+([A-Z][a-z]{2}\.? \d{1,2}, \d{4})", body)),
        last_reported=_date(reported.group(1) or "") if reported else "",
        payment_history=late_history,
        remarks="; ".join(remarks),
        bureaus=[bureau],
        dispute_bureaus=[bureau],
        is_collection=collection or bool(re.search(r"(?i)collection", f"{payment} {status}")),
        analysis_notes="Read from a Credit Karma screenshot. Check names and amounts against the report; "
        "Credit Karma does not show account numbers."
        + (" The times-late count could not be read; check it on the report." if unreadable else ""),
    )


def _ocr_inquiries(lines: list[str], bureau: BureauCode) -> list[Tradeline]:
    out: list[Tradeline] = []
    for i, line in enumerate(lines):
        date = re.match(r"^\s*Inquiry:\s*([A-Z][a-z]{2}\.? \d{1,2}, \d{4})", line)
        if not date:
            continue
        prev = next((lines[k].strip() for k in range(i - 1, max(i - 3, -1), -1) if lines[k].strip()), "")
        # "MATT BLATT INC DBAM Automobile Dealers, New": the name is the leading capitals.
        words = []
        for word in prev.split():
            if re.search(r"[a-z]", word):
                break
            words.append(word)
        name = re.sub(r"[\s_\-|]+$", "", " ".join(words)).strip()
        if len(name) < 2:
            continue
        out.append(
            Tradeline(
                id=str(uuid.uuid4()),
                creditor=name,
                account_type="Hard Inquiry",
                date_opened=_date(date.group(1)),
                last_reported=_date(date.group(1)),
                bureaus=[bureau],
                dispute_bureaus=[bureau],
            )
        )
    return out

