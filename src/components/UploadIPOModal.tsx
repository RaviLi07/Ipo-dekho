import React, { useState } from 'react';
import { IPORecord } from '../types/ipo';
import { useTheme } from '../context/ThemeContext';
import { X, Upload, Sparkles, PlusCircle, CheckCircle2, AlertCircle, FileText, Database } from 'lucide-react';

interface UploadIPOModalProps {
  isOpen: boolean;
  onClose: () => void;
  onIPOUploaded: (newIpo: IPORecord) => void;
  authToken?: string;
}

export const UploadIPOModal: React.FC<UploadIPOModalProps> = ({
  isOpen,
  onClose,
  onIPOUploaded,
  authToken,
}) => {
  const { isDark } = useTheme();
  const [activeMode, setActiveMode] = useState<'AUTO_DISCOVERY' | 'CUSTOM_FORM' | 'PASTE_JSON'>('AUTO_DISCOVERY');

  // Auto-discovery state
  const [companyNameInput, setCompanyNameInput] = useState('');
  const [tickerInput, setTickerInput] = useState('');
  const [industryInput, setIndustryInput] = useState('');
  const [issueSizeInput, setIssueSizeInput] = useState('1200');
  const [priceBandHighInput, setPriceBandHighInput] = useState('275');

  // JSON state
  const [jsonInput, setJsonInput] = useState('');

  // Status
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAutoDiscoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyNameInput.trim()) {
      setError('Please provide a valid company name.');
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
          issueSizeCr: Number(issueSizeInput) || 1000,
          priceBandHigh: Number(priceBandHighInput) || 250,
          priceBandLow: Math.round(Number(priceBandHighInput || 250) * 0.95),
        }),
      });

      const data = await res.json();
      if (data.success && data.data) {
        setSuccessMsg(`Successfully structured and ingested ${data.data.company.name} into terminal registry!`);
        onIPOUploaded(data.data);
        setTimeout(() => {
          onClose();
        }, 1200);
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
        setSuccessMsg(`Successfully uploaded custom dataset for ${data.data.company.name}!`);
        onIPOUploaded(data.data);
        setTimeout(() => {
          onClose();
        }, 1200);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div
        className={`w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-2xl border shadow-2xl p-4 sm:p-6 relative transition-all ${
          isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Close Button */}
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
              Ingest & Upload New IPO / Recent Listing
            </h2>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Auto-generate reconciled Ind AS financials, DuPont models, and live market quotes
            </p>
          </div>
        </div>

        {/* Tabs: Auto-Discovery vs Custom JSON */}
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
            <span>AI Automated Discovery</span>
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
            <span>Paste / Upload JSON Prospectus</span>
          </button>
        </div>

        {/* Alerts */}
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {successMsg && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs flex items-center gap-2 font-mono">
            <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Mode 1: Auto Discovery Form */}
        {activeMode === 'AUTO_DISCOVERY' && (
          <form onSubmit={handleAutoDiscoverySubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-mono text-[11px] mb-1 opacity-80">
                  Company Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={companyNameInput}
                  onChange={(e) => setCompanyNameInput(e.target.value)}
                  placeholder="e.g. Sagility India, ACME Solar, Zinka Logistics..."
                  required
                  className={`w-full rounded-lg p-2.5 border text-xs focus:outline-none focus:border-blue-500 ${
                    isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] mb-1 opacity-80">
                  Ticker / Preferred Symbol
                </label>
                <input
                  type="text"
                  value={tickerInput}
                  onChange={(e) => setTickerInput(e.target.value)}
                  placeholder="e.g. SAGILITY, ACMESOLAR"
                  className={`w-full rounded-lg p-2.5 border text-xs focus:outline-none focus:border-blue-500 ${
                    isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] mb-1 opacity-80">
                  Sector / Industry
                </label>
                <input
                  type="text"
                  value={industryInput}
                  onChange={(e) => setIndustryInput(e.target.value)}
                  placeholder="e.g. Healthcare BPO, Solar Energy, Logistics-Tech"
                  className={`w-full rounded-lg p-2.5 border text-xs focus:outline-none focus:border-blue-500 ${
                    isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] mb-1 opacity-80">
                  Total Issue Size (₹ Crores)
                </label>
                <input
                  type="number"
                  value={issueSizeInput}
                  onChange={(e) => setIssueSizeInput(e.target.value)}
                  placeholder="e.g. 2106"
                  className={`w-full rounded-lg p-2.5 border text-xs focus:outline-none focus:border-blue-500 ${
                    isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] mb-1 opacity-80">
                  Price Band Cap (₹ per share)
                </label>
                <input
                  type="number"
                  value={priceBandHighInput}
                  onChange={(e) => setPriceBandHighInput(e.target.value)}
                  placeholder="e.g. 289"
                  className={`w-full rounded-lg p-2.5 border text-xs focus:outline-none focus:border-blue-500 ${
                    isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
              </div>
            </div>

            <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              The ingestion engine will automatically cross-reference verified SEBI registry templates to construct reconciled 3-year Ind AS statements, DuPont metrics, peer valuation comparison charts, and live quote feeds.
            </p>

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
                <span>{loading ? 'Structuring Model...' : 'Ingest into Terminal'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Mode 2: Paste JSON */}
        {activeMode === 'PASTE_JSON' && (
          <form onSubmit={handleJsonSubmit} className="space-y-4">
            <div>
              <label className="block font-mono text-[11px] mb-1 opacity-80">
                JSON Prospectus Payload (Conforming to IPORecord Schema)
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
                <span>Upload & Validate</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
