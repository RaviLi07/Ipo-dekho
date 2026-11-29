import React, { useState, useRef, useEffect } from 'react';
import { IPORecord } from '../../types/ipo';
import { useTheme } from '../../context/ThemeContext';
import {
  Sparkles,
  Send,
  ShieldCheck,
  Globe,
  ExternalLink,
  Copy,
  Check,
  RotateCcw,
  User,
  Bot,
  HelpCircle,
} from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  groundingSources?: { title: string; uri: string }[];
}

interface AIAssistantTabProps {
  ipo: IPORecord;
}

export const AIAssistantTab: React.FC<AIAssistantTabProps> = ({ ipo }) => {
  const { isDark } = useTheme();
  const [inputQuery, setInputQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [searchGroundingEnabled, setSearchGroundingEnabled] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const initialGreeting: ChatMessage = {
    id: 'welcome-0',
    role: 'model',
    text: `### Welcome to IPO Dekho Research Desk: **${ipo.company.name}**
I am your institutional equity research analyst powered by **Gemini 4 Hydrogen** with live **Google Search Grounding**.

Here is a quick snapshot of the issuer:
• **Sector / Industry**: ${ipo.company.industry} (${ipo.company.subIndustry})
• **Issue Details**: ${ipo.issue.isPriceBandTba || ipo.issue.priceBandHigh <= 0 ? `100% OFS / Band TBA (${ipo.issue.status})` : `₹${ipo.issue.totalIssueSizeCr} Cr (${ipo.issue.status}) | Band: ₹${ipo.issue.priceBandLow} - ₹${ipo.issue.priceBandHigh}`}
• **Market Status**: ${ipo.liveQuote ? `NSE: ${ipo.company.ticker || 'LISTED'} at ₹${ipo.liveQuote.cmp} (${ipo.liveQuote.listingReturnPct >= 0 ? '+' : ''}${ipo.liveQuote.listingReturnPct.toFixed(1)}% vs Issue Price)` : 'Upcoming Issue'}
• **Domestic Market**: ${ipo.company.industryBreakdown?.domestic.marketSize || ipo.company.industryScenario.domesticMarketSize || 'N/A'} (Compounding at ${ipo.company.industryBreakdown?.domestic.projectedCagr || ipo.company.industryScenario.domesticGrowthCagr + '%' || '16-18%'})
• **Global Market**: ${ipo.company.industryBreakdown?.international.globalMarketSize || ipo.company.industryScenario.internationalMarketSize || 'N/A'}

You can ask me about **domestic vs. international industry growth**, **audited Ind AS financial forensic checks**, **DuPont ROE drivers**, **SEBI RHP red flags**, or **recent market movements**.`,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    groundingSources: [
      { title: 'SEBI Offer Documents Registry', uri: 'https://www.sebi.gov.in' },
      { title: 'NSE India Stock Quotes', uri: 'https://www.nseindia.com' },
    ],
  };

  const [messages, setMessages] = useState<ChatMessage[]>([initialGreeting]);

  // Reset or re-greet when selected IPO changes
  useEffect(() => {
    setMessages([
      {
        ...initialGreeting,
        id: `welcome-${ipo.company.cin}`,
      },
    ]);
  }, [ipo.company.cin]);

  // Auto-scroll to bottom on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const suggestedQuestions = [
    `Break down domestic Indian industry CAGR vs international market growth for ${ipo.company.name.split(' ')[0]}`,
    `Is this IPO/stock overpriced compared to listed peers like ${ipo.peerComparison[1]?.name || 'industry peers'}?`,
    `What are the top material risk factors and litigations disclosed in the RHP?`,
    `Evaluate cash flow quality: Operating Cash Flow (CFO) vs PAT and working capital trends`,
    `What is the live market trading performance and return since IPO allotment?`,
  ];

  const handleSendMessage = async (textToSend: string) => {
    if (!textToSend.trim() || loading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: textToSend.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const newHistory = [...messages, userMsg];
    setMessages(newHistory);
    setInputQuery('');
    setLoading(true);

    try {
      // Build server payload mapping chat history
      const formattedHistory = newHistory.map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.text }],
      }));

      const res = await fetch('/api/v1/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cin: ipo.company.cin,
          message: textToSend,
          history: formattedHistory,
          enableSearchGrounding: searchGroundingEnabled,
        }),
      });

      const data = await res.json();
      if (data.success) {
        const botMsg: ChatMessage = {
          id: `bot-${Date.now()}`,
          role: 'model',
          text: data.answer,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          groundingSources: data.groundingSources || [],
        };
        setMessages((prev) => [...prev, botMsg]);
      } else {
        const errorMsg: ChatMessage = {
          id: `bot-err-${Date.now()}`,
          role: 'model',
          text: `⚠️ **Research Server Error**: ${data.error || 'Failed to process financial query.'}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setMessages((prev) => [...prev, errorMsg]);
      }
    } catch (err: any) {
      console.error('Gemini chat error:', err);
      const errorMsg: ChatMessage = {
        id: `bot-err-${Date.now()}`,
        role: 'model',
        text: `⚠️ **Connection Error**: Unable to reach research server. Please check connection and retry.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleClearHistory = () => {
    setMessages([initialGreeting]);
  };

  return (
    <div className="space-y-4">
      {/* Top Header Card */}
      <div
        className={`rounded-xl border p-4 sm:p-5 transition-colors ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-500">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className={`text-sm font-bold uppercase tracking-wider ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                  Institutional Equity Research Chatbot
                </h3>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-blue-600 text-white font-medium">
                  gemini-4-hydrogen
                </span>
              </div>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Multi-Turn Conversation Desk with Google Search Grounding for {ipo.company.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Search Grounding Toggle */}
            <button
              onClick={() => setSearchGroundingEnabled(!searchGroundingEnabled)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-mono transition border ${
                searchGroundingEnabled
                  ? isDark
                    ? 'bg-blue-950/60 border-blue-800 text-blue-300'
                    : 'bg-blue-50 border-blue-200 text-blue-700 font-semibold'
                  : isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-400'
                  : 'bg-slate-100 border-slate-300 text-slate-500'
              }`}
              title="Toggle Google Search Grounding"
            >
              <Globe className={`h-3.5 w-3.5 ${searchGroundingEnabled ? 'text-blue-500' : 'text-slate-400'}`} />
              <span>Search Grounding: {searchGroundingEnabled ? 'Active' : 'Off'}</span>
            </button>

            {/* Clear History */}
            <button
              onClick={handleClearHistory}
              className={`p-1.5 rounded transition ${
                isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-white' : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'
              }`}
              title="Clear Conversation History"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Suggested Quick Prompt Pills */}
        <div className="mt-4 pt-3 border-t border-slate-700/40 dark:border-slate-800">
          <span className={`text-[10px] uppercase tracking-wider font-mono block mb-2 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Suggested Research Inquiries:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {suggestedQuestions.map((q, idx) => (
              <button
                key={idx}
                onClick={() => handleSendMessage(q)}
                disabled={loading}
                className={`text-xs px-2.5 py-1.5 rounded-lg border transition text-left flex items-center gap-1.5 ${
                  isDark
                    ? 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-300 hover:text-white'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-900'
                }`}
              >
                <HelpCircle className="h-3 w-3 text-blue-500 flex-shrink-0" />
                <span className="line-clamp-1">{q}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Scrollable Conversation Thread */}
      <div
        className={`rounded-xl border p-4 sm:p-5 min-h-[480px] max-h-[620px] overflow-y-auto space-y-4 font-sans ${
          isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50/80 border-slate-200'
        }`}
      >
        {messages.map((msg) => {
          const isUser = msg.role === 'user';

          return (
            <div
              key={msg.id}
              className={`flex gap-3 max-w-4xl ${isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'}`}
            >
              {/* Avatar */}
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-mono font-bold ${
                  isUser
                    ? 'bg-blue-600 text-white'
                    : isDark
                    ? 'bg-slate-800 text-blue-400 border border-slate-700'
                    : 'bg-white text-blue-600 border border-slate-200 shadow-xs'
                }`}
              >
                {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </div>

              {/* Message Bubble */}
              <div
                className={`rounded-2xl p-4 text-xs space-y-2 relative group leading-relaxed ${
                  isUser
                    ? 'bg-blue-600 text-white rounded-tr-none'
                    : isDark
                    ? 'bg-slate-900 text-slate-200 border border-slate-800 rounded-tl-none shadow-xs'
                    : 'bg-white text-slate-800 border border-slate-200 rounded-tl-none shadow-xs'
                }`}
              >
                {/* Content */}
                <div className="whitespace-pre-line font-sans">{msg.text}</div>

                {/* Grounding Sources (if assistant & sources exist) */}
                {!isUser && msg.groundingSources && msg.groundingSources.length > 0 && (
                  <div className="pt-2 border-t border-slate-700/30 flex flex-wrap gap-1.5 items-center mt-2">
                    <span className="text-[10px] font-mono uppercase text-slate-400 flex items-center gap-1">
                      <Globe className="h-2.5 w-2.5 text-blue-400" />
                      Cited Web Sources:
                    </span>
                    {msg.groundingSources.slice(0, 4).map((src, i) => (
                      <a
                        key={i}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 hover:bg-blue-500/20 text-blue-500 dark:text-blue-400 transition"
                      >
                        <span className="truncate max-w-[150px]">{src.title}</span>
                        <ExternalLink className="h-2.5 w-2.5 flex-shrink-0" />
                      </a>
                    ))}
                  </div>
                )}

                {/* Footer: Timestamp and Copy Button */}
                <div className="flex items-center justify-between text-[10px] font-mono pt-1 opacity-70">
                  <span>{msg.timestamp}</span>
                  {!isUser && (
                    <button
                      onClick={() => copyToClipboard(msg.id, msg.text)}
                      className="hover:opacity-100 flex items-center gap-1 text-[10px] ml-2"
                      title="Copy response"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Loading Bubble */}
        {loading && (
          <div className="flex gap-3 mr-auto max-w-xl">
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-mono font-bold ${
                isDark ? 'bg-slate-800 text-blue-400 border border-slate-700' : 'bg-white text-blue-600 border border-slate-200'
              }`}
            >
              <Bot className="h-4 w-4 animate-spin" />
            </div>

            <div
              className={`rounded-2xl rounded-tl-none p-4 text-xs border flex items-center gap-2 ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <span className="flex h-2 w-2 rounded-full bg-blue-500 animate-ping" />
              <span className="font-mono text-[11px]">
                Grounding with Gemini 4 Hydrogen & Google Search...
              </span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Message Input Form */}
      <div
        className={`rounded-xl border p-2.5 transition-colors ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
        }`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage(inputQuery);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            disabled={loading}
            placeholder={`Ask Gemini about ${ipo.company.name}'s domestic/global industry, live stock price, or RHP risks...`}
            className={`flex-1 rounded-lg px-3.5 py-2.5 text-xs focus:outline-none transition font-sans border ${
              isDark
                ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder-slate-500 focus:border-blue-500'
                : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white'
            }`}
          />
          <button
            type="submit"
            disabled={loading || !inputQuery.trim()}
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 py-2.5 rounded-lg text-xs transition flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed shadow-md shadow-blue-900/20"
          >
            <span>Ask</span>
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
