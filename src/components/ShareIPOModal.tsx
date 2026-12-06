import React, { useState } from 'react';
import { IPORecord } from '../types/ipo';
import { useTheme } from '../context/ThemeContext';
import {
  X,
  Share2,
  Copy,
  Check,
  MessageCircle,
  Send,
  Mail,
  Twitter,
  FileText,
} from 'lucide-react';

interface ShareIPOModalProps {
  isOpen: boolean;
  onClose: () => void;
  ipo: IPORecord;
}

export const ShareIPOModal: React.FC<ShareIPOModalProps> = ({
  isOpen,
  onClose,
  ipo,
}) => {
  const { isDark } = useTheme();
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  if (!isOpen) return null;

  const currentUrl = typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '';
  const shareableUrl = `${currentUrl}?cin=${encodeURIComponent(ipo.company.cin)}`;

  const lq = ipo.liveQuote;
  const isListed = ipo.issue.status === 'LISTED';
  const isTba = !!ipo.issue.isPriceBandTba || ipo.issue.priceBandHigh <= 0;
  const latestGmp = ipo.gmpQuotes[0]?.gmp || 0;
  const gmpReturnPct = !isTba && ipo.issue.priceBandHigh > 0 ? (latestGmp / ipo.issue.priceBandHigh) * 100 : null;
  const gmpSign = latestGmp >= 0 ? '+' : '';
  const returnSign = (lq?.listingReturnPct ?? 0) >= 0 ? '+' : '';

  const formattedBrief = `📊 IPO DEKHO RESEARCH DOSSIER
Issuer: ${ipo.company.name} (${ipo.company.ticker || 'MAINBOARD'})
Status: ${ipo.issue.status} | Exchange: ${ipo.issue.exchange}
Price Band: ${isTba ? 'TBA' : `₹${ipo.issue.priceBandLow} - ₹${ipo.issue.priceBandHigh}`}
Total Issue Size: ${ipo.issue.totalIssueSizeCr > 0 ? `₹${ipo.issue.totalIssueSizeCr} Cr (Fresh: ₹${ipo.issue.freshIssueAmountCr} Cr | OFS: ₹${ipo.issue.ofsAmountCr} Cr)` : `${ipo.issue.ofsSharesCr} Cr Shares (Band TBA)`}
${isListed && lq ? `Live CMP: ₹${lq.cmp.toFixed(2)} (${returnSign}${lq.listingReturnPct.toFixed(1)}% vs Issue Price)` : `Reported GMP: ${gmpSign}₹${latestGmp}${gmpReturnPct !== null ? ` (${gmpReturnPct >= 0 ? '+' : ''}${gmpReturnPct.toFixed(1)}% Est. Listing Premium)` : ' (Band TBA)'}`}
Sector: ${ipo.company.industry} (${ipo.company.subIndustry})
Domestic Market (India): ${ipo.company.industryBreakdown?.domestic.marketSize || ipo.company.industryScenario.domesticMarketSize || 'N/A'} (CAGR: ${ipo.company.industryBreakdown?.domestic.projectedCagr || '16-18%'})
Global Market: ${ipo.company.industryBreakdown?.international.globalMarketSize || ipo.company.industryScenario.internationalMarketSize || 'N/A'}
Scorecard: ${ipo.scorecard.totalScore}/100 (${ipo.scorecard.verdict})

View complete audited financial models, DCF valuation, and DuPont analysis on IPO Dekho Terminal:
${shareableUrl}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareableUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopySummary = () => {
    navigator.clipboard.writeText(formattedBrief);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const shareWhatsApp = () => {
    const text = encodeURIComponent(formattedBrief);
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const shareTelegram = () => {
    const text = encodeURIComponent(formattedBrief);
    window.open(`https://t.me/share/url?url=${encodeURIComponent(shareableUrl)}&text=${text}`, '_blank');
  };

  const gmailSubject = encodeURIComponent(
    `IPO Dekho Research Dossier: ${ipo.company.name} (${ipo.company.ticker || ipo.issue.exchange})`
  );
  const gmailShareUrl = `https://mail.google.com/mail/?view=cm&fs=1&su=${gmailSubject}&body=${encodeURIComponent(formattedBrief)}`;

  const shareTwitter = () => {
    const tweetText = encodeURIComponent(`Comprehensive IPO Analysis for ${ipo.company.name} (${ipo.company.ticker || 'NSE/BSE'}). View audited Ind AS financials, DuPont ratios, and GMP tracking on IPO Dekho Terminal:`);
    window.open(`https://twitter.com/intent/tweet?text=${tweetText}&url=${encodeURIComponent(shareableUrl)}`, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div
        className={`w-full max-w-xl rounded-2xl border shadow-2xl p-6 relative transition-all ${
          isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className={`absolute top-4 right-4 p-1.5 rounded-lg transition ${
            isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-white' : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'
          }`}
        >
          <X className="h-5 w-5" />
        </button>

        {/* Title */}
        <div className="flex items-center gap-2.5 mb-3">
          <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-500">
            <Share2 className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold uppercase tracking-tight">
              Share Research Dossier & Intelligence
            </h2>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Institutional executive brief for {ipo.company.name}
            </p>
          </div>
        </div>

        {/* Direct Link Share Strip */}
        <div className="my-4">
          <label className="block text-[11px] font-mono uppercase mb-1 opacity-80">
            Direct Research Terminal Link
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              readOnly
              value={shareableUrl}
              className={`flex-1 rounded-lg px-3 py-2 text-xs font-mono border focus:outline-none ${
                isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
              }`}
            />
            <button
              onClick={handleCopyLink}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
            </button>
          </div>
        </div>

        {/* Formatted Text Preview */}
        <div className="my-3">
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-mono uppercase opacity-80 flex items-center gap-1">
              <FileText className="h-3.5 w-3.5 text-blue-500" />
              <span>Formatted Executive Summary</span>
            </label>
            <button
              onClick={handleCopySummary}
              className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-mono font-medium"
            >
              {copiedSummary ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              <span>{copiedSummary ? 'Copied to Clipboard' : 'Copy Formatted Text'}</span>
            </button>
          </div>
          <div
            className={`p-3 rounded-lg border font-mono text-[11px] max-h-48 overflow-y-auto whitespace-pre-line leading-relaxed ${
              isDark ? 'bg-slate-950 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            {formattedBrief}
          </div>
        </div>

        {/* Social Share Buttons Grid */}
        <div className="pt-2">
          <label className="block text-[11px] font-mono uppercase mb-2 opacity-80">
            One-Click Distribution Channels
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              onClick={shareWhatsApp}
              className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>WhatsApp</span>
            </button>

            <button
              onClick={shareTelegram}
              className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold transition"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Telegram</span>
            </button>

            <a
              href={gmailShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#EA4335] hover:bg-[#D33426] text-white text-xs font-semibold transition"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Gmail</span>
            </a>

            <button
              onClick={shareTwitter}
              className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold transition border border-slate-700"
            >
              <Twitter className="h-3.5 w-3.5" />
              <span>X (Twitter)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
