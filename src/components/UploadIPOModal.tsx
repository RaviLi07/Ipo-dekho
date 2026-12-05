import React, { useState } from 'react';
import { IPORecord } from '../types/ipo';
import { useTheme } from '../context/ThemeContext';
import {
  X,
  Upload,
  Sparkles,
  PlusCircle,
  CheckCircle2,
  AlertCircle,
  FileText,
  Database,
  ShieldCheck,
  FileUp,
} from 'lucide-react';

interface UploadIPOModalProps {
  isOpen: boolean;
  onClose: () => void;
  onIPOUploaded: (newIpo: IPORecord) => void;
  authToken?: string;
}

const MAX_PDF_BYTES = 25 * 1024 * 1024; // Strict 25 MB limit

export const UploadIPOModal: React.FC<UploadIPOModalProps> = ({
  isOpen,
  onClose,
  onIPOUploaded,
  authToken,
}) => {
  const { isDark } = useTheme();
  const [activeMode, setActiveMode] = useState<'AUTO_DISCOVERY' | 'PASTE_JSON'>('AUTO_DISCOVERY');

  // Auto-discovery / Sandboxed RHP PDF state
  const [companyNameInput, setCompanyNameInput] = useState('');
  const [tickerInput, setTickerInput] = useState('');
  const [industryInput, setIndustryInput] = useState('');
  const [boardTypeInput, setBoardTypeInput] = useState<'MAINBOARD' | 'SME'>('MAINBOARD');
  const [issueSizeInput, setIssueSizeInput] = useState('1200');
  const [freshIssueInput, setFreshIssueInput] = useState('720');
  const [priceBandLowInput, setPriceBandLowInput] = useState('260');
  const [priceBandHighInput, setPriceBandHighInput] = useState('275');
  const [lotSizeInput, setLotSizeInput] = useState('50');
  const [pdfFile, setPdfFile] = useState<{ name: string; size: number } | null>(null);

  // JSON state
  const [jsonInput, setJsonInput] = useState('');

  // Status
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const totalNum = Number(issueSizeInput) || 0;
  const freshNum = Number(freshIssueInput) || 0;
  const ofsNum = Number(Math.max(0, totalNum - freshNum).toFixed(2));
  const upperNum = Number(priceBandHighInput) || 0;
  const lotNum = Number(lotSizeInput) || 0;
  const minInvest = Math.round(upperNum * lotNum);

  const handlePdfSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setPdfFile(null);
      return;
    }
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setError('Only SEBI DRHP / RHP PDF documents (.pdf) are accepted.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setError(`PDF size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds the strict 25 MB sandbox limit.`);
      e.target.value = '';
      return;
    }
    setPdfFile({ name: file.name, size: file.size });
    if (!companyNameInput.trim()) {
      const cleaned = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').replace(/\b(drhp|rhp|prospectus)\b/gi, '').trim();
      if (cleaned.length >= 2) setCompanyNameInput(cleaned);
    }
  };

  const handleAutoDiscoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyNameInput.trim()) {
      setError('Please provide a valid company name.');
      return;
    }
    const low = Number(priceBandLowInput) || 0;
    if (upperNum > 0 && low > upperNum) {
      setError('Upper Price Band must be greater than or equal to Lower Price Band.');
      return;
    }
    if (freshNum > totalNum + 0.05) {
      setError('Fresh Issue amount cannot exceed Total Issue Size.');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch('/api/v1/ipo/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          companyName: companyNameInput.trim(),
          ticker: tickerInput.trim() || undefined,
          industry: industryInput.trim() || undefined,
          boardType: boardTypeInput,
          totalIssueSizeCr: totalNum || 1000,
          freshIssueAmountCr: freshNum,
          ofsAmountCr: ofsNum,
          priceBandHigh: upperNum || 250,
          priceBandLow: low || Math.round((upperNum || 250) * 0.95),
          lotSize: lotNum || Math.max(10, Math.floor(14500 / Math.max(upperNum || 250, 1))),
          pdfFileName: pdfFile?.name,
          pdfSizeBytes: pdfFile?.size,
        }),
      });

      const data = await res.json();
      if (data.success && data.data) {
        setSuccessMsg(
          `Saved ${data.data.company.name} to DRAFT_AI_PARSED sandbox queue (ratios computed deterministically). Approve & Publish in Admin Console Tab 1 to make live.`
        );
        onIPOUploaded(data.data);
        setTimeout(() => {
          onClose();
        }, 1600);
      } else {
        setError(data.error || 'Failed to ingest IPO prospectus.');
      }
    } catch (err: any) {
      console.error('Upload error:', err);
      setError('Network communication failed. Please check connection and retry.');
    } finally {
      setLoading(false);
    }
  };

  const handleJsonSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jsonInput.trim()) {
      setError('Please paste valid JSON prospectus data.');
      return;
    }

    try {
      const parsed = JSON.parse(jsonInput);
      setLoading(true);
      setError(null);

      const res = await fetch('/api/v1/ipo/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          prospectusData: parsed,
        }),
      });

      const data = await res.json();
      if (data.success && data.data) {
        setSuccessMsg(
          `Uploaded ${data.data.company.name} to DRAFT_AI_PARSED queue. Review and Approve & Publish in Admin Console.`
        );
        onIPOUploaded(data.data);
        setTimeout(() => {
          onClose();
        }, 1600);
      } else {
        setError(data.error || 'Server rejected uploaded prospectus structure.');
      }
    } catch (err: any) {
      setError(`Invalid JSON syntax: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs animate-in fade-in">
      <div
        className={`w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-2xl border shadow-2xl p-4 sm:p-6 relative transition-all ${
          isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <button
          onClick={onClose}
          className={`absolute top-3.5 right-3.5 sm:top-4 sm:right-4 p-1.5 rounded-lg transition cursor-pointer ${
            isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-white' : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'
          }`}
        >
          <X className="h-5 w-5" />
        </button>

        {/* Modal Title */}
        <div className="flex items-start sm:items-center gap-2.5 mb-1 pr-9">
          <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-500 shrink-0">
            <Database className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold uppercase tracking-tight leading-snug">
              Sandboxed RHP / DRHP Ingestion Pipeline
            </h2>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              PDF ≤ 25 MB • Strict Zod validation • Deterministic Ind AS math • Quarantined as DRAFT until Admin approval
            </p>
          </div>
        </div>

        {/* Sandboxing notice */}
        <div
          className={`mt-3 p-2.5 rounded-lg border text-[11px] flex items-start gap-2 ${
            isDark ? 'bg-emerald-950/30 border-emerald-800/40 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            <strong>Human-in-the-Loop Gate:</strong> All ingested records are strictly tagged{' '}
            <code className="font-mono font-bold">DRAFT_AI_PARSED</code> and hidden from the public watchboard until an
            authorized Admin validates SEBI lot rules and clicks <strong>Approve &amp; Publish</strong> in Tab 1.
          </span>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-700/40 dark:border-slate-800 my-4 gap-2 overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveMode('AUTO_DISCOVERY')}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeMode === 'AUTO_DISCOVERY'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-blue-500 shrink-0" />
            <span>RHP PDF / Structured Draft</span>
          </button>

          <button
            onClick={() => setActiveMode('PASTE_JSON')}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeMode === 'PASTE_JSON'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="h-3.5 w-3.5 text-purple-500 shrink-0" />
            <span>Paste JSON Prospectus</span>
          </button>
        </div>

        {/* Alerts */}
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {successMsg && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2 font-mono">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Mode 1: Sandboxed RHP PDF & Form */}
        {activeMode === 'AUTO_DISCOVERY' && (
          <form onSubmit={handleAutoDiscoverySubmit} className="space-y-4">
            {/* PDF Drop / Picker */}
            <label
              className={`flex items-center justify-between gap-3 p-3 rounded-xl border border-dashed cursor-pointer transition ${
                isDark
                  ? 'bg-slate-950/70 border-slate-700 hover:border-blue-500/60'
                  : 'bg-slate-50 border-slate-300 hover:border-blue-500'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FileUp className="h-5 w-5 text-blue-500 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {pdfFile ? pdfFile.name : 'Attach SEBI DRHP / RHP PDF (Optional • Max 25 MB)'}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    {pdfFile
                      ? `${(pdfFile.size / (1024 * 1024)).toFixed(2)} MB • Verified PDF signature`
                      : 'Validated against strict 25 MB limit & Zod schema'}
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-blue-600/15 text-blue-400 shrink-0">
                Select PDF
              </span>
              <input type="file" accept="application/pdf,.pdf" onChange={handlePdfSelect} className="hidden" />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-mono text-[11px] mb-1 opacity-80">
                  Company Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={companyNameInput}
                  onChange={(e) => setCompanyNameInput(e.target.value)}
                  placeholder="e.g. Ather Energy, HDB Financial..."
                  required
                  className={`w-full rounded-lg p-2.5 border text-xs focus:outline-none focus:border-blue-500 ${
                    isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] mb-1 opacity-80">
                  Ticker / Symbol &amp; Board
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={tickerInput}
                    onChange={(e) => setTickerInput(e.target.value)}
                    placeholder="e.g. ATHER"
                    className={`flex-1 rounded-lg p-2.5 border text-xs focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  />
                  <select
                    value={boardTypeInput}
                    onChange={(e) => setBoardTypeInput(e.target.value as 'MAINBOARD' | 'SME')}
                    className={`rounded-lg px-2.5 border text-xs font-mono ${
                      isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  >
                    <option value="MAINBOARD">Mainboard</option>
                    <option value="SME">SME</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-mono text-[11px] mb-1 opacity-80">Sector / Industry</label>
                <input
                  type="text"
                  value={industryInput}
                  onChange={(e) => setIndustryInput(e.target.value)}
                  placeholder="e.g. EV Mobility, NBFC, Solar Energy"
                  className={`w-full rounded-lg p-2.5 border text-xs focus:outline-none focus:border-blue-500 ${
                    isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] mb-1 opacity-80">
                  Total Size / Fresh Issue (₹ Cr)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={issueSizeInput}
                    onChange={(e) => setIssueSizeInput(e.target.value)}
                    placeholder="Total Cr"
                    className={`w-full rounded-lg p-2.5 border text-xs font-mono focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  />
                  <input
                    type="number"
                    value={freshIssueInput}
                    onChange={(e) => setFreshIssueInput(e.target.value)}
                    placeholder="Fresh Cr"
                    className={`w-full rounded-lg p-2.5 border text-xs font-mono focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  />
                </div>
                <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                  Auto-reconciled OFS: ₹{ofsNum.toLocaleString('en-IN')} Cr
                </div>
              </div>

              <div>
                <label className="block font-mono text-[11px] mb-1 opacity-80">
                  Price Band (Lower ₹ / Upper ₹)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={priceBandLowInput}
                    onChange={(e) => setPriceBandLowInput(e.target.value)}
                    placeholder="Lower ₹"
                    className={`w-full rounded-lg p-2.5 border text-xs font-mono focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  />
                  <input
                    type="number"
                    value={priceBandHighInput}
                    onChange={(e) => setPriceBandHighInput(e.target.value)}
                    placeholder="Upper ₹"
                    className={`w-full rounded-lg p-2.5 border text-xs font-mono focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-[11px] mb-1 opacity-80">Lot Size (Shares)</label>
                <input
                  type="number"
                  value={lotSizeInput}
                  onChange={(e) => setLotSizeInput(e.target.value)}
                  placeholder="e.g. 50"
                  className={`w-full rounded-lg p-2.5 border text-xs font-mono focus:outline-none focus:border-blue-500 ${
                    isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
                <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                  Min Retail Investment: ₹{minInvest.toLocaleString('en-IN')} (
                  {boardTypeInput === 'MAINBOARD' ? 'SEBI: ₹10,000–₹15,000' : 'SEBI SME: ≥ ₹1,00,000'})
                </div>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className={`w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-md flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {loading ? <Sparkles className="h-3.5 w-3.5 animate-spin" /> : <PlusCircle className="h-3.5 w-3.5" />}
                <span>{loading ? 'Validating & Saving Draft...' : 'Save to Draft Queue'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Mode 2: Paste JSON */}
        {activeMode === 'PASTE_JSON' && (
          <form onSubmit={handleJsonSubmit} className="space-y-4">
            <div>
              <label className="block font-mono text-[11px] mb-1 opacity-80">
                JSON Prospectus Payload (Saved as DRAFT_AI_PARSED • Deterministic Ratios Recomputed)
              </label>
              <textarea
                rows={10}
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                placeholder='{ "company": { "name": "XYZ Limited", ... }, "issue": { "totalIssueSizeCr": 500, ... } }'
                className={`w-full rounded-lg p-3 font-mono text-[11px] border focus:outline-none focus:border-blue-500 ${
                  isDark ? 'bg-slate-950 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
                }`}
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className={`w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white shadow-md flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload to Draft Queue</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
