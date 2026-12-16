'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  CheckCircle2,
  Compass,
  Maximize2,
  MessageSquare,
  Minimize2,
  RotateCcw,
  X,
} from 'lucide-react';
import { MiloMascot, type MiloCharacterState } from './MiloMascot';
import { MayaDatePicker } from './MayaDatePicker';
import { getAttribution } from '../utils/attribution';
import { getVisitorId } from '../utils/visitorId';

interface TierHotelItem {
  destination: string;
  nights: number;
  hotelId?: string;
  hotelName: string;
  roomCategoryName: string;
  mealPlan: string;
}

interface TierQuote {
  tierKey: string;
  tierLabel: string;
  subtitle: string;
  recommended?: boolean;
  estimatedPackagePriceInr: number;
  pricePerPersonInr: number;
  hotels: TierHotelItem[];
  tariffNote?: string | null;
}

interface DayPlanItem {
  dayNumber: number;
  title: string;
  route: string;
  overnightStay: string;
  sightseeing?: string[];
}

interface TripRequirements {
  destination: string;
  stops: string[];
  departureCity: string | null;
  travelStartDate: string | null;
  travelEndDate: string | null;
  nights: number | null;
  adults: number;
  children: number;
  roomsRequired: number;
  hotelTierPreference: string;
  fullName: string | null;
  mobile: string | null;
  email: string | null;
  specialNotes: string | null;
  flowStage?: string;
  [key: string]: unknown;
}

interface ChatMessage {
  id: string;
  sender: 'BOT' | 'VISITOR';
  text: string;
  displayedText: string;
  isStreaming?: boolean;
  tiers?: TierQuote[];
  dayPlans?: DayPlanItem[];
  enquiryCode?: string;
  quotationCode?: string | null;
  routeSummary?: string;
  disclaimer?: string;
  whatsappUrl?: string;
}

const DEFAULT_REQUIREMENTS: TripRequirements = {
  destination: 'Kerala',
  stops: [],
  departureCity: null,
  travelStartDate: null,
  travelEndDate: null,
  nights: null,
  adults: 2,
  children: 0,
  roomsRequired: 1,
  hotelTierPreference: 'Deluxe',
  fullName: null,
  mobile: null,
  email: null,
  specialNotes: null,
  flowStage: 'WELCOME_LANGUAGE',
};

const WELCOME_TEXT =
  'Namaskaram! Welcome to MyHappyJourney. I’m Maya, your Kerala holiday assistant.\n\nWhich language would you prefer?';

const INITIAL_PROMPTS = [
  'English',
  'हिन्दी (Hindi)',
  'मराठी (Marathi)',
];

function FormattedMessageText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 pr-1 text-[13.5px] leading-[1.6] text-[#1E293B]">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-0.5" aria-hidden="true" />;
        }
        if (trimmed.startsWith('• ') || trimmed.startsWith('- ')) {
          const content = trimmed.slice(2).trim();
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span
                className="mt-[7px] w-1.5 h-1.5 rounded-full bg-[#0066D6] shrink-0"
                aria-hidden="true"
              />
              <span className="flex-1 text-[#1E293B]">{content}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="m-0">
            {line}
          </p>
        );
      })}
    </div>
  );
}

function createSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `mhj_milo_${crypto.randomUUID()}`;
  }
  return `mhj_milo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function MhjChatbotWidget() {
  const [mounted, setMounted] = useState(false);
  const [assistantAvailable, setAssistantAvailable] = useState(true);
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<'CHAT' | 'TRIP'>('CHAT');

  const [miloState, setMiloState] = useState<MiloCharacterState>('IDLE');
  const [sessionToken, setSessionToken] = useState<string>(() => createSessionId());
  const [requirements, setRequirements] = useState<TripRequirements>(DEFAULT_REQUIREMENTS);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'milo-welcome',
      sender: 'BOT',
      text: WELCOME_TEXT,
      displayedText: WELCOME_TEXT,
    },
  ]);

  const [quickReplies, setQuickReplies] = useState<string[]>(INITIAL_PROMPTS);
  const [inputText, setInputText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const streamTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const trackedLeadRef = useRef(false);
  const autoOpenFiredRef = useRef(false);
  const flushedAbandonedRef = useRef(false);
  const sessionTokenRef = useRef(sessionToken);
  const requirementsRef = useRef(requirements);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    sessionTokenRef.current = sessionToken;
    requirementsRef.current = requirements;
  }, [sessionToken, requirements]);

  const flushAbandonedLead = useCallback((useBeacon = false) => {
    if (trackedLeadRef.current || flushedAbandonedRef.current) return;
    const req = requirementsRef.current;
    const digits = (req.mobile || '').replace(/\D/g, '');
    if (!req.fullName || req.fullName.trim().length < 2 || digits.length < 10) return;
    if (req.flowStage === 'COMPLETED') return;

    flushedAbandonedRef.current = true;
    const payload = JSON.stringify({
      action: 'FLUSH_ABANDONED',
      destination: req.destination || 'Kerala',
      sessionToken: sessionTokenRef.current,
      requirements: req,
      attribution: getAttribution(),
    });

    if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon('/api/holiday-assistant', blob);
      return;
    }

    fetch('/api/holiday-assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {
      // Ignore background flush errors
    });
  }, []);

  const clearAsyncTimers = useCallback(() => {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (stateResetTimerRef.current) clearTimeout(stateResetTimerRef.current);
    if (streamTimerRef.current) clearInterval(streamTimerRef.current);
    typingTimerRef.current = null;
    stateResetTimerRef.current = null;
    streamTimerRef.current = null;
  }, []);

  const abortActiveRequest = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    clearAsyncTimers();
  }, [clearAsyncTimers]);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== 'undefined') {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      setPrefersReducedMotion(mq.matches);
    }

    let cancelled = false;
    fetch('/api/holiday-assistant')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d && typeof d.enabled === 'boolean') {
          setAssistantAvailable(d.enabled);
        }
      })
      .catch(() => {
        // Keep widget usable with local fallback if health check is transiently unreachable
      });

    const handlePageExit = () => flushAbandonedLead(true);
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flushAbandonedLead(true);
    };
    window.addEventListener('pagehide', handlePageExit);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.removeEventListener('pagehide', handlePageExit);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (idleFlushTimerRef.current) clearTimeout(idleFlushTimerRef.current);
      abortActiveRequest();
    };
  }, [abortActiveRequest, flushAbandonedLead]);

  useEffect(() => {
    if (idleFlushTimerRef.current) {
      clearTimeout(idleFlushTimerRef.current);
      idleFlushTimerRef.current = null;
    }
    const digits = (requirements.mobile || '').replace(/\D/g, '');
    if (
      !trackedLeadRef.current &&
      !flushedAbandonedRef.current &&
      requirements.fullName &&
      digits.length >= 10 &&
      requirements.flowStage !== 'COMPLETED'
    ) {
      idleFlushTimerRef.current = setTimeout(() => {
        flushAbandonedLead(false);
      }, 120000);
    }
  }, [requirements, messages.length, inputText, flushAbandonedLead]);

  const focusInputSafely = useCallback(() => {
    if (typeof document === 'undefined') return;
    const active = document.activeElement as HTMLElement | null;
    if (
      active &&
      active !== inputRef.current &&
      (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable)
    ) {
      return;
    }
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!mounted || !assistantAvailable || autoOpenFiredRef.current) return;

    autoOpenTimerRef.current = setTimeout(() => {
      autoOpenTimerRef.current = null;
      if (autoOpenFiredRef.current) return;
      autoOpenFiredRef.current = true;
      setOpen(true);
      setActiveTab('CHAT');
      setMiloState('CHAT_OPEN');
      if (stateResetTimerRef.current) clearTimeout(stateResetTimerRef.current);
      stateResetTimerRef.current = setTimeout(() => {
        setMiloState((curr) => (curr === 'CHAT_OPEN' ? 'IDLE' : curr));
      }, 1600);
      setTimeout(() => focusInputSafely(), 220);
    }, 2500);

    return () => {
      if (autoOpenTimerRef.current) {
        clearTimeout(autoOpenTimerRef.current);
        autoOpenTimerRef.current = null;
      }
    };
  }, [mounted, assistantAvailable, focusInputSafely]);

  useEffect(() => {
    if (!open || activeTab !== 'CHAT' || miloState === 'THINKING' || miloState === 'RESPONDING') return;
    const timer = setTimeout(() => {
      focusInputSafely();
    }, 60);
    return () => clearTimeout(timer);
  }, [open, activeTab, miloState, focusInputSafely]);

  useEffect(() => {
    if (!open || activeTab !== 'CHAT' || typeof window === 'undefined') return;
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      if (e.key.length !== 1 && e.key !== 'Backspace') return;
      const active = document.activeElement as HTMLElement | null;
      if (active === inputRef.current) return;
      if (
        active &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable)
      ) {
        return;
      }
      inputRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [open, activeTab]);

  useEffect(() => {
    if (open && activeTab === 'CHAT') {
      threadEndRef.current?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  }, [messages, miloState, open, activeTab, prefersReducedMotion]);

  const handleToggleOpen = () => {
    autoOpenFiredRef.current = true;
    if (autoOpenTimerRef.current) {
      clearTimeout(autoOpenTimerRef.current);
      autoOpenTimerRef.current = null;
    }
    if (open) {
      flushAbandonedLead(false);
      // Closing cancels any stuck/pending request and restores calm IDLE state
      abortActiveRequest();
      setOpen(false);
      setMiloState('IDLE');
    } else {
      setOpen(true);
      setActiveTab('CHAT');
      setMiloState('CHAT_OPEN');
      clearAsyncTimers();
      stateResetTimerRef.current = setTimeout(() => {
        setMiloState((curr) => (curr === 'CHAT_OPEN' ? 'IDLE' : curr));
      }, 1600);
      setTimeout(() => inputRef.current?.focus(), 220);
    }
  };

  const handleResetChat = () => {
    flushAbandonedLead(false);
    abortActiveRequest();
    trackedLeadRef.current = false;
    flushedAbandonedRef.current = false;
    setSessionToken(createSessionId());
    setRequirements(DEFAULT_REQUIREMENTS);
    setErrorMsg(null);
    setLastFailedMessage(null);
    setQuickReplies(INITIAL_PROMPTS);
    setActiveTab('CHAT');
    setMiloState('CHAT_OPEN');
    setMessages([
      {
        id: `milo-welcome-${Date.now()}`,
        sender: 'BOT',
        text: WELCOME_TEXT,
        displayedText: WELCOME_TEXT,
      },
    ]);
    stateResetTimerRef.current = setTimeout(() => {
      setMiloState((curr) => (curr === 'CHAT_OPEN' ? 'IDLE' : curr));
    }, 1500);
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  const handleInputChange = (value: string) => {
    setInputText(value);
    if (miloState === 'THINKING' || miloState === 'RESPONDING') return;

    if (value.trim().length > 0) {
      setMiloState('USER_TYPING');
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        setMiloState((curr) => (curr === 'USER_TYPING' ? 'IDLE' : curr));
      }, 1500);
    } else {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      setMiloState('IDLE');
    }
  };

  const fireLeadConversionTracking = (ev?: {
    currency?: string;
    value?: number;
    enquiryCode?: string;
    quotationCode?: string | null;
  }) => {
    if (trackedLeadRef.current) return;
    trackedLeadRef.current = true;
    try {
      if (typeof (window as unknown as { fbq?: (...args: unknown[]) => void }).fbq === 'function') {
        (window as unknown as { fbq: (...args: unknown[]) => void }).fbq('track', 'Lead', {
          currency: ev?.currency || 'INR',
          value: ev?.value || 0,
          content_name: 'Maya Holiday Quote',
        });
      }
      const dl = (window as unknown as { dataLayer?: unknown[] }).dataLayer;
      if (Array.isArray(dl)) {
        dl.push({
          event: 'generate_lead',
          lead_source: 'milo_assistant',
          currency: ev?.currency || 'INR',
          value: ev?.value || 0,
          enquiry_code: ev?.enquiryCode || '',
          quotation_code: ev?.quotationCode || '',
        });
      }
    } catch {
      // Never impact visitor UX on analytics
    }
  };

  const streamBotResponse = (
    botMsgId: string,
    fullText: string,
    nextStateAfterStream: MiloCharacterState,
  ) => {
    if (prefersReducedMotion || fullText.length <= 24) {
      setMessages((prev) =>
        prev.map((m) => (m.id === botMsgId ? { ...m, displayedText: fullText, isStreaming: false } : m)),
      );
      setMiloState(nextStateAfterStream);
      if (nextStateAfterStream === 'SUCCESS') {
        stateResetTimerRef.current = setTimeout(() => {
          setMiloState((curr) => (curr === 'SUCCESS' ? 'IDLE' : curr));
        }, 2800);
      }
      return;
    }

    const words = fullText.split(/(\s+)/);
    let idx = 0;
    const chunkSize = Math.max(1, Math.ceil(words.length / 28));

    streamTimerRef.current = setInterval(() => {
      idx += chunkSize;
      const done = idx >= words.length;
      const partial = done ? fullText : words.slice(0, idx).join('');

      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId ? { ...m, displayedText: partial, isStreaming: !done } : m,
        ),
      );

      if (done) {
        if (streamTimerRef.current) clearInterval(streamTimerRef.current);
        streamTimerRef.current = null;
        setMiloState(nextStateAfterStream);
        if (nextStateAfterStream === 'SUCCESS') {
          stateResetTimerRef.current = setTimeout(() => {
            setMiloState((curr) => (curr === 'SUCCESS' ? 'IDLE' : curr));
          }, 2800);
        }
      }
    }, 28);
  };

  const sendMessage = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || miloState === 'THINKING' || miloState === 'RESPONDING') return;

    abortActiveRequest();
    setInputText('');
    setErrorMsg(null);
    setLastFailedMessage(null);
    setActiveTab('CHAT');

    const visitorMsg: ChatMessage = {
      id: `v-${Date.now()}`,
      sender: 'VISITOR',
      text: clean,
      displayedText: clean,
    };

    const nextHistory = [...messages, visitorMsg].slice(-10).map((m) => ({
      sender: m.sender,
      text: m.text,
    }));

    setMessages((prev) => [...prev, visitorMsg]);
    setMiloState('THINKING');

    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), 35000);

    try {
      const attr = getAttribution();
      const visitorId = getVisitorId();

      const res = await fetch('/api/holiday-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          destination: requirements.destination || 'Kerala',
          sessionToken,
          message: clean,
          history: nextHistory,
          requirements,
          attribution: {
            ...attr,
            visitorId,
            landingPageUrl: typeof window !== 'undefined' ? window.location.href : attr.landing_page,
            referrer: typeof document !== 'undefined' ? document.referrer : attr.referrer,
          },
        }),
      });

      clearTimeout(timeoutId);
      if (abortRef.current !== controller) return;

      const data = await res.json().catch(() => null);
      if (!res.ok || !data || data.ok === false) {
        throw new Error(
          data?.error || 'Maya is having a quick hiccup. Please tap Retry in a moment.',
        );
      }

      if (data.sessionToken) setSessionToken(data.sessionToken);
      if (data.requirements) setRequirements(data.requirements);
      const rawChips: string[] = Array.isArray(data.suggestedQuickReplies)
        ? data.suggestedQuickReplies
        : [];
      setQuickReplies(
        rawChips.filter((c) => !/check\s+whatsapp\s+link|whatsapp\s+link/i.test(c.trim())),
      );

      const rawReply =
        typeof data.replyText === 'string' && data.replyText.trim()
          ? data.replyText.trim()
          : 'Here are the holiday details I put together for you.';
      const extractedWaMatch = rawReply.match(/https?:\/\/wa\.me\/[^\s)\]]+/i);
      const extractedWaUrl = extractedWaMatch ? extractedWaMatch[0].replace(/[.,!?;:]+$/, '') : '';
      const fullReply =
        rawReply
          .replace(
            /\s*(?:You can also reach out|You can reach us|Reach out|Check updates|Or connect|Tap here|Click below)[^.!?\n]*\bvia\s+https?:\/\/wa\.me\/\S*[.!?\s]*/gi,
            ' ',
          )
          .replace(/https?:\/\/wa\.me\/\S*[.,!?]?/gi, '')
          .replace(/[ \t]{2,}/g, ' ')
          .replace(/\n{3,}/g, '\n\n')
          .trim() || rawReply;

      const resolvedWhatsappUrl =
        (typeof data.whatsappUrl === 'string' && data.whatsappUrl) || extractedWaUrl || '';

      const hasQuoteResult = Array.isArray(data.tiers) && data.tiers.length > 0;
      const hasDayPlans = Array.isArray(data.itinerary?.dayPlans) && data.itinerary.dayPlans.length > 0;
      const botId = `b-${Date.now()}`;

      const botMsg: ChatMessage = {
        id: botId,
        sender: 'BOT',
        text: fullReply,
        displayedText: prefersReducedMotion ? fullReply : '',
        isStreaming: !prefersReducedMotion,
        ...(hasDayPlans
          ? {
              dayPlans: data.itinerary.dayPlans as DayPlanItem[],
              routeSummary: data.itinerary?.routeSummary,
            }
          : {}),
        ...(resolvedWhatsappUrl ? { whatsappUrl: resolvedWhatsappUrl } : {}),
        ...(hasQuoteResult
          ? {
              tiers: data.tiers as TierQuote[],
              enquiryCode: data.enquiryCode,
              quotationCode: data.quotationCode,
              routeSummary: data.itinerary?.routeSummary,
              disclaimer: data.disclaimer,
            }
          : {}),
      };

      const isLeadCompleted = Boolean(
        hasQuoteResult || data.readyForQuote || data.trackingEvent || data.enquiryCode,
      );
      setMessages((prev) => [...prev, botMsg]);
      setMiloState('RESPONDING');
      streamBotResponse(botId, fullReply, isLeadCompleted ? 'SUCCESS' : 'IDLE');

      if (isLeadCompleted) {
        fireLeadConversionTracking(data.trackingEvent);
      }
    } catch (err) {
      clearTimeout(timeoutId);
      if (controller.signal.aborted && !open) {
        return;
      }
      const msgText =
        err instanceof Error && err.name === 'AbortError'
          ? 'The connection timed out before Maya could respond. Please tap Retry.'
          : err instanceof Error
            ? err.message
            : 'Maya had trouble reaching our travel desk. Please tap Retry.';
      setErrorMsg(msgText);
      setLastFailedMessage(clean);
      setMiloState('ERROR');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  };

  if (!mounted || !assistantAvailable) return null;

  const isThinking = miloState === 'THINKING';
  const isBusy = miloState === 'THINKING' || miloState === 'RESPONDING';
  const hasCollectedTrip = Boolean(
    requirements.stops.length > 0 ||
      requirements.travelStartDate ||
      requirements.nights ||
      requirements.fullName,
  );

  const statusLine =
    miloState === 'THINKING'
      ? 'Checking curated options...'
      : miloState === 'RESPONDING'
        ? 'Writing your plan...'
        : miloState === 'USER_TYPING'
          ? 'Listening...'
          : miloState === 'SUCCESS'
            ? 'Plan ready · 24/7 Online'
            : '24/7 Online · My Happy Journey';

  let lastBotIndex = -1;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].sender === 'BOT') {
      lastBotIndex = i;
      break;
    }
  }
  const showActiveBottomMilo = isThinking || miloState === 'USER_TYPING';

  return (
    <div className="mhj-assistant-shell fixed bottom-[78px] md:bottom-6 right-3 sm:right-6 z-[9990] flex flex-col items-end font-sans">
      {/* Main Interactive Chat Window */}
      {open && (
        <div
          role="dialog"
          aria-label="Maya — Personal Holiday Planning Assistant"
          className={`mb-3 flex flex-col bg-white rounded-[24px] shadow-[0_24px_64px_rgba(6,28,74,0.24)] border border-slate-200/80 overflow-hidden transition-all duration-300 ease-out origin-bottom-right ${
            expanded
              ? 'w-[465px] max-w-[calc(100vw-24px)] h-[650px] max-h-[calc(100dvh-110px)]'
              : 'w-[385px] max-w-[calc(100vw-24px)] h-[570px] max-h-[calc(100dvh-110px)]'
          }`}
          style={{ animation: prefersReducedMotion ? 'none' : 'mhjCardReveal 240ms cubic-bezier(0.22,1,0.36,1)' }}
        >
          {/* Clean Curved Deep Royal Blue Header (Static Brand Crest; Live Animation Sits in Chat) */}
          <div
            className="relative px-4 pt-3.5 pb-7 text-white shrink-0 select-none"
            style={{
              background: 'linear-gradient(135deg, #00449E 0%, #005AC8 52%, #0A74EC 100%)',
            }}
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="shrink-0">
                  <MiloMascot
                    state={miloState}
                    size={44}
                    paused={!open}
                    variant="header"
                  />
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[15.5px] tracking-tight text-white leading-none">
                      Maya
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 backdrop-blur-xs px-2 py-0.5 text-[10px] font-semibold text-white">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          miloState === 'ERROR'
                            ? 'bg-amber-400'
                            : miloState === 'THINKING' || miloState === 'USER_TYPING'
                              ? 'bg-sky-300 animate-pulse'
                              : 'bg-[#22C55E]'
                        }`}
                      />
                      {statusLine}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-blue-100/95 line-clamp-2">
                    Your personal holiday planning assistant by My Happy Journey.
                  </p>
                </div>
              </div>

              {/* Top-Right Header Controls: Expand + Cancel/Close */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  aria-label={expanded ? 'Compact chat window' : 'Expand chat window'}
                  title={expanded ? 'Compact view' : 'Expand view'}
                  className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white/15 text-white hover:bg-white/25 transition-colors active:scale-95 cursor-pointer border-0"
                >
                  {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                </button>
                <button
                  type="button"
                  onClick={handleToggleOpen}
                  aria-label="Close Maya chat"
                  title="Close"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white text-[#0052B4] hover:bg-blue-50 shadow-sm transition-transform active:scale-95 cursor-pointer border-0"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
          </div>

          {/* Rounded White Sheet Overlapping Header */}
          <div className="relative -mt-4 rounded-t-[20px] bg-white flex-1 flex flex-col overflow-hidden z-10">
            {activeTab === 'CHAT' ? (
              <>
                {/* Message Thread */}
                <div
                  onClick={(e) => {
                    const target = e.target as HTMLElement | null;
                    if (target?.closest('button, a, input, textarea, select')) return;
                    if (typeof window !== 'undefined' && window.getSelection()?.toString()) return;
                    inputRef.current?.focus({ preventScroll: true });
                  }}
                  className="flex-1 overflow-y-auto px-4 pt-4 pb-2 space-y-3.5 bg-white"
                >
                  {messages.map((msg, msgIdx) =>
                    msg.sender === 'BOT' ? (
                      <div
                        key={msg.id}
                        className="flex items-start gap-2.5 animate-[mhjFadeUp_220ms_ease-out]"
                      >
                        <div className="shrink-0 mt-0.5">
                          {msgIdx === lastBotIndex && !showActiveBottomMilo ? (
                            <div className="w-11 h-11 rounded-2xl bg-blue-50/80 border border-blue-100 flex items-center justify-center shadow-2xs">
                              <MiloMascot
                                state={
                                  msg.isStreaming
                                    ? 'RESPONDING'
                                    : miloState === 'SUCCESS'
                                      ? 'SUCCESS'
                                      : miloState === 'ERROR'
                                        ? 'ERROR'
                                        : miloState === 'CHAT_OPEN'
                                          ? 'CHAT_OPEN'
                                          : 'IDLE'
                                }
                                size={42}
                                paused={!open}
                                variant="header"
                              />
                            </div>
                          ) : (
                            <div className="w-7 h-7 rounded-xl bg-slate-100 border border-slate-200/80 flex items-center justify-center overflow-hidden mt-0.5">
                              <img
                                src={msgIdx === 0 ? '/brand/maya-mascot.jpg' : '/brand/maya-conversing.jpg'}
                                alt="Maya"
                                width={28}
                                height={28}
                                className="w-full h-full object-cover object-center"
                              />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col items-start gap-2.5">
                          {msg.isStreaming ? (
                            <div className="text-[13.5px] leading-[1.6] text-[#1E293B] whitespace-pre-wrap pr-1">
                              {msg.displayedText}
                              <span className="inline-block w-1.5 h-3.5 ml-0.5 bg-[#0066D6] rounded-xs align-middle animate-pulse" />
                            </div>
                          ) : (
                            <FormattedMessageText text={msg.displayedText} />
                          )}

                          {/* Day-by-Day Itinerary Preview */}
                          {!msg.isStreaming && msg.dayPlans && msg.dayPlans.length > 0 && (
                            <div className="w-full rounded-2xl bg-slate-50/90 border border-slate-200/80 p-3 space-y-2">
                              {msg.routeSummary && (
                                <div className="text-[11.5px] font-semibold text-[#00449E]">
                                  {msg.routeSummary}
                                </div>
                              )}
                              <div className="space-y-1.5">
                                {msg.dayPlans.map((dp) => (
                                  <div
                                    key={dp.dayNumber}
                                    className="text-[11px] leading-snug text-slate-700 border-l-2 border-[#0066D6]/50 pl-2"
                                  >
                                    <span className="font-bold text-slate-900">Day {dp.dayNumber}:</span>{' '}
                                    <span className="font-medium">{dp.title}</span>
                                    {dp.route ? <span className="text-slate-500"> ({dp.route})</span> : null}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {!msg.isStreaming && msg.whatsappUrl && (
                            <a
                              href={msg.whatsappUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white px-4 py-2 text-[12px] font-semibold shadow-xs transition-colors no-underline"
                            >
                              <MessageSquare size={14} />
                              <span>Chat with MyHappyJourney on WhatsApp</span>
                            </a>
                          )}
                        </div>
                      </div>
                    ) : (
                      /* Floating Elevated White Pill Card for Visitor Messages (Reference Style) */
                      <div key={msg.id} className="flex justify-end animate-[mhjFadeUp_200ms_ease-out]">
                        <div className="max-w-[85%] rounded-2xl bg-white border border-slate-100 shadow-[0_8px_24px_rgba(15,23,42,0.08)] px-4 py-2.5 text-[13.5px] font-medium text-[#0F172A] leading-relaxed">
                          {msg.displayedText}
                        </div>
                      </div>
                    ),
                  )}

                  {/* In-Chat Listening Pose + Sound Wave While Visitor Types */}
                  {!isThinking && miloState === 'USER_TYPING' && (
                    <div
                      className="flex items-center gap-2.5 animate-[mhjFadeUp_180ms_ease-out]"
                      aria-live="polite"
                    >
                      <div className="w-11 h-11 rounded-2xl bg-blue-50/90 border border-blue-100 flex items-center justify-center shadow-2xs shrink-0">
                        <MiloMascot state="USER_TYPING" size={42} paused={!open} variant="header" />
                      </div>
                      <div className="inline-flex items-center gap-2.5 rounded-2xl rounded-tl-sm bg-slate-50 border border-slate-200/80 px-3.5 py-2 text-[12px] font-medium text-slate-600">
                        <span>Listening</span>
                        <span className="inline-flex items-end gap-0.5 h-3.5" aria-hidden="true">
                          <span className="w-0.5 h-2 rounded-full bg-[#0066D6] animate-[mhjWave_900ms_ease-in-out_infinite_0ms]" />
                          <span className="w-0.5 h-3.5 rounded-full bg-[#0066D6] animate-[mhjWave_900ms_ease-in-out_infinite_150ms]" />
                          <span className="w-0.5 h-2.5 rounded-full bg-[#0066D6] animate-[mhjWave_900ms_ease-in-out_infinite_300ms]" />
                          <span className="w-0.5 h-3 rounded-full bg-[#0066D6] animate-[mhjWave_900ms_ease-in-out_infinite_450ms]" />
                        </span>
                      </div>
                    </div>
                  )}

                  {/* In-Chat Thinking Pose + Standard Typing Dots */}
                  {isThinking && (
                    <div
                      className="flex items-center gap-2.5 animate-[mhjFadeUp_180ms_ease-out]"
                      aria-label="Maya is thinking"
                    >
                      <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-200/80 flex items-center justify-center shadow-xs shrink-0">
                        <MiloMascot state="THINKING" size={44} paused={!open} variant="header" />
                      </div>
                      <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm bg-slate-50 border border-slate-200/80 px-3.5 py-2.5">
                        <span className="text-[12px] font-medium text-slate-600">Thinking</span>
                        <span className="inline-flex items-center gap-1" aria-hidden="true">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0066D6] animate-[mhjDotBounce_1.1s_infinite_0ms]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0066D6] animate-[mhjDotBounce_1.1s_infinite_180ms]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0066D6] animate-[mhjDotBounce_1.1s_infinite_360ms]" />
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Interactive Bespoke In-Chat Date Picker */}
                  {!isBusy && requirements.flowStage === 'COLLECT_DATE' && (
                    <MayaDatePicker
                      nights={requirements.nights}
                      disabled={isBusy}
                      onSelectDate={(iso) => void sendMessage(iso)}
                    />
                  )}

                  {/* Contextual Travel Suggestion Chips */}
                  {!isBusy && quickReplies.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {quickReplies.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => void sendMessage(chip)}
                          className="rounded-full border border-slate-200 bg-slate-50/80 hover:bg-blue-50 hover:border-[#0066D6]/40 text-[#0F172A] hover:text-[#00449E] px-3 py-1.5 text-[11.5px] font-medium transition-colors cursor-pointer"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Compassionate Error Notice + Retry */}
                  {errorMsg && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200/80 px-3 py-2.5 text-[12px] text-amber-950 flex items-center justify-between gap-2">
                      <span>{errorMsg}</span>
                      {lastFailedMessage && (
                        <button
                          type="button"
                          onClick={() => void sendMessage(lastFailedMessage)}
                          className="shrink-0 rounded-lg bg-amber-900 text-white px-2.5 py-1 text-[11px] font-semibold hover:bg-amber-800 cursor-pointer border-0"
                        >
                          Retry
                        </button>
                      )}
                    </div>
                  )}

                  <div ref={threadEndRef} />
                </div>

                {/* Pill Input Bar (Matches Reference Light Lavender/Slate Pill + Green Up-Arrow Send) */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendMessage(inputText);
                  }}
                  className="px-3.5 pt-2 pb-3 bg-white shrink-0"
                >
                  <div className="flex items-center gap-2 rounded-full bg-[#EEF2F7] pl-4 pr-1.5 py-1.5 border border-transparent focus-within:border-[#0066D6]/30 focus-within:bg-[#E8EEF7] transition-colors">
                    <input
                      ref={inputRef}
                      type="text"
                      value={inputText}
                      onChange={(e) => handleInputChange(e.target.value)}
                      placeholder="Type here..."
                      readOnly={isBusy}
                      aria-disabled={isBusy}
                      className={`flex-1 bg-transparent border-0 outline-none text-[13.5px] text-slate-900 placeholder:text-slate-400 py-1.5 ${
                        isBusy ? 'opacity-60' : ''
                      }`}
                    />
                    <button
                      type="submit"
                      disabled={isBusy || !inputText.trim()}
                      aria-label="Send message to Maya"
                      className="w-8 h-8 rounded-full bg-[#16A34A] hover:bg-[#15803D] disabled:bg-slate-300 text-white flex items-center justify-center shrink-0 shadow-xs transition-all active:scale-95 cursor-pointer border-0"
                    >
                      <ArrowUp size={16} strokeWidth={2.4} />
                    </button>
                  </div>
                </form>
              </>
            ) : (
              /* Tab 2: Live Collected Trip Summary */
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-slate-50/50">
                <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 shadow-2xs space-y-2.5">
                  <div className="text-[12px] font-bold uppercase tracking-wider text-[#00449E]">
                    Your Trip Brief
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-[12px]">
                    <div>
                      <div className="text-slate-400 text-[10.5px]">Destination</div>
                      <div className="font-semibold text-slate-900">{requirements.destination}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 text-[10.5px]">Stay Tier</div>
                      <div className="font-semibold text-slate-900">{requirements.hotelTierPreference}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 text-[10.5px]">Check-in Date</div>
                      <div className="font-semibold text-slate-900">
                        {requirements.travelStartDate || 'Flexible / Ask Maya'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 text-[10.5px]">Duration &amp; Guests</div>
                      <div className="font-semibold text-slate-900">
                        {requirements.nights ? `${requirements.nights} Nights` : 'Flexible'} ·{' '}
                        {requirements.adults}A
                        {requirements.children > 0 ? `+${requirements.children}C` : ''}
                      </div>
                    </div>
                    <div className="col-span-2">
                      <div className="text-slate-400 text-[10.5px]">Planned Stops</div>
                      <div className="font-semibold text-slate-900">
                        {requirements.stops.length > 0
                          ? requirements.stops.join(' → ')
                          : 'Share preferred places with Maya'}
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('CHAT')}
                  className="w-full rounded-xl bg-[#0052B4] hover:bg-[#00449E] text-white font-semibold text-[12.5px] py-2.5 transition-colors cursor-pointer border-0"
                >
                  Back to Maya Chat
                </button>
              </div>
            )}

            {/* Reference 3-Item Bottom Navigation Bar */}
            <div className="grid grid-cols-3 border-t border-slate-100 bg-white px-2 py-2 shrink-0 select-none">
              <button
                type="button"
                onClick={() => setActiveTab('CHAT')}
                className={`flex flex-col items-center gap-0.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer bg-transparent border-0 ${
                  activeTab === 'CHAT' ? 'text-[#0B2545]' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <MessageSquare size={15} className={activeTab === 'CHAT' ? 'fill-[#0B2545]' : ''} />
                <span>Chat</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('TRIP')}
                className={`relative flex flex-col items-center gap-0.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer bg-transparent border-0 ${
                  activeTab === 'TRIP' ? 'text-[#0B2545]' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <span className="relative">
                  <Compass size={15} />
                  {hasCollectedTrip && (
                    <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#16A34A]" />
                  )}
                </span>
                <span>My Trip</span>
              </button>

              <button
                type="button"
                onClick={handleResetChat}
                className="flex flex-col items-center gap-0.5 py-1 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-slate-700 transition-colors cursor-pointer bg-transparent border-0"
              >
                <RotateCcw size={15} />
                <span>New Chat</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unobtrusive Floating Launcher with Blinking Namaskar Maya (Hidden When Popup Open) */}
      {!open && (
        <button
          type="button"
          onClick={handleToggleOpen}
          aria-expanded={open}
          aria-label="Open Maya holiday assistant"
          className="group relative flex items-center transition-all duration-300 cursor-pointer border rounded-2xl bg-white hover:bg-slate-50 border-slate-200/90 pl-1.5 pr-3.5 sm:pr-4 py-1.5 gap-2.5 shadow-[0_12px_32px_rgba(6,28,74,0.18)] hover:shadow-[0_16px_38px_rgba(6,28,74,0.24)] hover:-translate-y-0.5"
        >
          <div className="relative shrink-0">
            <MiloMascot state={miloState} size={54} paused={open} variant="launcher" />
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#22C55E] ring-2 ring-white" />
          </div>
          <div className="text-left leading-tight">
            <div className="text-[12.5px] font-bold text-[#0F172A] flex items-center gap-1">
              <span>Ask Maya</span>
            </div>
            <div className="text-[10px] font-medium text-[#0052B4]">Holiday Planner</div>
          </div>
        </button>
      )}

      <style jsx global>{`
        @keyframes mhjCardReveal {
          from {
            opacity: 0;
            transform: translateY(12px) scale(0.96);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        @keyframes mhjFadeUp {
          from {
            opacity: 0;
            transform: translateY(6px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes mhjDotBounce {
          0%, 80%, 100% {
            transform: translateY(0px);
            opacity: 0.4;
          }
          40% {
            transform: translateY(-4px);
            opacity: 1;
          }
        }
        @keyframes mhjWave {
          0%, 100% {
            transform: scaleY(0.45);
            opacity: 0.55;
          }
          50% {
            transform: scaleY(1);
            opacity: 1;
          }
        }
      `}</style>
    </div>
  );
}

export default MhjChatbotWidget;
