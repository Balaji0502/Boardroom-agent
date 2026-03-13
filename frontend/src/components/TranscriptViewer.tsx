"use client";

import { useState } from "react";
import { Search, Globe } from "lucide-react";

interface TranscriptEntry {
  speaker: string;
  text: string;
  timestamp: string;
  language?: string;
  language_name?: string;
}

interface TranscriptViewerProps {
  transcript: TranscriptEntry[];
  isLoading?: boolean;
  detectedLanguage?: string;
  detectedLanguageName?: string;
  nativeSummary?: string;
  englishSummary?: string;
}

const INDIAN_LANGUAGE_COLORS: Record<string, string> = {
  hi: "bg-orange-500 bg-opacity-20 text-orange-300 border-orange-500",
  ta: "bg-purple-500 bg-opacity-20 text-purple-300 border-purple-500",
  te: "bg-blue-500 bg-opacity-20 text-blue-300 border-blue-500",
  kn: "bg-red-500 bg-opacity-20 text-red-300 border-red-500",
  ml: "bg-green-500 bg-opacity-20 text-green-300 border-green-500",
  mr: "bg-yellow-500 bg-opacity-20 text-yellow-300 border-yellow-500",
  bn: "bg-pink-500 bg-opacity-20 text-pink-300 border-pink-500",
  gu: "bg-indigo-500 bg-opacity-20 text-indigo-300 border-indigo-500",
  pa: "bg-teal-500 bg-opacity-20 text-teal-300 border-teal-500",
  ur: "bg-cyan-500 bg-opacity-20 text-cyan-300 border-cyan-500",
};

export default function TranscriptViewer({
  transcript,
  isLoading = false,
  detectedLanguage,
  detectedLanguageName,
  nativeSummary,
  englishSummary,
}: TranscriptViewerProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [summaryTab, setSummaryTab] = useState<"english" | "native">("english");

  const filteredTranscript = transcript.filter(
    (entry) =>
      entry.speaker.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.text.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const isIndian =
    detectedLanguage && detectedLanguage !== "en" && INDIAN_LANGUAGE_COLORS[detectedLanguage];
  const langColor =
    INDIAN_LANGUAGE_COLORS[detectedLanguage || ""] ||
    "bg-slate-700 text-slate-300 border-slate-600";

  return (
    <div className="space-y-6">

      {/* Language Detection Banner */}
      {detectedLanguage && (
        <div className={`flex items-center gap-3 px-4 py-3 rounded-lg border ${langColor}`}>
          <Globe className="w-4 h-4" />
          <span className="text-sm font-medium">
            Detected Language: {detectedLanguageName || detectedLanguage.toUpperCase()}
          </span>
          {isIndian && (
            <span className="ml-auto text-xs opacity-70">
              Translated to English for processing
            </span>
          )}
        </div>
      )}

      {/* Summary Tabs (shown when summaries exist) */}
      {(englishSummary || nativeSummary) && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              onClick={() => setSummaryTab("english")}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                summaryTab === "english"
                  ? "bg-cyan-500 bg-opacity-20 text-cyan-300 border border-cyan-500"
                  : "bg-slate-800 text-slate-400 border border-slate-700 hover:border-slate-500"
              }`}
            >
              English Summary
            </button>
            {nativeSummary && nativeSummary !== englishSummary && (
              <button
                onClick={() => setSummaryTab("native")}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  summaryTab === "native"
                    ? `${langColor} border`
                    : "bg-slate-800 text-slate-400 border border-slate-700 hover:border-slate-500"
                }`}
              >
                {detectedLanguageName || "Native"} Summary
              </button>
            )}
          </div>

          <div className="bg-slate-900 bg-opacity-60 rounded-xl p-4 border border-slate-700">
            <p className="text-slate-200 text-sm leading-relaxed whitespace-pre-line">
              {summaryTab === "english" ? englishSummary : nativeSummary}
            </p>
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-4 top-3 w-5 h-5 text-slate-400" />
        <input
          type="text"
          placeholder="Search transcript..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-12 pr-4 py-3 rounded-lg bg-slate-800 bg-opacity-50 border border-slate-700 text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400 focus:ring-opacity-20"
        />
      </div>

      {/* Transcript Entries */}
      <div className="space-y-4 max-h-[600px] overflow-y-auto pr-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="w-8 h-8 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
              <p className="text-slate-400">Loading transcript...</p>
            </div>
          </div>
        ) : filteredTranscript.length > 0 ? (
          filteredTranscript.map((entry, idx) => (
            <div
              key={idx}
              className="bg-slate-900 bg-opacity-50 p-4 rounded-xl border border-slate-700 hover:border-slate-600 transition-colors"
            >
              <div className="flex items-start gap-4">
                <div className="min-w-fit">
                  <span className="text-cyan-400 font-semibold text-sm block">
                    {entry.speaker}
                  </span>
                  {entry.language && entry.language !== "en" && (
                    <span
                      className={`text-xs px-2 py-0.5 rounded mt-1 inline-block border ${
                        INDIAN_LANGUAGE_COLORS[entry.language] ||
                        "bg-slate-700 text-slate-400 border-slate-600"
                      }`}
                    >
                      {entry.language_name || entry.language.toUpperCase()}
                    </span>
                  )}
                  <div className="text-xs text-slate-500 mt-1">{entry.timestamp}</div>
                </div>
                <p className="text-slate-200 text-sm leading-relaxed">{entry.text}</p>
              </div>
            </div>
          ))
        ) : (
          <div className="text-center py-12">
            <p className="text-slate-400">
              {searchQuery ? "No matching entries found" : "No transcript available"}
            </p>
          </div>
        )}
      </div>

      {/* Result Count */}
      {searchQuery && (
        <p className="text-xs text-slate-500 text-center">
          {filteredTranscript.length} of {transcript.length} entries
        </p>
      )}
    </div>
  );
}