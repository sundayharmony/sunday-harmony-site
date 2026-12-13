from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


BureauCode = Literal["TUC", "EXP", "EQF"]
ExtractionQuality = Literal["high", "medium", "low"]
LetterType = Literal[
    "bureau_equifax",
    "bureau_experian",
    "bureau_transunion",
    "furnisher",
    "method_of_verification",
    "warning_intent",
    "reinvestigation",
    "debt_validation",
    "cfpb_complaint",
]
RepairPriority = Literal["high", "medium", "low", "none"]


class BureauScores(BaseModel):
    tuc: int | None = None
    exp: int | None = None
    eqf: int | None = None


class PerBureauHealth(BaseModel):
    total_accounts: int = 0
    negative_count: int = 0
    collection_count: int = 0


class BureauCoverage(BaseModel):
    bureaus: list[BureauCode] = Field(default_factory=list)
    coverage: Literal["single", "dual", "tri_merge"] = "single"
    confidence: Literal["high", "medium", "low"] = "low"


class CreditHealthSummary(BaseModel):
    scores: BureauScores = Field(default_factory=BureauScores)
    total_accounts: int = 0
    negative_count: int = 0
    collection_count: int = 0
    high_priority_count: int = 0
    repair_summary: str = ""
    recommended_actions: list[str] = Field(default_factory=list)
    per_bureau: dict[str, PerBureauHealth] = Field(default_factory=dict)
    # Bumped when the account classification rules change, so saved sessions are re-scored.
    rules_version: int = 0


class FactorAnalysis(BaseModel):
    factor: str
    weight_hint: float = 0.0
    summary: str = ""
    score_band: str = "unknown"
    findings: list[dict] = Field(default_factory=list)
    metrics: dict = Field(default_factory=dict)
    strengths: list[str] = Field(default_factory=list)
    weaknesses: list[str] = Field(default_factory=list)
    recommendations: list[str] = Field(default_factory=list)


class OverallCreditHealth(BaseModel):
    band: str = "unscored"
    narrative: str = ""
    strengths: list[str] = Field(default_factory=list)
    weaknesses: list[str] = Field(default_factory=list)
    risk_factors: list[str] = Field(default_factory=list)
    improvement_priorities: list[str] = Field(default_factory=list)
    average_score: int | None = None


class FundingContext(BaseModel):
    """Intake / application context merged into funding readiness analysis."""

    credit_goals: list[str] = Field(default_factory=list)
    funding_goals: str = ""
    funding_amount: str = ""
    funding_timeframe: str = ""
    monthly_income: str = ""
    annual_income: str = ""
    annual_revenue: str = ""
    business_year_established: str = ""
    self_reported_score: str = ""
    self_reported_collections: bool = False
    self_reported_charge_offs: bool = False
    self_reported_bankruptcy: bool = False
    self_reported_late_payments: bool = False
    self_reported_inquiries: str = ""
    document_types: list[str] = Field(default_factory=list)


class FundingReadinessAssessment(BaseModel):
    level: str = "moderate"
    score_0_to_100: int = 50
    summary: str = ""
    blockers: list[str] = Field(default_factory=list)
    supportive_signals: list[str] = Field(default_factory=list)
    practical_steps: list[str] = Field(default_factory=list)


class Recommendation(BaseModel):
    id: str
    title: str
    category: str = ""
    rationale: str = ""
    estimated_impact: float = 0.5
    confidence: float = 0.5
    priority_score: float = 0.25
    suggested_actions: list[str] = Field(default_factory=list)
    related_tradeline_ids: list[str] = Field(default_factory=list)
    legal_basis: str = ""


class CreditIntelligenceReport(BaseModel):
    version: str = "1.0"
    analyzed_at: str = ""
    report_date: str = ""
    consumer_name: str = ""
    factors: list[FactorAnalysis] = Field(default_factory=list)
    overall: OverallCreditHealth = Field(default_factory=OverallCreditHealth)
    funding_readiness: FundingReadinessAssessment = Field(
        default_factory=FundingReadinessAssessment
    )
    recommendations: list[Recommendation] = Field(default_factory=list)
    account_dispute_insights: list[dict] = Field(default_factory=list)
    recommended_next_steps: list[str] = Field(default_factory=list)
    disclaimer: str = ""


class ConsumerInfo(BaseModel):
    name: str = ""
    dob: str = ""
    ssn: str = ""
    ssn_last4: str = ""
    addresses: list[str] = Field(default_factory=list)


class Subscriber(BaseModel):
    name: str
    address_lines: list[str] = Field(default_factory=list)
    phone: str = ""


class Tradeline(BaseModel):
    id: str
    creditor: str
    account_tu: str = ""
    account_exp: str = ""
    account_eqf: str = ""
    account_type: str = ""
    status: str = ""
    balance: str = ""
    past_due: str = ""
    remarks: str = ""
    credit_limit: str = ""
    high_credit: str = ""
    date_opened: str = ""
    date_of_first_delinquency: str = ""
    last_reported: str = ""
    payment_history: str = ""
    monthly_payment: str = ""
    bureaus: list[BureauCode] = Field(default_factory=list)
    is_collection: bool = False
    selected: bool = False
    dispute_reason: str = ""
    analysis_notes: str = ""
    suggested_dispute_reason: str = ""
    dispute_bureaus: list[BureauCode] = Field(default_factory=list)
    # Furnisher letters are opt-in; staff tick them per account.
    dispute_furnisher: bool = False
    legal_flags: list[str] = Field(default_factory=list)
    repair_priority: RepairPriority = "none"
    item_category: str = ""
    # Evidence-grounded cross-bureau note (staff may edit/override).
    mismatch_summary: str = ""


class ParsedReport(BaseModel):
    source: str = "fallback_parser"
    reference: str = ""
    report_date: str = ""
    analysis_summary: str = ""
    credit_health: CreditHealthSummary = Field(default_factory=CreditHealthSummary)
    credit_intelligence: CreditIntelligenceReport | None = None
    bureau_coverage: BureauCoverage | None = None
    consumer: ConsumerInfo = Field(default_factory=ConsumerInfo)
    tradelines: list[Tradeline] = Field(default_factory=list)
    subscribers: list[Subscriber] = Field(default_factory=list)
    file_type: str = ""
    ocr_used: bool = False
    extraction_quality: ExtractionQuality = "medium"
    # Where the read disagrees with totals the report prints about itself.
    read_warnings: list[str] = Field(default_factory=list)


class ExtractedDocument(BaseModel):
    file_type: str
    raw_path: str
    text: str
    html: str | None = None
    page_count: int | None = None
    ocr_used: bool = False
    extraction_quality: ExtractionQuality = "medium"


class TradelineSelection(BaseModel):
    id: str
    selected: bool = True
    dispute_reason: str = ""
    # Optional Round 2+ routing hints from the dispute lifecycle
    item_status: str | None = None
    preferred_letter_type: LetterType | None = None


class DisputePlanRequest(BaseModel):
    session_id: str
    selections: list[TradelineSelection] = Field(default_factory=list)
    furnisher_address_overrides: dict[str, list[str]] = Field(default_factory=dict)
    round_number: int = 1
    force_one_item_per_bureau: bool | None = None
    # Admin override: most items per bureau this round (None = use the round rule).
    max_items_per_bureau: int | None = None


class DisputePlanFromReportRequest(BaseModel):
    """Stateless plan for live/isolated verification without a persisted session row."""

    session_id: str = "inline-live"
    report: ParsedReport
    selections: list[TradelineSelection] = Field(default_factory=list)
    furnisher_address_overrides: dict[str, list[str]] = Field(default_factory=dict)
    round_number: int = 1
    force_one_item_per_bureau: bool | None = None
    # Admin override: most items per bureau this round (None = use the round rule).
    max_items_per_bureau: int | None = None


class LetterItem(BaseModel):
    tradeline_id: str
    creditor: str
    account_number: str
    bureau: str = ""
    status: str = ""
    balance: str = ""
    dispute_reason: str = ""
    # Hard inquiries: the date the company pulled the report (they have no account number).
    inquiry_date: str = ""


class LetterPlan(BaseModel):
    id: str
    letter_type: LetterType
    recipient_name: str
    recipient_lines: list[str]
    statute: str
    items: list[LetterItem] = Field(default_factory=list)
    missing_address: bool = False


class LetterPlanResponse(BaseModel):
    session_id: str
    plans: list[LetterPlan]


class GenerateLettersRequest(BaseModel):
    session_id: str
    plan_ids: list[str] | None = None
    consumer_name: str | None = None
    consumer_addresses: list[str] | None = None
    consumer_ssn: str | None = None
    consumer_dob: str | None = None
    # Dispute round for this report's bureaus (from the website); titles say "RD {n}".
    round_number: int | None = None


class GeneratedLetter(BaseModel):
    id: str
    plan_id: str
    title: str
    markdown: str
    file_path: str
    sent_at: str | None = None


class ReportSessionResponse(BaseModel):
    session_id: str
    report: ParsedReport


class TradelineUpdateRequest(BaseModel):
    tradelines: list[Tradeline]


class ConsumerUpdateRequest(BaseModel):
    name: str | None = None
    addresses: list[str] | None = None


class ReportHealthResponse(BaseModel):
    session_id: str
    credit_health: CreditHealthSummary
    credit_intelligence: CreditIntelligenceReport | None = None
    tradelines_by_priority: list[Tradeline]
    consumer_name: str = ""
    report_date: str = ""
    source: str = ""


class IntelligenceRequest(BaseModel):
    session_id: str
    funding_context: FundingContext | None = None
