import React, { useState, useEffect } from 'react';
import { IPORecord, IPOFaqItem } from '../types/ipo';
import { useTheme } from '../context/ThemeContext';
import { getEnrichedFAQs } from '../services/ipoContentEnricher';
import { HelpCircle, ChevronDown, ShieldCheck } from 'lucide-react';

interface IPOFAQSectionProps {
  ipo: IPORecord;
}

const CATEGORY_LABELS: Record<string, string> = {
  ALL: 'All Questions',
  ISSUE_TERMS: 'Dates, Price & Issue',
  ALLOTMENT: 'Lot Size & Allotment',
  INSTITUTIONAL: 'QIB, HNI & Anchors',
  VALUATION: 'Financials & Valuation',
  GROWTH_RISKS: 'Growth & Risks',
};

export const IPOFAQSection: React.FC<IPOFAQSectionProps> = ({ ipo }) => {
  const { isDark } = useTheme();
  const faqs: IPOFaqItem[] = getEnrichedFAQs(ipo);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [openIndices, setOpenIndices] = useState<Record<number, boolean>>({ 0: true, 1: true });

  // Reset open states cleanly when switching IPOs
  useEffect(() => {
    setSelectedCategory('ALL');
    setOpenIndices({ 0: true, 1: true });
  }, [ipo.company.cin]);

  const filteredFaqs = faqs.filter(
    (f) => selectedCategory === 'ALL' || f.category === selectedCategory
  );

  const toggleItem = (idx: number) => {
    setOpenIndices((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const expandAll = () => {
    const next: Record<number, boolean> = {};
    filteredFaqs.forEach((_, idx) => {
      next[idx] = true;
    });
    setOpenIndices(next);
  };

  const collapseAll = () => {
    setOpenIndices({});
  };

  return (
    <div
      className={`border rounded-xl p-5 sm:p-6 shadow-xs transition ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
      }`}
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
        <div>
          <h3
            className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
              isDark ? 'text-slate-100' : 'text-slate-900'
            }`}
          >
            <HelpCircle className="h-4 w-4 text-blue-500" />
            <span>{ipo.company.name} — Frequently Asked Questions (IPO FAQ)</span>
          </h3>
          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Verified issue dates, retail & HNI lot math, institutional participation, financial track record & registrar allotment guide
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          <span
            className={`inline-flex items-center gap-1 text-[10px] font-mono px-2.5 py-1 rounded border whitespace-nowrap ${
              isDark
                ? 'bg-emerald-950/40 border-emerald-800 text-emerald-300'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700 font-semibold'
            }`}
          >
            <ShieldCheck className="h-3 w-3" />
            <span>RHP & Exchange Verified</span>
          </span>
          <button
            type="button"
            onClick={expandAll}
            className={`text-[11px] font-mono px-2 py-1 rounded border whitespace-nowrap transition ${
              isDark
                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            Expand All
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className={`text-[11px] font-mono px-2 py-1 rounded border whitespace-nowrap transition ${
              isDark
                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            Collapse
          </button>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex flex-wrap gap-1.5 mb-4">
        {Object.entries(CATEGORY_LABELS).map(([key, label]) => {
          const isActive = selectedCategory === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setSelectedCategory(key);
                setOpenIndices({ 0: true });
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-mono whitespace-nowrap transition border ${
                isActive
                  ? 'bg-blue-600 text-white border-blue-500 font-semibold'
                  : isDark
                  ? 'bg-slate-800/70 border-slate-700 text-slate-400 hover:text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Accordion Items */}
      <div className={`divide-y rounded-lg border overflow-hidden ${isDark ? 'divide-slate-800 border-slate-800' : 'divide-slate-200 border-slate-200'}`}>
        {filteredFaqs.map((faq, idx) => {
          const isOpen = !!openIndices[idx];
          return (
            <div
              key={`${ipo.company.cin}-${selectedCategory}-${idx}`}
              className={isDark ? 'bg-slate-900/60' : 'bg-white'}
            >
              <button
                type="button"
                onClick={() => toggleItem(idx)}
                className={`w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 transition ${
                  isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                      isDark ? 'bg-slate-800 text-blue-400' : 'bg-blue-50 text-blue-700'
                    }`}
                  >
                    Q{idx + 1}
                  </span>
                  <span className={`text-xs sm:text-[13px] font-semibold leading-snug ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                    {faq.question}
                  </span>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                    isOpen ? 'rotate-180 text-blue-500' : isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                />
              </button>

              {isOpen && (
                <div
                  className={`px-4 pb-4 pt-1 text-xs leading-relaxed border-t ${
                    isDark
                      ? 'border-slate-800/70 bg-slate-950/40 text-slate-300'
                      : 'border-slate-100 bg-slate-50/70 text-slate-700'
                  }`}
                >
                  {faq.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
