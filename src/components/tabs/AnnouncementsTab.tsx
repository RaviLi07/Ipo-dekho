import React, { useState } from 'react';
import { IPORecord } from '../../types/ipo';
import { useTheme } from '../../context/ThemeContext';
import { Bell, Calendar, ExternalLink, Tag } from 'lucide-react';

interface AnnouncementsTabProps {
  ipo: IPORecord;
}

export const AnnouncementsTab: React.FC<AnnouncementsTabProps> = ({ ipo }) => {
  const { isDark } = useTheme();
  const [filter, setFilter] = useState<string>('ALL');
  const { announcements } = ipo;

  const filteredAnnouncements = announcements.filter(
    (a) => filter === 'ALL' || a.category === filter
  );

  return (
    <div className="space-y-6">
      <div className={`rounded-xl border p-5 transition-colors ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
              isDark ? 'text-slate-200' : 'text-slate-800'
            }`}>
              <Bell className="h-4 w-4 text-blue-500" /> Regulatory Filings & Official IPO Timeline Announcements
            </h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              SEBI Observations, Exchange Bidding Updates, Price Band Notifications & Allotment Bulletins
            </p>
          </div>

          <div className={`flex p-0.5 rounded-lg text-xs ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}>
            {['ALL', 'REGULATORY', 'ISSUE_TIMELINE', 'ALLOTMENT_LISTING'].map((cat) => (
              <button
                key={cat}
                onClick={() => setFilter(cat)}
                className={`px-2.5 py-1 rounded-md transition text-[11px] font-mono ${
                  filter === cat
                    ? 'bg-blue-600 text-white shadow-xs'
                    : isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {filteredAnnouncements.map((ann) => (
            <div
              key={ann.id}
              className={`p-4 rounded-xl border space-y-2 transition-colors ${
                isDark
                  ? 'bg-slate-800/40 border-slate-800 hover:border-slate-700'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] px-2 py-0.5 rounded font-mono font-medium border ${
                    isDark
                      ? 'bg-slate-800 text-blue-400 border-slate-700'
                      : 'bg-blue-50 text-blue-700 border-blue-200'
                  }`}>
                    {ann.category}
                  </span>
                  <span className={`text-xs flex items-center gap-1 font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    <Calendar className="h-3 w-3" /> {ann.date}
                  </span>
                </div>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                  isDark
                    ? 'text-emerald-400 bg-emerald-950/40 border-emerald-800/50'
                    : 'text-emerald-700 bg-emerald-50 border-emerald-200 font-semibold'
                }`}>
                  {ann.tier.replace('_', ' ')}
                </span>
              </div>

              <h4 className={`text-xs font-bold font-sans ${isDark ? 'text-white' : 'text-slate-900'}`}>{ann.headline}</h4>
              <p className={`text-xs leading-relaxed font-sans ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>{ann.summary}</p>

              <div className={`flex items-center justify-between pt-1 text-[11px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                <span>Source: {ann.source}</span>
                <a
                  href={ann.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-blue-500 hover:underline font-medium"
                >
                  <span>Verify at Exchange</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
