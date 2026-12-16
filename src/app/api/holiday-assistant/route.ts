import { NextRequest, NextResponse } from 'next/server';

const REQUEST_TIMEOUT_MS = 35000;

function getBackendEndpoint(): string | null {
  const base = (process.env.CRM_LEAD_API_URL || process.env.NEXT_PUBLIC_CRM_URL || '').trim();
  if (!base) return null;
  try {
    const parsed = new URL(base);
    return `${parsed.origin}/api/chatbot/quote`;
  } catch {
    return null;
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    assistant: 'Maya',
    enabled: Boolean(getBackendEndpoint()),
  });
}

export async function POST(req: NextRequest) {
  const endpoint = getBackendEndpoint();
  if (!endpoint) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Maya is currently taking a quick break. Please use the quote form above and our Kerala specialist will reach right out.',
      },
      { status: 503 },
    );
  }

  let body: Record<string, unknown> = {};
  try {
    const rawText = await req.text();
    body = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
  } catch {
    return NextResponse.json({ ok: false, error: 'Please enter a valid message for Maya.' }, { status: 400 });
  }

  const forwardedAction = body.action === 'FLUSH_ABANDONED' ? 'FLUSH_ABANDONED' : 'CHAT_STEP';

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    req.signal?.addEventListener('abort', () => controller.abort(), { once: true });

    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.CRM_LEAD_API_KEY ? { 'x-api-key': process.env.CRM_LEAD_API_KEY } : {}),
      },
      body: JSON.stringify({
        action: forwardedAction,
        destination: typeof body.destination === 'string' ? body.destination : 'Kerala',
        sessionToken: typeof body.sessionToken === 'string' ? body.sessionToken : undefined,
        message: typeof body.message === 'string' ? body.message : '',
        history: Array.isArray(body.history) ? body.history : undefined,
        requirements: body.requirements && typeof body.requirements === 'object' ? body.requirements : undefined,
        attribution: body.attribution && typeof body.attribution === 'object' ? body.attribution : undefined,
      }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timeoutId));

    const data = (await upstream.json().catch(() => null)) as Record<string, unknown> | null;
    if (!upstream.ok || !data || data.ok === false) {
      return NextResponse.json(
        {
          ok: false,
          error:
            (typeof data?.error === 'string' && data.error) ||
            'Maya had a brief hiccup reaching our holiday desk. Please try sending your message again.',
        },
        { status: upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502 },
      );
    }

    // Strict first-party response shaping: omit noisy internal tariff tier cards/disclaimers
    const sanitized = {
      ok: true,
      sessionToken: data.sessionToken,
      readyForQuote: Boolean(data.readyForQuote),
      replyText: data.replyText,
      suggestedQuickReplies: Array.isArray(data.suggestedQuickReplies) ? data.suggestedQuickReplies : [],
      requirements: data.requirements,
      ...(data.itinerary ? { itinerary: data.itinerary } : {}),
      ...(data.enquiryCode ? { enquiryCode: data.enquiryCode } : {}),
      ...(data.whatsappUrl ? { whatsappUrl: data.whatsappUrl } : {}),
      ...(data.trackingEvent ? { trackingEvent: data.trackingEvent } : {}),
    };

    return NextResponse.json(sanitized, { status: upstream.status });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return NextResponse.json(
      {
        ok: false,
        error: isAbort
          ? 'That took slightly longer than expected. Please tap Retry and Maya will try again.'
          : 'Maya is having trouble connecting right now. Please try again in a moment.',
      },
      { status: isAbort ? 504 : 502 },
    );
  }
}
