import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  CheckCircle2,
  AlertTriangle,
  Flag,
  Archive,
  Save,
  Sparkles,
  BookOpen,
  Scale,
  Plus,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { DataProvenanceTag, IPORecord } from '../../types/ipo';
import {
  PROVENANCE_LABELS,
  checkCompanyNameSpelling,
  inferProvenanceTag,
  validateIssueSizeMath,
  validateSebiLotRule,
} from '../../types/admin';

interface AdminTab1IngestionProps {
  ipo: IPORecord;
  canEdit: boolean;
  onSaveIPO: (
    updated: IPORecord,
    diffs: Array<{ fieldChanged: string; oldValue: string; newValue: string; tabSource: string }>,
    toastTitle: string
  ) => Promise<boolean>;
  onOpenNewIngestModal: () => void;
}

const KNOWN_REGISTRARS = [
  'KFin Technologies Limited',
  'MUFG Intime India Private Limited (Link Intime)',
  'Bigshare Services Private Limited',
  'Maashitla Securities Private Limited',
  'Skyline Financial Services Private Limited',
  'Purva Sharegistry (India) Private Limited',
  'Cameo Corporate Services Limited',
];

function buildDefaultSnippets(ipo: IPORecord): Array<{ section: string; pageRef: string; text: string }> {
  if (ipo.sourceDocSnippets && ipo.sourceDocSnippets.length > 0) return ipo.sourceDocSnippets;
  const objectsText =
    ipo.issue.objectsOfIssue.length > 0
      ? ipo.issue.objectsOfIssue
          .map((o) => `• ${o.category}: ₹${o.amountCr} Cr (${o.percentage}%) — ${o.description}`)
          .join('\n')
      : 'Objects of the Issue pending final RHP pagination.';

  return [
    {
      section: 'Objects of the Issue',
      pageRef: 'SEBI RHP • Page 84',
      text: `Net Proceeds utilization extracted for ${ipo.company.legalName}:\n${objectsText}\n\nTotal Issue Size: ₹${ipo.issue.totalIssueSizeCr} Cr (Fresh Issue: ₹${ipo.issue.freshIssueAmountCr} Cr | Offer for Sale: ₹${ipo.issue.ofsAmountCr} Cr).`,
    },
    {
      section: 'Capital Structure & Promoters',
      pageRef: 'SEBI RHP • Page 62',
      text: `CIN: ${ipo.company.cin}\nFace Value: ₹${ipo.issue.faceValue} per Equity Share\nPre-Issue Equity Shares: ${ipo.issue.preIssueSharesCr} Cr | Post-Issue Diluted Shares: ${ipo.issue.postIssueSharesCr} Cr\nPromoter & Promoter Group Holding: ${ipo.issue.promoterHoldingPre}% (Pre-Issue) ➔ ${ipo.issue.promoterHoldingPost}% (Post-Issue)\nPromoters: ${ipo.company.promoters.join(', ') || 'Disclosed in RHP'}`,
    },
    {
      section: 'Basis for Issue Price & Lot Terms',
      pageRef: 'SEBI RHP • Page 112',
      text: `Exchange Platform: ${ipo.issue.exchange}\nPrice Band: ${
        ipo.issue.isPriceBandTba || ipo.issue.priceBandHigh <= 0
          ? 'Price Band TBA'
          : `₹${ipo.issue.priceBandLow} to ₹${ipo.issue.priceBandHigh}`
      }\nRetail Market Lot: ${ipo.issue.lotSize} Equity Shares\nBook Running Lead Managers (BRLMs): ${ipo.issue.brlms.join(', ')}\nRegistrar to the Offer: ${ipo.issue.registrarName}`,
    },
    {
      section: 'Business & Industry Overview',
      pageRef: 'SEBI RHP • Page 138',
      text: `Sector: ${ipo.company.industry} / ${ipo.company.subIndustry}\nRegistered Office: ${ipo.company.registeredOffice}\n\n${ipo.company.businessSummary}`,
    },
  ];
}

export const AdminTab1Ingestion: React.FC<AdminTab1IngestionProps> = ({
  ipo,
  canEdit,
  onSaveIPO,
  onOpenNewIngestModal,
}) => {
  const [activeSnippetIdx, setActiveSnippetIdx] = useState(0);
  const [rawPasteOpen, setRawPasteOpen] = useState(false);
  const [sourcePaneExpandedMobile, setSourcePaneExpandedMobile] = useState(true);
  const [rawSnippetText, setRawSnippetText] = useState('');
  const [rawSnippetPage, setRawSnippetPage] = useState('SEBI RHP • Page 96');

  // Form fields
  const [companyName, setCompanyName] = useState(ipo.company.name);
  const [legalName, setLegalName] = useState(ipo.company.legalName);
  const [ticker, setTicker] = useState(ipo.company.ticker || '');
  const [cin, setCin] = useState(ipo.company.cin);
  const [boardType, setBoardType] = useState<'MAINBOARD' | 'SME'>(
    ipo.issue.boardType || (ipo.issue.exchange.toUpperCase().includes('SME') ? 'SME' : 'MAINBOARD')
  );
  const [registrarName, setRegistrarName] = useState(ipo.issue.registrarName);
  const [brlmsInput, setBrlmsInput] = useState(ipo.issue.brlms.join(', '));
  const [priceBandLow, setPriceBandLow] = useState(String(ipo.issue.priceBandLow || 0));
  const [priceBandHigh, setPriceBandHigh] = useState(String(ipo.issue.priceBandHigh || 0));
  const [faceValue, setFaceValue] = useState(String(ipo.issue.faceValue || 10));
  const [lotSize, setLotSize] = useState(String(ipo.issue.lotSize || 0));
  const [totalIssueSizeCr, setTotalIssueSizeCr] = useState(String(ipo.issue.totalIssueSizeCr || 0));
  const [freshIssueAmountCr, setFreshIssueAmountCr] = useState(String(ipo.issue.freshIssueAmountCr || 0));
  const [ofsAmountCr, setOfsAmountCr] = useState(String(ipo.issue.ofsAmountCr || 0));
  const [preIssueSharesCr, setPreIssueSharesCr] = useState(String(ipo.issue.preIssueSharesCr || 0));
  const [postIssueSharesCr, setPostIssueSharesCr] = useState(String(ipo.issue.postIssueSharesCr || 0));
  const [promoterHoldingPre, setPromoterHoldingPre] = useState(String(ipo.issue.promoterHoldingPre || 0));
  const [promoterHoldingPost, setPromoterHoldingPost] = useState(String(ipo.issue.promoterHoldingPost || 0));
  const [provenanceTag, setProvenanceTag] = useState<DataProvenanceTag>(inferProvenanceTag(ipo));
  const [analystFlagNote, setAnalystFlagNote] = useState(ipo.analystFlagNote || '');
  const [snippets, setSnippets] = useState(() => buildDefaultSnippets(ipo));
  const [saving, setSaving] = useState(false);

  // Sync when selected IPO switches
  useEffect(() => {
    setCompanyName(ipo.company.name);
    setLegalName(ipo.company.legalName);
    setTicker(ipo.company.ticker || '');
    setCin(ipo.company.cin);
    setBoardType(ipo.issue.boardType || (ipo.issue.exchange.toUpperCase().includes('SME') ? 'SME' : 'MAINBOARD'));
    setRegistrarName(ipo.issue.registrarName);
    setBrlmsInput(ipo.issue.brlms.join(', '));
    setPriceBandLow(String(ipo.issue.priceBandLow || 0));
    setPriceBandHigh(String(ipo.issue.priceBandHigh || 0));
    setFaceValue(String(ipo.issue.faceValue || 10));
    setLotSize(String(ipo.issue.lotSize || 0));
    setTotalIssueSizeCr(String(ipo.issue.totalIssueSizeCr || 0));
    setFreshIssueAmountCr(String(ipo.issue.freshIssueAmountCr || 0));
    setOfsAmountCr(String(ipo.issue.ofsAmountCr || 0));
    setPreIssueSharesCr(String(ipo.issue.preIssueSharesCr || 0));
    setPostIssueSharesCr(String(ipo.issue.postIssueSharesCr || 0));
    setPromoterHoldingPre(String(ipo.issue.promoterHoldingPre || 0));
    setPromoterHoldingPost(String(ipo.issue.promoterHoldingPost || 0));
    setProvenanceTag(inferProvenanceTag(ipo));
    setAnalystFlagNote(ipo.analystFlagNote || '');
    setSnippets(buildDefaultSnippets(ipo));
    setActiveSnippetIdx(0);
  }, [ipo.company.cin, ipo]);

  const numLow = Number(priceBandLow) || 0;
  const numHigh = Number(priceBandHigh) || 0;
  const numFace = Number(faceValue) || 10;
  const numLot = Math.round(Number(lotSize) || 0);
  const numTotal = Number(totalIssueSizeCr) || 0;
  const numFresh = Number(freshIssueAmountCr) || 0;
  const numOfs = Number(ofsAmountCr) || 0;
  const numPreShares = Number(preIssueSharesCr) || 0;
  const numPostShares = Number(postIssueSharesCr) || 0;
  const numPromPre = Number(promoterHoldingPre) || 0;
  const numPromPost = Number(promoterHoldingPost) || 0;

  const spellingCheck = useMemo(() => checkCompanyNameSpelling(legalName), [legalName]);
  const displaySpellingCheck = useMemo(() => checkCompanyNameSpelling(companyName), [companyName]);
  const lotValidation = useMemo(() => validateSebiLotRule(boardType, numHigh, numLot), [boardType, numHigh, numLot]);
  const issueSizeValidation = useMemo(
    () => validateIssueSizeMath(numTotal, numFresh, numOfs),
    [numTotal, numFresh, numOfs]
  );

  const priceBandInvalid = numLow > 0 && numHigh > 0 && numLow > numHigh;
  const hasBlockingMathError = !issueSizeValidation.valid || priceBandInvalid || lotValidation.severity === 'ERROR';

  const commitWorkflowAction = async (
    targetProvenance: DataProvenanceTag,
    actionLabel: string,
    extraRedFlag?: boolean
  ) => {
    if (!canEdit || hasBlockingMathError) return;
    setSaving(true);
    try {
      const nextBrlms = brlmsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const nextExchange =
        boardType === 'SME'
          ? ipo.issue.exchange.toUpperCase().includes('BSE')
            ? 'BSE SME'
            : 'NSE Emerge (SME)'
          : 'NSE & BSE Mainboard';

      const nextRedFlags = extraRedFlag
        ? [
            {
              id: `ANALYST-FLAG-${Date.now()}`,
              category: 'OFFER_STRUCTURE' as const,
              severity: 'HIGH' as const,
              title: 'Analyst Verification Red-Flag Raised',
              description:
                analystFlagNote.trim() ||
                'Flagged during RHP side-by-side verification for senior research analyst review before publishing.',
              evidence: `Flagged in Admin Ingestion Queue (${snippets[activeSnippetIdx]?.pageRef || 'SEBI RHP'}).`,
              rhpCitation: snippets[activeSnippetIdx]?.pageRef || 'Admin Queue Review',
            },
            ...ipo.redFlags,
          ]
        : ipo.redFlags;

      const updated: IPORecord = {
        ...ipo,
        provenanceTag: targetProvenance,
        analystFlagNote: analystFlagNote.trim() || undefined,
        sourceDocSnippets: snippets,
        company: {
          ...ipo.company,
          name: companyName.trim() || ipo.company.name,
          legalName: legalName.trim() || ipo.company.legalName,
          ticker: ticker.trim().toUpperCase() || undefined,
          cin: cin.trim().toUpperCase() || ipo.company.cin,
        },
        issue: {
          ...ipo.issue,
          boardType,
          exchange: nextExchange,
          registrarName: registrarName.trim() || ipo.issue.registrarName,
          brlms: nextBrlms.length > 0 ? nextBrlms : ipo.issue.brlms,
          priceBandLow: numLow,
          priceBandHigh: numHigh,
          isPriceBandTba: numHigh <= 0,
          faceValue: numFace,
          lotSize: numLot,
          totalIssueSizeCr: numTotal,
          freshIssueAmountCr: numFresh,
          ofsAmountCr: numOfs,
          preIssueSharesCr: numPreShares,
          postIssueSharesCr: numPostShares,
          promoterHoldingPre: numPromPre,
          promoterHoldingPost: numPromPost,
        },
        redFlags: nextRedFlags,
      };

      const diffs: Array<{ fieldChanged: string; oldValue: string; newValue: string; tabSource: string }> = [];
      const checkDiff = (field: string, oldV: unknown, newV: unknown) => {
        if (String(oldV ?? '') !== String(newV ?? '')) {
          diffs.push({
            fieldChanged: field,
            oldValue: String(oldV ?? '—'),
            newValue: String(newV ?? '—'),
            tabSource: 'Tab 1: RHP Ingestion',
          });
        }
      };

      checkDiff('company.name', ipo.company.name, updated.company.name);
      checkDiff('company.legalName', ipo.company.legalName, updated.company.legalName);
      checkDiff('company.ticker', ipo.company.ticker || '—', updated.company.ticker || '—');
      checkDiff('issue.boardType', ipo.issue.boardType || 'MAINBOARD', boardType);
      checkDiff('issue.registrarName', ipo.issue.registrarName, updated.issue.registrarName);
      checkDiff('issue.priceBand', `₹${ipo.issue.priceBandLow}-₹${ipo.issue.priceBandHigh}`, `₹${numLow}-₹${numHigh}`);
      checkDiff('issue.lotSize', ipo.issue.lotSize, numLot);
      checkDiff('issue.totalIssueSizeCr', ipo.issue.totalIssueSizeCr, numTotal);
      checkDiff('issue.freshIssueAmountCr', ipo.issue.freshIssueAmountCr, numFresh);
      checkDiff('issue.ofsAmountCr', ipo.issue.ofsAmountCr, numOfs);
      checkDiff('issue.promoterHolding', `${ipo.issue.promoterHoldingPre}%->${ipo.issue.promoterHoldingPost}%`, `${numPromPre}%->${numPromPost}%`);
      checkDiff('provenanceTag', inferProvenanceTag(ipo), targetProvenance);
      if (extraRedFlag) {
        diffs.push({
          fieldChanged: 'analystRedFlag',
          oldValue: 'NONE',
          newValue: analystFlagNote.trim() || 'Flagged for Analyst Review',
          tabSource: 'Tab 1: RHP Ingestion',
        });
      }
      if (diffs.length === 0) {
        diffs.push({
          fieldChanged: 'workflow_checkpoint',
          oldValue: inferProvenanceTag(ipo),
          newValue: `${actionLabel} (${targetProvenance})`,
          tabSource: 'Tab 1: RHP Ingestion',
        });
      }

      const ok = await onSaveIPO(updated, diffs, `${actionLabel}: ${updated.company.name}`);
      if (ok) {
        setProvenanceTag(targetProvenance);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddSnippet = () => {
    if (!rawSnippetText.trim()) return;
    const next = [
      ...snippets,
      {
        section: `Extracted Excerpt ${snippets.length + 1}`,
        pageRef: rawSnippetPage.trim() || 'SEBI RHP Extract',
        text: rawSnippetText.trim(),
      },
    ];
    setSnippets(next);
    setActiveSnippetIdx(next.length - 1);
    setRawSnippetText('');
    setRawPasteOpen(false);
  };

  return (
    <div className="space-y-4">
      {!canEdit && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          Read-only mode: Your active RBAC role does not permit edits in Tab 1 (AI RHP / DRHP Ingestion & Approval Queue).
        </div>
      )}

      {/* Side-by-Side Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* LEFT PANE: Source Document Viewer / Raw Extracted Text Snippets */}
        <section className="xl:col-span-5 rounded-xl border border-slate-800 bg-[#111827] overflow-hidden min-w-0">
          <div className="px-4 py-3 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-4 w-4 text-emerald-400 shrink-0" />
                <h3 className="text-sm font-semibold text-white truncate">Source Document Viewer (RHP / DRHP)</h3>
              </div>
              <button
                type="button"
                onClick={() => setSourcePaneExpandedMobile((v) => !v)}
                className="xl:hidden p-1.5 rounded-md bg-slate-800/80 text-slate-300 hover:text-white cursor-pointer shrink-0"
                aria-label={sourcePaneExpandedMobile ? 'Collapse source document viewer' : 'Expand source document viewer'}
              >
                {sourcePaneExpandedMobile ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {canEdit && (
                <button
                  type="button"
                  onClick={onOpenNewIngestModal}
                  className="flex-1 sm:flex-none px-2.5 py-1.5 sm:py-1 rounded-md text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/25 transition inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  New AI Ingest
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSourcePaneExpandedMobile(true);
                  setRawPasteOpen((v) => !v);
                }}
                className="flex-1 sm:flex-none px-2.5 py-1.5 sm:py-1 rounded-md text-xs font-medium bg-slate-800 text-slate-300 hover:text-white border border-slate-700 transition inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                Add Excerpt
              </button>
            </div>
          </div>

          <div className={`${sourcePaneExpandedMobile ? 'block' : 'hidden xl:block'}`}>
          {/* Clickable Page Reference Tabs — horizontal scroll on mobile */}
          <div className="px-4 py-2.5 bg-[#0B0F19] border-b border-slate-800 flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap">
            {snippets.map((snip, idx) => (
              <button
                key={`${snip.section}-${idx}`}
                type="button"
                onClick={() => setActiveSnippetIdx(idx)}
                className={`px-2.5 py-1.5 sm:py-1 rounded text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                  activeSnippetIdx === idx
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-[#111827] text-slate-400 border border-slate-800 hover:text-slate-200'
                }`}
              >
                {snip.section}
              </button>
            ))}
          </div>

          {/* Active Excerpt Body */}
          <div className="p-3.5 sm:p-4 space-y-3">
            {snippets[activeSnippetIdx] && (
              <>
                <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <BookOpen className="h-3.5 w-3.5" />
                    {snippets[activeSnippetIdx].pageRef}
                  </span>
                  <span>Filing Date: {ipo.issue.rhpFilingDate || 'TBA'}</span>
                </div>
                <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-200 bg-[#0B0F19] border border-slate-800 rounded-lg p-4 max-h-[340px] overflow-y-auto">
                  {snippets[activeSnippetIdx].text}
                </pre>
              </>
            )}

            {rawPasteOpen && (
              <div className="rounded-lg border border-slate-700 bg-[#0B0F19] p-3 space-y-2">
                <input
                  type="text"
                  value={rawSnippetPage}
                  onChange={(e) => setRawSnippetPage(e.target.value)}
                  placeholder="SEBI RHP Page Reference (e.g. Page 84)"
                  className="w-full px-2.5 py-1.5 rounded bg-[#111827] border border-slate-700 text-xs font-mono text-white"
                />
                <textarea
                  value={rawSnippetText}
                  onChange={(e) => setRawSnippetText(e.target.value)}
                  rows={4}
                  placeholder="Paste extracted RHP/DRHP table or clause text for side-by-side audit..."
                  className="w-full px-2.5 py-1.5 rounded bg-[#111827] border border-slate-700 text-xs font-mono text-slate-200"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRawPasteOpen(false)}
                    className="px-3 py-1 rounded text-xs text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleAddSnippet}
                    className="px-3 py-1 rounded text-xs font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    Attach Excerpt
                  </button>
                </div>
              </div>
            )}

            {/* Live Math & SEBI Rule Verification Summary */}
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Scale className="h-3.5 w-3.5 text-emerald-400" />
                Automated Pre-Publish Verification Checks
              </p>

              {/* Issue Size Math Check */}
              <div
                className={`rounded-lg border px-3 py-2 text-xs font-mono ${
                  issueSizeValidation.valid
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span>{issueSizeValidation.message}</span>
                  {!issueSizeValidation.valid && canEdit && (
                    <button
                      type="button"
                      onClick={() => setTotalIssueSizeCr(String(Number((numFresh + numOfs).toFixed(2))))}
                      className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30 whitespace-nowrap cursor-pointer"
                    >
                      Auto-Fix Total
                    </button>
                  )}
                </div>
              </div>

              {/* SEBI Retail Lot Check */}
              <div
                className={`rounded-lg border px-3 py-2 text-xs font-mono ${
                  lotValidation.severity === 'OK'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : lotValidation.severity === 'WARN'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                    : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
                }`}
              >
                {lotValidation.message}
              </div>

              {/* Spelling Check */}
              {(spellingCheck.hasIssue || displaySpellingCheck.hasIssue) && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span>{spellingCheck.detail || displaySpellingCheck.detail}</span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        if (spellingCheck.suggestion) setLegalName(spellingCheck.suggestion);
                        if (displaySpellingCheck.suggestion) setCompanyName(displaySpellingCheck.suggestion);
                      }}
                      className="px-2.5 py-1 rounded bg-amber-500 text-slate-950 font-semibold text-[11px] whitespace-nowrap cursor-pointer self-start sm:self-auto"
                    >
                      Apply Fix
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
          </div>
        </section>

        {/* RIGHT PANE: Structured AI-Extracted Verification Form */}
        <section className="xl:col-span-7 rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5 space-y-5 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white">Structured Issue Verification Form</h3>
              <p className="text-xs text-slate-400">
                All saves log field-level IST audit trails and sync instantly to the public watchboard
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto shrink-0">
              <label htmlFor="t1-provenance" className="text-xs text-slate-400 whitespace-nowrap">
                Provenance:
              </label>
              <select
                id="t1-provenance"
                value={provenanceTag}
                disabled={!canEdit}
                onChange={(e) => setProvenanceTag(e.target.value as DataProvenanceTag)}
                className="w-full sm:w-auto max-w-full px-2.5 py-2 sm:py-1.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs font-mono text-emerald-300 focus:outline-none focus:border-emerald-500"
              >
                {(Object.keys(PROVENANCE_LABELS) as DataProvenanceTag[]).map((tag) => (
                  <option key={tag} value={tag}>
                    {tag} — {PROVENANCE_LABELS[tag]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Identity Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs text-slate-400">Display Name (Public Watchboard)</label>
              <input
                type="text"
                value={companyName}
                disabled={!canEdit}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-400">Company Legal Name (RHP Spellcheck Active)</label>
              <input
                type="text"
                value={legalName}
                disabled={!canEdit}
                onChange={(e) => setLegalName(e.target.value)}
                className={`w-full px-3 py-2 rounded-lg bg-[#0B0F19] border text-sm text-white focus:outline-none ${
                  spellingCheck.hasIssue ? 'border-amber-500' : 'border-slate-700 focus:border-emerald-500'
                }`}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-400">Ticker Symbol (NSE / BSE)</label>
              <input
                type="text"
                value={ticker}
                disabled={!canEdit}
                onChange={(e) => setTicker(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-400">Corporate Identification Number (CIN / ISIN)</label>
              <input
                type="text"
                value={cin}
                disabled={!canEdit}
                onChange={(e) => setCin(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-400">Exchange Board</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(['MAINBOARD', 'SME'] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setBoardType(b)}
                    className={`py-2.5 sm:py-2 px-2 rounded-lg text-xs font-mono font-semibold border transition cursor-pointer whitespace-nowrap ${
                      boardType === b
                        ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                        : 'bg-[#0B0F19] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {b === 'MAINBOARD' ? 'NSE/BSE Mainboard' : 'NSE Emerge / SME'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-400">Registrar to the Offer</label>
              <input
                type="text"
                list="sebi-registrars-list"
                value={registrarName}
                disabled={!canEdit}
                onChange={(e) => setRegistrarName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
              <datalist id="sebi-registrars-list">
                {KNOWN_REGISTRARS.map((reg) => (
                  <option key={reg} value={reg} />
                ))}
              </datalist>
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="text-xs text-slate-400">Book Running Lead Managers (BRLMs — comma separated)</label>
              <input
                type="text"
                value={brlmsInput}
                disabled={!canEdit}
                onChange={(e) => setBrlmsInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Pricing & Lot Structure */}
          <div className="pt-4 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
            <div className="space-y-1">
              <label className="text-xs font-sans text-slate-400">Lower Band (₹)</label>
              <input
                type="number"
                step="0.05"
                value={priceBandLow}
                disabled={!canEdit}
                onChange={(e) => setPriceBandLow(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-sans text-slate-400">Upper Band (₹)</label>
              <input
                type="number"
                step="0.05"
                value={priceBandHigh}
                disabled={!canEdit}
                onChange={(e) => setPriceBandHigh(e.target.value)}
                className={`w-full px-3 py-2 rounded-lg bg-[#0B0F19] border text-sm text-white focus:outline-none ${
                  priceBandInvalid ? 'border-rose-500' : 'border-slate-700 focus:border-emerald-500'
                }`}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-sans text-slate-400">Face Value (₹)</label>
              <input
                type="number"
                step="1"
                value={faceValue}
                disabled={!canEdit}
                onChange={(e) => setFaceValue(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-sans text-slate-400">Lot Size (Shares)</label>
              <input
                type="number"
                step="1"
                value={lotSize}
                disabled={!canEdit}
                onChange={(e) => setLotSize(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
              <span className="text-[11px] text-emerald-400 block">
                Min: ₹{lotValidation.minInvestment.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Issue Size Math (Fresh + OFS == Total) */}
          <div className="pt-4 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono tabular-nums">
            <div className="space-y-1">
              <label className="text-xs font-sans text-slate-400">Total Issue Size (₹ Cr)</label>
              <input
                type="number"
                step="0.01"
                value={totalIssueSizeCr}
                disabled={!canEdit}
                onChange={(e) => setTotalIssueSizeCr(e.target.value)}
                className={`w-full px-3 py-2 rounded-lg bg-[#0B0F19] border text-sm text-white focus:outline-none ${
                  !issueSizeValidation.valid ? 'border-rose-500' : 'border-slate-700 focus:border-emerald-500'
                }`}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-sans text-slate-400">Fresh Issue (₹ Cr)</label>
              <input
                type="number"
                step="0.01"
                value={freshIssueAmountCr}
                disabled={!canEdit}
                onChange={(e) => setFreshIssueAmountCr(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-sans text-slate-400">Offer for Sale / OFS (₹ Cr)</label>
              <input
                type="number"
                step="0.01"
                value={ofsAmountCr}
                disabled={!canEdit}
                onChange={(e) => setOfsAmountCr(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Share Count & Promoter Holding */}
          <div className="pt-4 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
            <div className="space-y-1">
              <label className="text-xs font-sans text-slate-400">Pre-Issue Shares (Cr)</label>
              <input
                type="number"
                step="0.001"
                value={preIssueSharesCr}
                disabled={!canEdit}
                onChange={(e) => setPreIssueSharesCr(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-sans text-slate-400">Post-Issue Shares (Cr)</label>
              <input
                type="number"
                step="0.001"
                value={postIssueSharesCr}
                disabled={!canEdit}
                onChange={(e) => setPostIssueSharesCr(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-sans text-slate-400">Promoter Pre (%)</label>
              <input
                type="number"
                step="0.01"
                value={promoterHoldingPre}
                disabled={!canEdit}
                onChange={(e) => setPromoterHoldingPre(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-sans text-slate-400">Promoter Post (%)</label>
              <input
                type="number"
                step="0.01"
                value={promoterHoldingPost}
                disabled={!canEdit}
                onChange={(e) => setPromoterHoldingPost(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white"
              />
            </div>
          </div>

          {/* Analyst Red-Flag Note */}
          <div className="space-y-1">
            <label className="text-xs text-slate-400">Analyst Review / Red-Flag Note (Optional)</label>
            <input
              type="text"
              value={analystFlagNote}
              disabled={!canEdit}
              onChange={(e) => setAnalystFlagNote(e.target.value)}
              placeholder="e.g. Verify contingent liability on Page 192 & related-party lease terms before publishing"
              className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-slate-200 placeholder:text-slate-500"
            />
          </div>

          {/* Math Error Blocker */}
          {hasBlockingMathError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Saving is blocked until validation passes:{' '}
                {priceBandInvalid
                  ? 'Lower Price Band cannot exceed Upper Price Band.'
                  : !issueSizeValidation.valid
                  ? issueSizeValidation.message
                  : lotValidation.message}
              </span>
            </div>
          )}

          {/* Workflow Action Buttons — stacked full-width on mobile, horizontal bar on sm+ */}
          <div className="pt-4 border-t border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!canEdit || saving || hasBlockingMathError}
                onClick={() => void commitWorkflowAction('DRAFT_AI_PARSED', 'Saved Draft')}
                className="w-full sm:w-auto px-3.5 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5 shrink-0" />
                Save Draft
              </button>
              <button
                type="button"
                disabled={!canEdit || saving || hasBlockingMathError}
                onClick={() => void commitWorkflowAction('DRHP_FILED', 'Flagged for Analyst', true)}
                className="w-full sm:w-auto px-3.5 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 transition inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Flag className="h-3.5 w-3.5 shrink-0" />
                Flag Red-Flag
              </button>
              <button
                type="button"
                disabled={!canEdit || saving || hasBlockingMathError}
                onClick={() => void commitWorkflowAction('ARCHIVED', 'Rejected & Archived')}
                className="w-full sm:w-auto px-3.5 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40 transition inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Archive className="h-3.5 w-3.5 shrink-0" />
                Reject / Archive
              </button>
            </div>

            <button
              type="button"
              disabled={!canEdit || saving || hasBlockingMathError}
              onClick={() => void commitWorkflowAction('RHP_VERIFIED', 'Approved & Published')}
              className="w-full lg:w-auto px-4 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Approve & Publish to Live Watchboard
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
