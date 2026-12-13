from __future__ import annotations

import re
from pathlib import Path

from app.config import LETTERS_DIR
from app.models import ConsumerInfo, LetterPlan
from app.services.letter_formatter import finalize_letter, normalize_letter_source
from app.services.letter_router import fill_item_details


def _consumer_name_display(consumer: ConsumerInfo) -> str:
    name = (consumer.name or "[Your Name]").strip()
    return name.upper() if name and not name.startswith("[") else name


def _current_and_prior_addresses(consumer: ConsumerInfo) -> tuple[str, list[str]]:
    addresses = [a.strip() for a in consumer.addresses if a and a.strip()]
    if not addresses:
        return "[Your Address]", []
    return _mailing_lines(addresses[0]), addresses[1:]


def _mailing_lines(address: str) -> str:
    """Street (with apartment) on one line, "City, ST 12345" on the next, like an envelope."""
    if "\n" in address:
        return address
    match = re.search(r",\s*([^,]+,\s*[A-Z]{2}\s+\d{5}(?:-\d{4})?)\s*$", address)
    if not match:
        return address
    return f"{address[: match.start()].strip()}\n{match.group(1).strip()}"


def _format_ssn_for_letter(consumer: ConsumerInfo) -> str:
    """Format SSN for mailed dispute letters. Prefer full 9-digit SSN when available."""
    raw = (consumer.ssn or consumer.ssn_last4 or "").strip()
    if not raw:
        return "Not Provided"
    digits = re.sub(r"\D", "", raw)
    if len(digits) == 9:
        return f"{digits[:3]}-{digits[3:5]}-{digits[5:]}"
    if len(digits) >= 4:
        return f"XXX-XX-{digits[-4:]}"
    return raw


def _format_dob_for_letter(consumer: ConsumerInfo) -> str:
    return (consumer.dob or "").strip() or "Not Provided"


_DISPUTE_OPENER_RE = re.compile(
    r"\bi\s+dispute(?:\s+this\s+tradeline)?\s+as\s+inaccurate\s+and\s+unverifiable\b",
    re.I,
)
_STATUTE_611_RE = re.compile(
    r"(?:pursuant\s+to|under)\s+(?:fcra\s*)?§?\s*611\b|15\s*u\.?\s*s\.?\s*c\.?\s*§?\s*1681i\b",
    re.I,
)
_DELETE_ASK_RE = re.compile(r"\b(?:delet(?:e|ion|ing)|remov(?:e|al)|correct)\b", re.I)
_FURNISHER_623_RE = re.compile(
    r"§\s*623\b|1681s-2|obtain verification from the furnisher|furnisher investigation",
    re.I,
)
_CLEAN_PROFILE_ASK_RE = re.compile(
    r"[^.]*\bclean credit profile\b[^.]*\.",
    re.I,
)


def _normalize_basis_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


def _split_basis_sentences(text: str) -> list[str]:
    """Split on sentence boundaries without breaking U.S.C. / FCRA § cites."""
    protected: list[str] = []

    def _stash(match: re.Match[str]) -> str:
        protected.append(match.group(0))
        return f"«{len(protected) - 1}»"

    # Keep common legal abbreviations intact through the sentence splitter.
    masked = re.sub(r"\bU\.S\.C\.", _stash, text, flags=re.I)
    masked = re.sub(r"\bP\.O\.", _stash, masked, flags=re.I)
    parts = re.split(r"(?<=[.!?])\s+", masked)
    restored: list[str] = []
    for part in parts:
        sentence = part.strip()
        if not sentence:
            continue
        for index, original in enumerate(protected):
            sentence = sentence.replace(f"«{index}»", original)
        restored.append(sentence)
    return restored


_LEADING_611_RE = re.compile(
    r"^(?:pursuant\s+to|under)\s+(?:fcra\s*)?§?\s*611(?:\s*\([^)]*\))?\s*,?\s*",
    re.I,
)


def _collapse_duplicate_sentences(text: str) -> str:
    """Drop exact duplicates and repeated statute openers while keeping order."""
    kept: list[str] = []
    seen: set[str] = set()
    saw_dispute_opener = False
    saw_611 = False
    saw_623 = False
    for part in _split_basis_sentences(_normalize_basis_whitespace(text)):
        sentence = part if part[-1:] in ".!?" else f"{part}."
        lower = sentence.lower()
        if _DISPUTE_OPENER_RE.search(lower):
            if saw_dispute_opener:
                continue
            saw_dispute_opener = True
        if _FURNISHER_623_RE.search(lower):
            if saw_623:
                continue
            saw_623 = True
        if _STATUTE_611_RE.search(lower):
            if saw_611:
                # Keep the substance; drop a second "Pursuant to/Under FCRA §611..." lead-in.
                stripped = _LEADING_611_RE.sub("", sentence).strip()
                if not stripped or len(stripped) < 8:
                    continue
                sentence = stripped[0].upper() + stripped[1:] if stripped[0].islower() else stripped
                if sentence[-1:] not in ".!?":
                    sentence += "."
                lower = sentence.lower()
            saw_611 = True
        key = re.sub(r"\s+", " ", lower).strip()
        if key in seen:
            continue
        seen.add(key)
        kept.append(sentence)
    return " ".join(kept).strip()


# Older saved reasons used phrasing that asserts facts the client never stated, or internal
# analyst notes with bureau codes. Rewrite them before they reach a mailed letter.
_VOICE_FIXES: list[tuple[re.Pattern[str], str]] = [
    (
        re.compile(r"Late/delinquent reporting appears on [A-Z, ]+ without a documented cross-bureau conflict\.\s*", re.I),
        "",
    ),
    (
        re.compile(r"Payment history differs across reporting bureaus:[^.]*(?:\.|$)\s*", re.I),
        "The credit bureaus that report this account show different payment history for it. ",
    ),
    (
        re.compile(r"Same payment-history defect \([^)]*\) on all reporting bureaus \([^)]*\)\.\s*", re.I),
        "",
    ),
    (
        re.compile(r"\bI dispute this (?:tradeline|item|information|account) as inaccurate and unverifiable(?: as reported)?", re.I),
        "I dispute the accuracy and completeness of this account as reported",
    ),
    (re.compile(r"\s+and §\s*623 \(15 U\.S\.C\. §1681s-2\)"), ""),
    (re.compile(r"\s*Obtain verification from the furnisher pursuant to FCRA §623 \(15 U\.S\.C\. §1681s-2\)\.", re.I), ""),
]


def consumer_voice(text: str) -> str:
    for pattern, replacement in _VOICE_FIXES:
        text = pattern.sub(replacement, text)
    return re.sub(r"\s{2,}", " ", text).strip()


def compose_basis_of_dispute(
    *,
    recipient: str,
    statute: str,
    status: str,
    reason: str,
) -> str:
    """One concise Basis of Dispute paragraph — no stacked openers or duplicate FCRA asks."""
    body = consumer_voice(_CLEAN_PROFILE_ASK_RE.sub(" ", reason or ""))
    body = _normalize_basis_whitespace(body)
    body = _collapse_duplicate_sentences(body)

    if not body:
        body = (
            f"I dispute the accuracy and completeness of this account as reported under {statute} "
            f"and request that {recipient} delete or correct any information that cannot be verified."
        )

    lower = body.lower()
    has_dispute = bool(_DISPUTE_OPENER_RE.search(lower) or re.search(r"\bi dispute\b", lower))
    has_611 = bool(_STATUTE_611_RE.search(lower) or (statute and statute.lower() in lower))
    has_delete = bool(_DELETE_ASK_RE.search(lower))
    has_623 = bool(_FURNISHER_623_RE.search(lower))

    pieces: list[str] = []
    if not has_dispute and not has_611:
        pieces.append(
            f"Pursuant to {statute}, I dispute the accuracy and completeness of this account as reported."
        )
    elif not has_dispute and has_611:
        pieces.append("I dispute the accuracy and completeness of this account as reported.")

    pieces.append(body.rstrip(". ") + ".")

    if not has_delete:
        closed_like = bool(
            re.search(r"closed|collection|charge.?off|paid\s*/?\s*closed", status or "", re.I)
        )
        if closed_like:
            pieces.append(
                f"I request that {recipient} delete the entire tradeline if the furnisher cannot "
                f"verify every reported field as accurate and complete."
            )
        else:
            pieces.append(
                f"I request that {recipient} delete or correct any information that cannot be verified."
            )

    # No "obtain verification from the furnisher (§623)" line: §623 duties belong to the
    # furnisher; the bureau's duty to pass the dispute on is in the §611 paragraph.
    del has_623

    return _collapse_duplicate_sentences(" ".join(pieces))


def build_letter_prompt(
    plan: LetterPlan,
    consumer: ConsumerInfo,
    intelligence_notes: list[str] | None = None,
) -> str:
    items_block = "\n".join(
        f"- Creditor: {it.creditor}; Account: {it.account_number}; Bureau: {it.bureau}; "
        f"Status: {it.status}; Balance: {it.balance}; Reason: {it.dispute_reason}"
        for it in plan.items
    )
    addr = "\n".join(plan.recipient_lines)
    consumer_addrs = "\n".join(consumer.addresses) if consumer.addresses else "[Consumer address]"
    letter_kind = (
        "credit bureau"
        if plan.letter_type.startswith("bureau_")
        or plan.letter_type
        in {
            "method_of_verification",
            "warning_intent",
            "reinvestigation",
            "cfpb_complaint",
        }
        else "data furnisher"
        if plan.letter_type in {"furnisher", "debt_validation"}
        else "recipient"
    )
    is_bureau = plan.letter_type.startswith("bureau_") or plan.letter_type in {
        "method_of_verification",
        "warning_intent",
        "reinvestigation",
    }
    if plan.letter_type == "method_of_verification":
        opening_ask = (
            ", a description of the reinvestigation procedure under FCRA §611(a)(6)(B)(iii) and §611(a)(7), "
            "the name and contact information of any person contacted to verify the information, "
            "and deletion of any item that cannot be verified"
        )
    elif plan.letter_type == "warning_intent":
        opening_ask = (
            ", completion of the overdue reinvestigation, written results, "
            "and notice that continued noncompliance may result in further escalation including "
            "a complaint to the Consumer Financial Protection Bureau and civil remedies under "
            "FCRA §616 and §617"
        )
    elif plan.letter_type == "reinvestigation":
        opening_ask = (
            ", a fresh reasonable reinvestigation of the updated or remaining inaccurate data, "
            "deletion or correction of unverifiable fields, and written results"
        )
    elif plan.letter_type == "debt_validation":
        opening_ask = (
            ", validation of the alleged debt under FDCPA §809, identification of the original "
            "creditor, and cessation of collection activity until validation is provided"
        )
    elif plan.letter_type == "cfpb_complaint":
        opening_ask = (
            ", supervisory attention to the unresolved FCRA / FDCPA violations described below, "
            "and written confirmation of the agency response"
        )
    elif is_bureau:
        opening_ask = (
            " at no cost, furnisher notice within five business days under FCRA §611(a)(2), "
            "review of all submitted information, deletion/correction of unverifiable items, "
            "and written results with an updated consumer report if changes are made"
        )
    else:
        opening_ask = (
            ", verification under applicable FCRA furnisher duties, "
            "and written confirmation of the outcome"
        )
    intel_block = ""
    if intelligence_notes:
        intel_block = (
            "\n\nCREDIT INTELLIGENCE CONTEXT (use only facts that match the disputed items; "
            "do not invent dates or balances):\n"
            + "\n".join(f"- {n}" for n in intelligence_notes[:20])
        )

    return f"""Draft a formal FCRA dispute letter for a {letter_kind}.

Before writing, read:
- knowledge/fcra/key-sections.md
- knowledge/citations.yaml
- knowledge/credit-intelligence/factor-framework.md

Apply the credit-letter-legal skill conventions. Use dual citations (e.g. {plan.statute}).
Cite legal provisions only when supported by the facts of these accounts.

Recipient:
{plan.recipient_name}
{addr}

Consumer:
Name: {consumer.name}
DOB: {consumer.dob}
SSN: {_format_ssn_for_letter(consumer)}
Addresses (first is current; any others are prior addresses on file):
{consumer_addrs}

Disputed items:
{items_block}
{intel_block}

CLEAN-PROFILE PRIORITY:
- Lead with (and emphasize deletion of) collections, charge-offs, and closed/paid accounts that still show late history or other negatives. Ground deletion requests in FCRA accuracy/completeness verification — never argue that an account is "not useful to a clean credit profile."
- For those accounts, the primary ask is DELETE the tradeline if unverifiable; correction is only the fallback.
- Do not soft-pedal closed negatives as mere status tweaks.
- Tailor Basis of Dispute language to each account's specific facts (dates, balances, status inconsistencies, possible obsolescence).

FORMAT: match a polished mailed business letter (like a finished Experian dispute PDF):

1) First line: today's date as Month DD, YYYY (e.g. July 24, 2026). Do NOT write "Page X/Y". Pagination is added when printing.
2) Blank line, then consumer full name in ALL CAPS on its own line.
3) Consumer current address on the next two lines: street and unit on one line, then "City, ST ZIP". No labels here.
4) Do NOT put Date of Birth or Social Security Number in this opening block; they go only under Consumer Identification.
5) Blank line, then recipient name, then recipient address lines.
6) Blank line, then exactly one RE line starting with "Re: " (not "RE:"). Example:
   Re: Formal Dispute of Credit Report Information, {plan.statute}
7) Blank line, then salutation: "Dear Sir or Madam:"
8) One or two short opening paragraphs stating this is a formal dispute under {plan.statute}, requesting a reasonable reinvestigation{opening_ask}.

9) Section heading on its own line (Title Case, NOT ALL CAPS): Consumer Identification
   Then labeled fields (one per line):
   Full Name: ...
   Date of Birth: ...
   Social Security Number: ...
   Current Address:  (next lines = address, no bullets)
   If more than one consumer address was provided, add:
   Additional Addresses on File:
   ● address one
   ● address two
   (Use a filled circle bullet "●", not dashes.)

10) Section heading: Disputed Tradelines
   Order accounts so closed, paid, collection, and other obsolete negatives come first.
   For EACH disputed account, use this exact block structure (blank line between accounts):

**Creditor Name Exactly As Given**
Account Number: ...
Reported Status: ...
Reported Balance: ...
Basis of Dispute:
<ONE concise paragraph. Use the consumer's dispute reason as the core. Do NOT repeat the same opener (e.g. "I dispute this tradeline as inaccurate and unverifiable") or restack the same FCRA cite. Mention {plan.statute} at most once. For closed/paid/collection accounts, include one clear deletion ask if unverifiable. Wrap the creditor name on the first line in **double asterisks** for bold.>

11) Section heading: Statutory Reinvestigation Requirements
    Short intro sentence, then ● bullet list of the recipient's statutory duties (bureau: 30-day reinvestigation, 5-business-day furnisher notice, review of evidence, delete/modify unverifiable data, written results). Cite {plan.statute} and related FCRA sections accurately.

12) Section heading: Requested Outcome
    Lead with deletion: for each disputed tradeline, especially closed, paid, collection, or otherwise obsolete negatives, delete the account if it cannot be verified as accurate and complete. Only alternatively correct inaccurate fields (status, balance, past-due, payment history, delinquency ratings). Ask that written results be mailed to the address above.

13) Closing paragraph thanking them and expecting FCRA compliance.
14) Closing: "Respectfully," then two blank lines, then the consumer's name in normal title/case (not ALL CAPS). Keep that printed name as plain text only. The formatter places a cursive signature of the same name on the right side of the page next to it — do not draw ASCII art.
15) After the sign-off name, section heading: Enclosures
    Then always include these bullets (the mailing packet attaches these copies):
    ● Copy of government-issued photo identification
    ● Photo of mail showing your name and current address
    Do NOT mention account screenshots, credit score pages, or score dashboards.

Rules:
- Professional tone suitable for certified mail. No legal-advice disclaimer in the letter body.
- Do NOT use markdown headers (#), numbered lists, or italic *emphasis*. Only **bold** on creditor name lines.
- Use "● " for bullets under Additional Addresses and Statutory Requirements.
- Do NOT invent facts not provided (balances, statuses, addresses, account numbers, DOB, SSN).
- Date of Birth and Social Security Number appear only under Consumer Identification, never in the opening address block.
- Do NOT guarantee deletion or score improvement.
- Do NOT use em dashes (—), en dashes (–), or a spaced hyphen as punctuation. Use a comma or a period. Keep hyphens only inside words such as charge-off.
- Output ONLY the letter body (no code fences, no commentary).
"""


def _intelligence_notes_for_plan(plan: LetterPlan, report) -> list[str]:
    intel = getattr(report, "credit_intelligence", None)
    if not intel:
        return []
    insights = getattr(intel, "account_dispute_insights", None) or []
    if isinstance(intel, dict):
        insights = intel.get("account_dispute_insights") or []
    by_id = {
        (i.get("tradeline_id") if isinstance(i, dict) else getattr(i, "tradeline_id", "")): i
        for i in insights
    }
    notes: list[str] = []
    for item in plan.items:
        insight = by_id.get(item.tradeline_id)
        if not insight:
            continue
        if isinstance(insight, dict):
            rationale = insight.get("rationale") or ""
            cites = insight.get("legal_citations") or []
            facts = insight.get("supporting_facts") or {}
        else:
            rationale = getattr(insight, "rationale", "")
            cites = getattr(insight, "legal_citations", []) or []
            facts = getattr(insight, "supporting_facts", {}) or {}
        bits = [f"{item.creditor}: {rationale}"]
        if facts.get("date_of_first_delinquency"):
            bits.append(f"DOFD={facts['date_of_first_delinquency']}")
        if facts.get("last_reported"):
            bits.append(f"last_reported={facts['last_reported']}")
        if cites:
            bits.append("cites: " + "; ".join(cites[:3]))
        notes.append(" | ".join(bits))
    return notes


async def generate_letter_async(plan: LetterPlan, consumer: ConsumerInfo, report=None) -> str:
    return generate_letter(plan, consumer, report)


def generate_letter(plan: LetterPlan, consumer: ConsumerInfo, report=None) -> str:
    return normalize_letter_source(_template_fallback(fill_item_details(plan, report), consumer))


def _template_fallback(plan: LetterPlan, consumer: ConsumerInfo) -> str:
    today = __import__("datetime").date.today().strftime("%B %d, %Y")
    addr = "\n".join(plan.recipient_lines)
    current_addr, prior_addrs = _current_and_prior_addresses(consumer)
    name_caps = _consumer_name_display(consumer)
    name_sign = (consumer.name or "[Consumer Name]").strip()
    is_bureau = plan.letter_type.startswith("bureau_") or plan.letter_type in BUREAU_FOLLOW_UP_TYPES
    # "(letter 1 of 2)" / "(CREDITOR)" tags keep letters apart in the app; never print them.
    recipient_print = re.sub(r"\s*\(letter \d+ of \d+\)\s*$", "", plan.recipient_name or "").strip()
    if plan.letter_type == "cfpb_complaint":
        recipient_print = "Consumer Financial Protection Bureau"
    recipient = recipient_print or "the credit reporting agency"

    prior_block = ""
    if prior_addrs:
        bullets = "\n".join(f"● {a}" for a in prior_addrs)
        prior_block = f"\nAdditional Addresses on File:\n{bullets}"

    item_blocks: list[str] = []
    # Prefer deletion language for closed / obsolete negatives first in the letter body
    ordered_items = sorted(
        plan.items,
        key=lambda it: (
            0
            if re.search(
                r"closed|collection|charge.?off|paid\s*/?\s*closed|delet",
                f"{it.status} {it.dispute_reason}",
                re.I,
            )
            else 1,
            it.creditor.lower(),
        ),
    )
    for it in ordered_items:
        status = it.status or "Not Reported"
        balance = it.balance or "Not Reported"
        basis = compose_basis_of_dispute(
            recipient=recipient,
            statute=plan.statute,
            status=status,
            reason=(it.dispute_reason or "").strip(),
        )
        if it.inquiry_date:
            # A hard inquiry has a date, not a balance or status (and rarely an account number).
            fields = [f"Inquiry Date: {it.inquiry_date}"]
            if it.account_number:
                fields.append(f"Account Number: {it.account_number}")
        else:
            fields = [
                f"Account Number: {it.account_number or 'Not Reported'}",
                f"Reported Status: {status}",
                f"Reported Balance: {balance}",
            ]
        item_blocks.append(
            f"**{it.creditor}**\n" + "\n".join(fields) + "\n" + f"Basis of Dispute:\n{basis}"
        )
    items = "\n\n".join(item_blocks)

    if is_bureau:
        opening = (
            f"I am writing to formally dispute the accuracy and completeness of specific tradelines "
            f"appearing on my {recipient} consumer report. This letter constitutes my formal dispute "
            f"under {plan.statute}.\n\n"
            f"I respectfully request that {recipient} conduct a reasonable reinvestigation at no cost, "
            f"notify the applicable furnishers of each disputed item within five business days as "
            f"required by FCRA §611(a)(2), review all information submitted with this correspondence, "
            f"and delete or correct any information that is inaccurate, incomplete, or cannot be "
            f"verified. Upon completion of the reinvestigation, please provide me with written "
            f"results and an updated copy of my consumer report if any changes are made."
        )
        statutory = (
            f"Pursuant to {plan.statute}, {recipient} is required to:\n"
            f"● Conduct a reasonable reinvestigation, free of charge, and determine the current "
            f"status of each disputed item or delete any information that is inaccurate or cannot "
            f"be verified within the applicable 30-day statutory period.\n"
            f"● Notify each furnisher of the disputed information, including all relevant information "
            f"I have provided, within five business days after receiving this dispute.\n"
            f"● Consider and review all relevant information submitted in connection with this dispute.\n"
            f"● Promptly delete or modify any information determined to be inaccurate, incomplete, "
            f"or unverifiable.\n"
            f"● Provide written notice of the results of the reinvestigation and, if changes are made, "
            f"an updated copy of my consumer report within five business days after the "
            f"reinvestigation is completed.\n\n"
            f"When you notify each furnisher under FCRA §611(a)(2), please include all relevant "
            f"information I have provided, so the furnisher can complete its investigation under "
            f"FCRA §623(b) (15 U.S.C. §1681s-2(b))."
        )
        outcome = (
            f"For each disputed tradeline identified above, especially collections, charge-offs, "
            f"and closed or paid accounts that still show late history or other negative reporting, "
            f"I request that {recipient} delete the account in full if it cannot be verified as "
            f"accurate and complete under FCRA §611. Only if the account is verified should "
            f"inaccurate fields be corrected, including account status, balance, past-due amount, "
            f"payment history, and delinquency ratings.\n\n"
            f"Please mail your written reinvestigation results and an updated copy of my consumer "
            f"report to the address listed above."
        )
    else:
        opening = (
            f"I am writing to formally dispute the accuracy and completeness of information you are "
            f"furnishing to consumer reporting agencies. This letter constitutes my formal dispute "
            f"under {plan.statute}."
        )
        statutory = (
            f"Under FCRA §623(a)(8) (15 U.S.C. §1681s-2(a)(8)) and Regulation V (12 CFR §1022.43), "
            f"a furnisher that receives a direct dispute must:\n"
            f"● Conduct a reasonable investigation of the disputed information.\n"
            f"● Review all relevant information I have provided.\n"
            f"● Complete the investigation and report the results to me within the time the law "
            f"allows.\n"
            f"● If the information is inaccurate, promptly notify each consumer reporting agency to "
            f"which you furnished it and provide the correction."
        )
        outcome = (
            f"For each disputed account identified above, I request that you correct or delete any "
            f"information found to be inaccurate or incomplete and update each consumer reporting "
            f"agency accordingly. While this dispute is open, please report the account as disputed "
            f"by the consumer, as FCRA §623(a)(3) requires.\n\n"
            f"Please mail written confirmation of your investigation results to the address listed above."
        )

    subject = "Formal Dispute of Credit Report Information"
    follow_up = _follow_up_text(plan.letter_type, recipient, plan.statute)
    if follow_up:
        subject, opening, statutory, outcome = follow_up

    dob = _format_dob_for_letter(consumer)
    ssn = _format_ssn_for_letter(consumer)
    if plan.letter_type == "cfpb_complaint":
        # The CFPB does not need the full SSN to open a complaint.
        digits = re.sub(r"\D", "", consumer.ssn or "")
        ssn = f"XXX-XX-{digits[-4:]}" if len(digits) >= 4 else ssn

    return f"""{today}

{name_caps}
{current_addr}

{recipient_print}
{addr}

Re: {subject}, {plan.statute}

Dear Sir or Madam:

{opening}

Consumer Identification
Full Name: {consumer.name or "[Your Name]"}
Date of Birth: {dob}
Social Security Number: {ssn}
Current Address:
{current_addr}{prior_block}

Disputed Tradelines

{items}

Statutory Reinvestigation Requirements
{statutory}

Requested Outcome
{outcome}

Thank you for your prompt attention to this matter. I expect full compliance with the Fair Credit Reporting Act and all applicable statutory deadlines.

Respectfully,


{name_sign}

Enclosures
● Copy of government-issued photo identification
● Photo of mail showing my name and current address
"""


BUREAU_FOLLOW_UP_TYPES = frozenset({"method_of_verification", "warning_intent", "reinvestigation"})


def _follow_up_text(letter_type: str, recipient: str, statute: str) -> tuple[str, str, str, str] | None:
    """Subject, opening, statutory section and requested outcome for Round 2+ letters."""
    results = (
        f"Please mail your written results and an updated copy of my consumer report to the "
        f"address listed above."
    )
    if letter_type == "method_of_verification":
        return (
            "Request for Method of Verification",
            f"I previously disputed the items listed below with {recipient}, and you reported them "
            f"as verified. I am requesting a description of the procedure used to determine the "
            f"accuracy and completeness of each item, as provided by FCRA §611(a)(6)(B)(iii) and "
            f"§611(a)(7) (15 U.S.C. §1681i).",
            f"Under FCRA §611(a)(7), {recipient} must provide this description within 15 days of "
            f"this request, including the business name, address, and telephone number of each "
            f"furnisher contacted in connection with the reinvestigation.",
            f"Please send the method of verification for each item listed above. If {recipient} "
            f"cannot show how an item was verified as accurate and complete, I request that it be "
            f"deleted from my file.\n\n{results}",
        )
    if letter_type == "warning_intent":
        return (
            "Second Notice: No Response to My Dispute",
            f"I previously disputed the items listed below with {recipient}. I have not received the "
            f"results of a reinvestigation within the time required by FCRA §611(a)(1) "
            f"(15 U.S.C. §1681i). This is my second request.",
            f"Under FCRA §611(a)(5)(A), information that cannot be verified within the statutory "
            f"period must be promptly deleted or modified. FCRA §616 and §617 (15 U.S.C. §1681n and "
            f"§1681o) provide remedies when a consumer reporting agency does not comply.",
            f"Please complete the reinvestigation and delete each item listed above that has not "
            f"been verified. If this dispute is not resolved, I intend to file a complaint with the "
            f"Consumer Financial Protection Bureau and consider the other remedies available to me "
            f"under the FCRA.\n\n{results}",
        )
    if letter_type == "reinvestigation":
        return (
            "Request for Further Reinvestigation",
            f"After my previous dispute, {recipient} updated the items listed below, but the "
            f"information still reported is inaccurate or incomplete. I am requesting a new "
            f"reasonable reinvestigation under FCRA §611 (15 U.S.C. §1681i).",
            f"Under FCRA §611, {recipient} must reinvestigate the disputed information, forward it "
            f"to the furnisher, review all information I provide, and delete or correct anything "
            f"that is inaccurate, incomplete, or cannot be verified.",
            f"Please correct or delete the remaining inaccurate information for each item listed "
            f"above.\n\n{results}",
        )
    if letter_type == "debt_validation":
        return (
            "Request for Validation of Debt",
            "I am writing about the account listed below, which you are reporting or attempting to "
            "collect. I dispute this debt and request validation under the Fair Debt Collection "
            f"Practices Act, {statute}.",
            "Please provide: the amount of the debt and how it was calculated; the name and address "
            "of the original creditor; documents showing that you own or are authorized to collect "
            "this debt; and a copy of any signed agreement or other record that shows I owe it. "
            "Under FDCPA §809(b), collection should stop until validation is mailed to me.",
            "If you cannot validate this debt, I request that you stop collection and ask each "
            "consumer reporting agency to delete the account. If you report the account while it is "
            "disputed, it must be reported as disputed by the consumer (FCRA §623(a)(3)).\n\n"
            "Please mail your response to the address listed above.",
        )
    if letter_type == "cfpb_complaint":
        return (
            "Complaint About Credit Reporting Dispute",
            "I am submitting a complaint about the credit reporting item listed below. I disputed "
            "this item with the consumer reporting agency or furnisher and it has not been "
            "corrected or deleted.",
            "I believe the information is inaccurate or unverifiable and that the required "
            "reinvestigation under FCRA §611 (15 U.S.C. §1681i) and investigation under FCRA §623 "
            "(15 U.S.C. §1681s-2) were not done properly. Copies of my prior dispute letters are "
            "available on request.",
            "Please review this complaint and forward it to the companies involved so the item is "
            "corrected or deleted.\n\nPlease send any response to the address listed above.",
        )
    return None


def save_letter_file(session_id: str, plan: LetterPlan, markdown: str) -> Path:
    session_dir = LETTERS_DIR / session_id
    session_dir.mkdir(parents=True, exist_ok=True)
    safe = re.sub(r"[^\w\-]+", "_", plan.recipient_name)[:50]
    rich = normalize_letter_source(markdown)
    path = session_dir / f"{plan.id}_{safe}.letter"
    path.write_text(rich, encoding="utf-8")
    plain_path = path.with_suffix(".txt")
    plain_path.write_text(finalize_letter(rich), encoding="utf-8")
    return path
