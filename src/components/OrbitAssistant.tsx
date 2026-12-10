import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Mic,
  MicOff,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
  AlertCircle,
} from 'lucide-react';
import type {
  AssistantMessage,
  DatasetId,
  ExoplanetRecord,
  PredictionResult,
  WorkspaceScreen,
} from '../types';

interface OrbitAssistantProps {
  currentScreen: WorkspaceScreen;
  activeDataset: DatasetId;
  activeRecord: ExoplanetRecord | null;
  latestPrediction: PredictionResult | null;
  caseNotes: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const OrbitAssistant: React.FC<OrbitAssistantProps> = ({
  currentScreen,
  activeDataset,
  activeRecord,
  latestPrediction,
  caseNotes,
}) => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hello! I am Orbit Assistant. Ask me about exoplanet transit physics, Kepler DR24/DR25, TESS TOIs, model metrics, or the signal currently open in your workspace.',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, sending]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  const stopSpeaking = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  };

  const toggleSpeak = (msg: AssistantMessage) => {
    if (!('speechSynthesis' in window)) {
      setVoiceError('Read-aloud speech synthesis is not supported in this browser.');
      return;
    }
    if (speakingId === msg.id) {
      stopSpeaking();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(msg.content);
    utter.rate = 1.02;
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  const toggleMicrophone = () => {
    setVoiceError(null);
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError('Voice microphone input is not supported in this browser.');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = 'en-US';
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript ?? '';
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = (ev) => {
        setVoiceError(`Microphone error: ${ev.error}`);
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
        inputRef.current?.focus();
      };
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setVoiceError('Unable to access microphone.');
      setListening(false);
    }
  };

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    setVoiceError(null);

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory
            .filter((m) => m.id !== 'welcome' && !m.error)
            .map((m) => ({ role: m.role, content: m.content })),
          context: {
            currentScreen,
            activeDataset,
            activeRecord: activeRecord
              ? {
                  uid: activeRecord.uid,
                  signalId: activeRecord.signalId,
                  mission: activeRecord.mission,
                  datasetRelease: activeRecord.datasetRelease,
                  nativeDisposition: activeRecord.nativeDisposition,
                  nativeDispositionLabel: activeRecord.nativeDispositionLabel,
                  periodDays: activeRecord.periodDays,
                  durationHours: activeRecord.durationHours,
                  depthPpm: activeRecord.depthPpm,
                  planetRadiusRe: activeRecord.planetRadiusRe,
                  stellarTeffK: activeRecord.stellarTeffK,
                  keplerName: activeRecord.keplerName,
                }
              : null,
            latestPrediction:
              latestPrediction && activeRecord && latestPrediction.uid === activeRecord.uid
                ? {
                    modelName: latestPrediction.modelName,
                    predictedClass: latestPrediction.predictedClass,
                    probabilityCandidate: latestPrediction.probabilityCandidate,
                    validationStatus: latestPrediction.validationStatus,
                    explanationSummary: latestPrediction.explanationSummary,
                  }
                : null,
            caseNotes: caseNotes || null,
          },
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || `Request failed (${res.status})`);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: json.reply,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach Orbit Assistant backend.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: message,
          timestamp: new Date().toISOString(),
          error: true,
        },
      ]);
    } finally {
      setSending(false);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const clearConversation = () => {
    stopSpeaking();
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content:
          'Conversation cleared. Ask any question about exoplanets, Kepler/TESS datasets, model performance, or your active signal.',
        timestamp: new Date().toISOString(),
      },
    ]);
    inputRef.current?.focus();
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          aria-label="Open Orbit Assistant"
          className="btn-glow inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm"
        >
          <Bot className="w-5 h-5" />
          <span>Orbit Assistant</span>
        </button>
      ) : (
        <div className="w-[min(94vw,410px)] h-[min(80vh,580px)] bg-[#0A1020]/80 backdrop-blur-2xl border border-cyan-400/30 rounded-2xl shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.12)] flex flex-col overflow-hidden screen-enter">
          <div className="px-4 py-3 border-b border-slate-400/15 bg-[#060A15]/75 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-cyan-400/15 border border-cyan-400/40 flex items-center justify-center shrink-0 shadow-[0_0_14px_-2px_rgba(34,211,238,0.35)]">
                <Bot className="w-4 h-4 text-cyan-300" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-white truncate">Orbit Assistant</div>
                <div className="text-[11px] font-mono text-slate-400 truncate">
                  {activeRecord ? `Context: ${activeRecord.signalId}` : `Screen: ${currentScreen}`}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={clearConversation}
                title="Clear conversation"
                aria-label="Clear conversation"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-400/15 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  stopSpeaking();
                  setOpen(false);
                }}
                aria-label="Close Orbit Assistant"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-400/15 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap transition-colors ${
                    msg.role === 'user'
                      ? 'bg-cyan-400 text-slate-950 font-medium shadow-[0_4px_16px_-4px_rgba(34,211,238,0.45)]'
                      : msg.error
                      ? 'bg-rose-950/50 backdrop-blur-md border border-rose-400/40 text-rose-200'
                      : 'glass-inset text-slate-200'
                  }`}
                >
                  {msg.error && <AlertCircle className="w-3.5 h-3.5 text-rose-400 inline mr-1.5" />}
                  {msg.content}
                </div>

                {msg.role === 'assistant' && !msg.error && (
                  <button
                    onClick={() => toggleSpeak(msg)}
                    className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-cyan-300 px-1 transition-colors"
                  >
                    {speakingId === msg.id ? (
                      <>
                        <VolumeX className="w-3 h-3" /> Stop Audio
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3 h-3" /> Read Aloud
                      </>
                    )}
                  </button>
                )}
              </div>
            ))}

            {sending && (
              <div className="flex items-start">
                <div className="glass-inset glass-shimmer rounded-xl px-3.5 py-2.5 text-xs font-mono text-cyan-300 flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full border-2 border-cyan-400 border-t-transparent orbital-spinner" />
                  <span>Analyzing astronomical context…</span>
                </div>
              </div>
            )}
          </div>

          {voiceError && (
            <div className="px-4 py-1.5 bg-amber-950/50 border-t border-amber-400/30 text-[11px] text-amber-200">
              {voiceError}
            </div>
          )}

          <div className="p-3 border-t border-slate-400/15 bg-[#060A15]/75 flex items-end gap-2">
            <button
              type="button"
              onClick={toggleMicrophone}
              title={listening ? 'Stop voice input' : 'Voice microphone input'}
              aria-label={listening ? 'Stop voice input' : 'Start voice input'}
              className={`p-2.5 rounded-lg border transition-all shrink-0 ${
                listening
                  ? 'bg-rose-500/20 border-rose-400 text-rose-300 shadow-[0_0_14px_-2px_rgba(244,63,94,0.45)]'
                  : 'btn-glass text-slate-300 hover:text-white'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <textarea
              ref={inputRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about this signal, DR24/DR25, or AI metrics… (Enter to send)"
              className="flex-1 bg-[#0B1122]/80 border border-slate-400/20 focus:border-cyan-400/70 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none resize-none transition-colors"
            />

            <button
              type="button"
              onClick={handleSend}
              disabled={!input.trim() || sending}
              aria-label="Send message"
              className="btn-glow p-2.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 disabled:opacity-40 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
