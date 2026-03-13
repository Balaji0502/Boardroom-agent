"use client";

import { useState, useRef, useEffect } from "react";
import dynamic from "next/dynamic";
import { Zap, LinkIcon, Loader, Send, Mic, Brain, ChevronRight, Clock, Users, Sparkles } from "lucide-react";
import Link from "next/link";

interface TranscriptLine {
  speaker: string;
  text: string;
  timestamp: string;
  confidence: number;
  language?: string;
}

interface ChatMessage {
  role: "user" | "ai";
  text: string;
  timestamp: string;
}

export default function DashboardPage() {
  const [meetingLink, setMeetingLink] = useState("");
  const [agentName] = useState("BoardRoom Agent");
  const [loading, setLoading] = useState(false);
  const [fetchingTranscript, setFetchingTranscript] = useState(false);
  const [botId, setBotId] = useState<string | null>(null);
  const [status, setStatus] = useState("idle");
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState("");
  const [askQuery, setAskQuery] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [comparison, setComparison] = useState("");
  const [activeTab, setActiveTab] = useState<"chat" | "transcript" | "summary">("chat");
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, isTyping]);

  const handleJoinMeeting = async () => {
    if (!meetingLink.trim()) return;
    setLoading(true);
    setStatus("joining");
    setError("");
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/recall/join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ meeting_url: meetingLink, agent_name: agentName }),
        }
      );
      const data = await response.json();
      if (!response.ok) { setStatus("error"); setError(data.detail || "Failed to join"); return; }
      setBotId(data.id || data.bot_id);
      setStatus("live");
    } catch { setStatus("error"); setError("Error joining meeting."); }
    finally { setLoading(false); }
  };

  const handleFetchTranscript = async () => {
    if (!botId) return;
    setFetchingTranscript(true);
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/recall/transcript/${botId}`);
      const data = await response.json();
      if (data.transcript && Array.isArray(data.transcript)) {
        setTranscript(data.transcript);
        setStatus("completed");
        await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/archive/store`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bot_id: botId, transcript: data.transcript }),
        });
      }
    } catch { setError("Error fetching transcript."); }
    finally { setFetchingTranscript(false); }
  };

  const handleGenerateSummary = async () => {
    if (!botId) return;
    const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/archive/summary/${botId}`);
    const data = await res.json();
    if (data.summary) { setSummary(data.summary); setActiveTab("summary"); }
  };

  const handleAskAI = async () => {
    if (!askQuery.trim()) return;
    const userMsg: ChatMessage = { role: "user", text: askQuery, timestamp: new Date().toLocaleTimeString() };
    setChatMessages(prev => [...prev, userMsg]);
    setAskQuery("");
    setIsTyping(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/archive/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: askQuery }),
      });
      const data = await res.json();
      const aiMsg: ChatMessage = {
        role: "ai",
        text: data.answer || "I couldn't find an answer. Please join a meeting first.",
        timestamp: new Date().toLocaleTimeString(),
      };
      setChatMessages(prev => [...prev, aiMsg]);
    } catch {
      setChatMessages(prev => [...prev, { role: "ai", text: "Connection error. Make sure backend is running.", timestamp: new Date().toLocaleTimeString() }]);
    }
    finally { setIsTyping(false); }
  };

  const handleCompareMeetings = async () => {
    const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/archive/compare`);
    const data = await res.json();
    if (data.comparison) setComparison(data.comparison);
  };

  const statusConfig = {
    idle: { color: "#64748b", text: "Ready to join", dot: "#64748b" },
    joining: { color: "#f59e0b", text: "Bot is joining...", dot: "#f59e0b" },
    live: { color: "#10b981", text: "Agent is live", dot: "#10b981" },
    completed: { color: "#8b5cf6", text: "Transcript ready", dot: "#8b5cf6" },
    error: { color: "#ef4444", text: "Error occurred", dot: "#ef4444" },
  };

  const currentStatus = statusConfig[status as keyof typeof statusConfig] || statusConfig.idle;

  return (
    <div suppressHydrationWarning style={{ minHeight: "100vh", background: "#080c14", fontFamily: "'DM Sans', system-ui, sans-serif", color: "#e2e8f0" }}>

      <style suppressHydrationWarning>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&display=swap');

        * { box-sizing: border-box; margin: 0; padding: 0; }

        .glow-cyan { box-shadow: 0 0 20px rgba(34,211,238,0.15); }
        .glow-purple { box-shadow: 0 0 20px rgba(139,92,246,0.2); }

        .chat-bubble-user {
          background: linear-gradient(135deg, #0891b2, #0e7490);
          border-radius: 18px 18px 4px 18px;
          animation: bubbleIn 0.2s ease-out;
        }
        .chat-bubble-ai {
          background: linear-gradient(135deg, #1e293b, #0f172a);
          border: 1px solid rgba(34,211,238,0.15);
          border-radius: 18px 18px 18px 4px;
          animation: bubbleIn 0.2s ease-out;
        }
        @keyframes bubbleIn {
          from { opacity: 0; transform: translateY(8px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        .typing-dot {
          width: 7px; height: 7px;
          border-radius: 50%;
          background: #22d3ee;
          animation: typingBounce 1.2s infinite;
        }
        .typing-dot:nth-child(2) { animation-delay: 0.2s; }
        .typing-dot:nth-child(3) { animation-delay: 0.4s; }
        @keyframes typingBounce {
          0%, 60%, 100% { transform: translateY(0); opacity: 0.5; }
          30% { transform: translateY(-6px); opacity: 1; }
        }

        .tab-active {
          background: rgba(34,211,238,0.1);
          border-bottom: 2px solid #22d3ee;
          color: #22d3ee;
        }
        .tab-inactive {
          border-bottom: 2px solid transparent;
          color: #64748b;
        }
        .tab-inactive:hover { color: #94a3b8; }

        .send-btn {
          background: linear-gradient(135deg, #0891b2, #6366f1);
          border: none; cursor: pointer;
          border-radius: 12px;
          transition: all 0.2s;
          display: flex; align-items: center; justify-content: center;
        }
        .send-btn:hover { transform: scale(1.05); filter: brightness(1.1); }
        .send-btn:active { transform: scale(0.97); }
        .send-btn:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }

        .join-btn {
          background: linear-gradient(135deg, #0891b2, #0e7490);
          border: none; cursor: pointer;
          border-radius: 10px;
          padding: 12px 24px;
          color: white;
          font-weight: 600;
          font-size: 14px;
          display: flex; align-items: center; gap: 8px;
          transition: all 0.2s;
          white-space: nowrap;
        }
        .join-btn:hover { filter: brightness(1.1); transform: translateY(-1px); }
        .join-btn:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }

        .action-btn {
          background: rgba(34,211,238,0.08);
          border: 1px solid rgba(34,211,238,0.2);
          color: #22d3ee;
          border-radius: 10px;
          padding: 10px 20px;
          cursor: pointer;
          font-size: 14px;
          font-weight: 500;
          transition: all 0.2s;
          display: flex; align-items: center; gap-6px;
        }
        .action-btn:hover { background: rgba(34,211,238,0.15); transform: translateY(-1px); }

        .input-field {
          background: rgba(15, 23, 42, 0.8);
          border: 1px solid rgba(51,65,85,0.8);
          border-radius: 12px;
          color: #e2e8f0;
          padding: 12px 16px;
          font-size: 14px;
          outline: none;
          transition: border-color 0.2s;
          width: 100%;
          font-family: inherit;
        }
        .input-field:focus { border-color: rgba(34,211,238,0.5); }
        .input-field::placeholder { color: #475569; }

        .status-dot {
          width: 8px; height: 8px;
          border-radius: 50%;
          animation: pulse 2s infinite;
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }

        .grid-bg {
          background-image: linear-gradient(rgba(34,211,238,0.03) 1px, transparent 1px),
                           linear-gradient(90deg, rgba(34,211,238,0.03) 1px, transparent 1px);
          background-size: 40px 40px;
        }

        .transcript-item:hover { background: rgba(34,211,238,0.05); }

        .scrollbar-thin::-webkit-scrollbar { width: 4px; }
        .scrollbar-thin::-webkit-scrollbar-track { background: transparent; }
        .scrollbar-thin::-webkit-scrollbar-thumb { background: rgba(34,211,238,0.2); border-radius: 2px; }

        .ai-orb {
          width: 36px; height: 36px;
          border-radius: 50%;
          background: linear-gradient(135deg, #0891b2, #6366f1);
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0;
          box-shadow: 0 0 12px rgba(34,211,238,0.3);
        }

        .suggestion-chip {
          background: rgba(30,41,59,0.8);
          border: 1px solid rgba(51,65,85,0.6);
          border-radius: 20px;
          padding: 6px 14px;
          font-size: 12px;
          color: #94a3b8;
          cursor: pointer;
          transition: all 0.15s;
          white-space: nowrap;
        }
        .suggestion-chip:hover {
          border-color: rgba(34,211,238,0.4);
          color: #22d3ee;
          background: rgba(34,211,238,0.05);
        }
      `}</style>

      {/* HEADER */}
      <header style={{ borderBottom: "1px solid rgba(51,65,85,0.5)", background: "rgba(8,12,20,0.9)", backdropFilter: "blur(12px)", position: "sticky", top: 0, zIndex: 50, padding: "0 24px" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto", height: 60, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 32, height: 32, borderRadius: "50%", background: "linear-gradient(135deg, #22d3ee, #6366f1)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Zap size={16} color="white" />
            </div>
            <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: 18, color: "#22d3ee", letterSpacing: "-0.3px" }}>BoardRoom</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", background: "rgba(15,23,42,0.8)", borderRadius: 20, border: "1px solid rgba(51,65,85,0.5)" }}>
              <div className="status-dot" style={{ background: currentStatus.dot }} />
              <span style={{ fontSize: 12, color: currentStatus.color, fontWeight: 500 }}>{currentStatus.text}</span>
            </div>
            <Link href="/history" style={{ padding: "6px 16px", borderRadius: 8, border: "1px solid rgba(51,65,85,0.6)", color: "#94a3b8", fontSize: 13, textDecoration: "none", fontWeight: 500 }}>History</Link>
            <Link href="/auth/login" style={{ padding: "6px 16px", borderRadius: 8, border: "1px solid rgba(51,65,85,0.6)", color: "#94a3b8", fontSize: 13, textDecoration: "none", fontWeight: 500 }}>Logout</Link>
          </div>
        </div>
      </header>

      <main className="grid-bg" style={{ maxWidth: 1280, margin: "0 auto", padding: "32px 24px", minHeight: "calc(100vh - 60px)" }}>
        <div style={{ display: "grid", gridTemplateColumns: "380px 1fr", gap: 24, height: "calc(100vh - 124px)" }}>

          {/* LEFT PANEL */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

            {/* Hero text */}
            <div>
              <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 28, fontWeight: 700, lineHeight: 1.2, letterSpacing: "-0.5px" }}>
                From Conversations to{" "}
                <span style={{ background: "linear-gradient(135deg, #22d3ee, #818cf8)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
                  Actionable Intelligence
                </span>
              </h1>
              <p style={{ marginTop: 8, fontSize: 13, color: "#64748b", lineHeight: 1.6 }}>Join a meeting and let AI capture every insight.</p>
            </div>

            {/* Meeting Input Card */}
            <div style={{ background: "rgba(15,23,42,0.6)", border: "1px solid rgba(51,65,85,0.5)", borderRadius: 16, padding: 20 }} className="glow-cyan">
              <label style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: 12 }}>
                Meeting Link
              </label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  type="url"
                  value={meetingLink}
                  onChange={(e) => setMeetingLink(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleJoinMeeting()}
                  placeholder="https://meet.google.com/..."
                  className="input-field"
                  style={{ flex: 1 }}
                />
                <button className="join-btn" onClick={handleJoinMeeting} disabled={loading || !meetingLink.trim()}>
                  {loading ? <Loader size={16} style={{ animation: "spin 1s linear infinite" }} /> : <><LinkIcon size={14} /> Join</>}
                </button>
              </div>

              {error && <p style={{ marginTop: 10, fontSize: 12, color: "#f87171", padding: "8px 12px", background: "rgba(239,68,68,0.1)", borderRadius: 8, border: "1px solid rgba(239,68,68,0.2)" }}>{error}</p>}
            </div>

            {/* Action Buttons */}
            {botId && status === "live" && (
              <button className="action-btn" onClick={handleFetchTranscript} disabled={fetchingTranscript} style={{ width: "100%", justifyContent: "center" }}>
                <Mic size={14} style={{ marginRight: 6 }} />
                {fetchingTranscript ? "Fetching transcript..." : "Fetch Transcript"}
              </button>
            )}

            {status === "completed" && (
              <button className="action-btn" onClick={handleGenerateSummary} style={{ width: "100%", justifyContent: "center" }}>
                <Sparkles size={14} style={{ marginRight: 6 }} />
                Generate AI Summary
              </button>
            )}

            {/* Stats row */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div style={{ background: "rgba(15,23,42,0.6)", border: "1px solid rgba(51,65,85,0.4)", borderRadius: 12, padding: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                  <Clock size={13} color="#64748b" />
                  <span style={{ fontSize: 11, color: "#64748b", fontWeight: 500 }}>Transcript Lines</span>
                </div>
                <span style={{ fontSize: 22, fontWeight: 700, color: "#e2e8f0" }}>{transcript.length}</span>
              </div>
              <div style={{ background: "rgba(15,23,42,0.6)", border: "1px solid rgba(51,65,85,0.4)", borderRadius: 12, padding: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                  <Users size={13} color="#64748b" />
                  <span style={{ fontSize: 11, color: "#64748b", fontWeight: 500 }}>Speakers</span>
                </div>
                <span style={{ fontSize: 22, fontWeight: 700, color: "#e2e8f0" }}>
                  {new Set(transcript.map(t => t.speaker)).size || 0}
                </span>
              </div>
            </div>

            {/* Compare button */}
            <button
              onClick={handleCompareMeetings}
              style={{ background: "rgba(99,102,241,0.1)", border: "1px solid rgba(99,102,241,0.25)", color: "#818cf8", borderRadius: 10, padding: "10px 16px", cursor: "pointer", fontSize: 13, fontWeight: 500, display: "flex", alignItems: "center", gap: 6, transition: "all 0.2s" }}
            >
              <Brain size={14} />
              Compare Meetings
              <ChevronRight size={13} style={{ marginLeft: "auto" }} />
            </button>

            {comparison && (
              <div style={{ background: "rgba(99,102,241,0.05)", border: "1px solid rgba(99,102,241,0.2)", borderRadius: 12, padding: 14, fontSize: 13, color: "#c7d2fe", lineHeight: 1.7, maxHeight: 150, overflowY: "auto" }} className="scrollbar-thin">
                {comparison}
              </div>
            )}
          </div>

          {/* RIGHT PANEL — Tabs */}
          <div style={{ background: "rgba(10,15,25,0.7)", border: "1px solid rgba(51,65,85,0.5)", borderRadius: 20, display: "flex", flexDirection: "column", overflow: "hidden" }} className="glow-purple">

            {/* Tabs */}
            <div style={{ display: "flex", borderBottom: "1px solid rgba(51,65,85,0.4)", padding: "0 20px" }}>
              {[
                { key: "chat", label: "Ask AI", icon: <Sparkles size={13} /> },
                { key: "transcript", label: "Transcript", icon: <Mic size={13} /> },
                { key: "summary", label: "Summary", icon: <Brain size={13} /> },
              ].map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key as any)}
                  className={activeTab === tab.key ? "tab-active" : "tab-inactive"}
                  style={{ padding: "14px 18px", background: "none", border: "none", cursor: "pointer", fontSize: 13, fontWeight: 500, display: "flex", alignItems: "center", gap: 6, transition: "all 0.15s" }}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              ))}
            </div>

            {/* TAB: CHAT */}
            {activeTab === "chat" && (
              <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>

                {/* Messages */}
                <div className="scrollbar-thin" style={{ flex: 1, overflowY: "auto", padding: "20px 24px", display: "flex", flexDirection: "column", gap: 16 }}>

                  {chatMessages.length === 0 && (
                    <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, opacity: 0.6 }}>
                      <div style={{ width: 56, height: 56, borderRadius: "50%", background: "linear-gradient(135deg, rgba(8,145,178,0.2), rgba(99,102,241,0.2))", border: "1px solid rgba(34,211,238,0.2)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Brain size={24} color="#22d3ee" />
                      </div>
                      <div style={{ textAlign: "center" }}>
                        <p style={{ fontSize: 15, fontWeight: 600, color: "#e2e8f0", marginBottom: 6 }}>Ask anything about your meeting</p>
                        <p style={{ fontSize: 13, color: "#475569" }}>Join a meeting first, then ask AI questions about what was discussed.</p>
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", maxWidth: 400 }}>
                        {["What were the key decisions?", "Who spoke the most?", "Summarize action items", "What was the main topic?"].map(s => (
                          <button key={s} className="suggestion-chip" onClick={() => setAskQuery(s)}>{s}</button>
                        ))}
                      </div>
                    </div>
                  )}

                  {chatMessages.map((msg, i) => (
                    <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-end", flexDirection: msg.role === "user" ? "row-reverse" : "row" }}>
                      {msg.role === "ai" && (
                        <div className="ai-orb">
                          <Sparkles size={14} color="white" />
                        </div>
                      )}
                      <div>
                        <div className={msg.role === "user" ? "chat-bubble-user" : "chat-bubble-ai"} style={{ padding: "12px 16px", maxWidth: 480 }}>
                          <p style={{ fontSize: 14, lineHeight: 1.65, color: "#e2e8f0" }}>{msg.text}</p>
                        </div>
                        <p style={{ fontSize: 11, color: "#475569", marginTop: 4, textAlign: msg.role === "user" ? "right" : "left" }}>{msg.timestamp}</p>
                      </div>
                    </div>
                  ))}

                  {isTyping && (
                    <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
                      <div className="ai-orb"><Sparkles size={14} color="white" /></div>
                      <div className="chat-bubble-ai" style={{ padding: "14px 18px" }}>
                        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                          <div className="typing-dot" />
                          <div className="typing-dot" />
                          <div className="typing-dot" />
                        </div>
                      </div>
                    </div>
                  )}

                  <div ref={chatEndRef} />
                </div>

                {/* Input */}
                <div style={{ padding: "16px 20px", borderTop: "1px solid rgba(51,65,85,0.4)", background: "rgba(8,12,20,0.5)" }}>
                  {chatMessages.length > 0 && (
                    <div style={{ display: "flex", gap: 8, marginBottom: 10, overflowX: "auto", paddingBottom: 4 }} className="scrollbar-thin">
                      {["Key decisions?", "Action items?", "Next steps?", "Who was there?"].map(s => (
                        <button key={s} className="suggestion-chip" onClick={() => setAskQuery(s)} style={{ flexShrink: 0 }}>{s}</button>
                      ))}
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
                    <textarea
                      value={askQuery}
                      onChange={(e) => setAskQuery(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleAskAI(); } }}
                      placeholder="Ask about the meeting... (Enter to send)"
                      className="input-field scrollbar-thin"
                      rows={2}
                      style={{ resize: "none", flex: 1, borderRadius: 14, padding: "12px 16px", lineHeight: 1.5 }}
                    />
                    <button className="send-btn" onClick={handleAskAI} disabled={!askQuery.trim() || isTyping} style={{ width: 44, height: 44, flexShrink: 0 }}>
                      <Send size={16} color="white" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: TRANSCRIPT */}
            {activeTab === "transcript" && (
              <div className="scrollbar-thin" style={{ flex: 1, overflowY: "auto", padding: 20 }}>
                {transcript.length === 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 12, opacity: 0.5 }}>
                    <Mic size={32} color="#475569" />
                    <p style={{ color: "#475569", fontSize: 14 }}>No transcript yet. Join a meeting to get started.</p>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {transcript.map((line, idx) => (
                      <div key={idx} className="transcript-item" style={{ padding: "12px 16px", borderRadius: 12, border: "1px solid rgba(51,65,85,0.4)", transition: "background 0.15s" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                          <span style={{ fontSize: 12, fontWeight: 600, color: "#22d3ee" }}>{line.speaker}</span>
                          <span style={{ fontSize: 11, color: "#475569" }}>{line.timestamp}</span>
                        </div>
                        <p style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.6 }}>{line.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB: SUMMARY */}
            {activeTab === "summary" && (
              <div className="scrollbar-thin" style={{ flex: 1, overflowY: "auto", padding: 24 }}>
                {!summary ? (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 12, opacity: 0.5 }}>
                    <Brain size={32} color="#475569" />
                    <p style={{ color: "#475569", fontSize: 14 }}>No summary yet. Fetch transcript and generate summary.</p>
                  </div>
                ) : (
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
                      <div style={{ width: 32, height: 32, borderRadius: 10, background: "linear-gradient(135deg, rgba(34,211,238,0.2), rgba(99,102,241,0.2))", border: "1px solid rgba(34,211,238,0.3)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Sparkles size={14} color="#22d3ee" />
                      </div>
                      <h2 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0" }}>AI Summary</h2>
                    </div>
                    <div style={{ fontSize: 14, color: "#cbd5e1", lineHeight: 1.85, whiteSpace: "pre-wrap", background: "rgba(15,23,42,0.5)", borderRadius: 14, padding: 20, border: "1px solid rgba(51,65,85,0.4)" }}>
                      {summary}
                    </div>
                  </div>
                )}
              </div>
            )}

          </div>
        </div>
      </main>
    </div>
  );
}