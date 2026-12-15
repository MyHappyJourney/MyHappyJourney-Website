import { NextRequest, NextResponse } from 'next/server';

const normalizeIndianPhone = (rawPhone: string): string => {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits;
};

const getClientIp = (req: NextRequest): string => {
  const forwardedFor = req.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const firstIp = forwardedFor.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp && realIp.trim()) {
    return realIp.trim();
  }
  return '';
};

const optStr = (val: unknown): string | undefined =>
  typeof val === 'string' && val.trim() ? val.trim() : undefined;

async function handleLeadSubmission(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const {
      name,
      fullName,
      email,
      phone,
      phoneNumber,
      city,
      destination,
      from_date,
      travelDate,
      duration,
      packagePreference,
      adults,
      children,
      budget,
    } = body;

    const rawName =
      typeof name === 'string' && name.trim()
        ? name.trim()
        : typeof fullName === 'string'
          ? fullName.trim()
          : '';
    const rawEmail = typeof email === 'string' ? email.trim() : '';
    const rawPhoneStr =
      typeof phone === 'string'
        ? phone
        : typeof phoneNumber === 'string'
          ? phoneNumber
          : phone
            ? String(phone)
            : '';
    const cleanPhone = normalizeIndianPhone(rawPhoneStr);
    const rawCity = typeof city === 'string' ? city.trim() : '';
    const rawDestination =
      typeof destination === 'string' && destination.trim() ? destination.trim() : 'Kerala';

    const rawFromDate =
      typeof from_date === 'string' && from_date.trim()
        ? from_date.trim()
        : typeof travelDate === 'string'
          ? travelDate.trim()
          : '';
    const rawDuration =
      typeof duration === 'string' && duration.trim()
        ? duration.trim()
        : typeof packagePreference === 'string'
          ? packagePreference.trim()
          : '';
    const rawPickupPoint = optStr(body.pickup_point);
    const rawTravelMode = optStr(body.travel_mode);
    const rawTicketBooked = optStr(body.ticket_booked);
    const rawPlanningIntent = optStr(body.planning_intent);

    const adultsNum = typeof adults === 'number' ? adults : Number(adults);
    const childrenNum =
      typeof children === 'number'
        ? children
        : children !== undefined && children !== '' && children !== null
          ? Number(children)
          : 0;
    const rawBudget = typeof budget === 'string' ? budget.trim() : '';

    const validationErrors: Record<string, string> = {};

    if (!rawName || rawName.length < 2 || rawName.length > 100) {
      validationErrors.name = 'Please provide a valid name (2-100 characters).';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!rawEmail || !emailRegex.test(rawEmail) || rawEmail.length > 150) {
      validationErrors.email = 'Please provide a valid email address.';
    }

    if (!cleanPhone || cleanPhone.length !== 10) {
      validationErrors.phone = 'Please provide a valid 10-digit mobile phone number.';
    }

    if (!rawCity || rawCity.length < 2 || rawCity.length > 100) {
      validationErrors.city = 'Please provide your departure city.';
    }

    if (!rawDestination || rawDestination.length < 2 || rawDestination.length > 100) {
      validationErrors.destination = 'Please specify a destination or tour package.';
    }

    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!rawFromDate || !dateRegex.test(rawFromDate)) {
      validationErrors.from_date = 'Please provide a valid travel date (YYYY-MM-DD).';
    }

    if (!rawDuration) {
      validationErrors.duration = 'Please specify a tour duration.';
    }

    if (Number.isNaN(adultsNum) || adultsNum < 2) {
      validationErrors.adults = 'Number of adults must be at least 2.';
    }

    if (Number.isNaN(childrenNum) || childrenNum < 0) {
      validationErrors.children = 'Number of children cannot be negative.';
    }

    if (Object.keys(validationErrors).length > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: 'validation_failed',
          message: 'Please complete all required fields.',
          fields: validationErrors,
        },
        { status: 400 },
      );
    }

    const clientIp = getClientIp(req);

    // Forward full lead + GA4/Meta attribution into My Happy Journey CRM.
    // Branded Myhappyjourney HTML lead alerts & follow-ups are dispatched automatically by CRM + n8n.
    const crmPayload = {
      name: rawName,
      email: rawEmail,
      phone: cleanPhone,
      city: rawCity,
      destination: rawDestination,
      from_date: rawFromDate,
      duration: rawDuration,
      adults: adultsNum,
      children: childrenNum,
      budget: rawBudget,
      travel_mode: rawTravelMode || '',
      ticket_booked: rawTicketBooked || '',
      ...(rawPlanningIntent ? { planning_intent: rawPlanningIntent } : {}),
      lead_ip: clientIp,
      ...(rawPickupPoint ? { pickup_point: rawPickupPoint } : {}),
      ...(optStr(body.gclid) ? { gclid: optStr(body.gclid) } : {}),
      ...(optStr(body.fbclid) ? { fbclid: optStr(body.fbclid) } : {}),
      ...(optStr(body.utm_source) ? { utm_source: optStr(body.utm_source) } : {}),
      ...(optStr(body.utm_medium) ? { utm_medium: optStr(body.utm_medium) } : {}),
      ...(optStr(body.utm_campaign) ? { utm_campaign: optStr(body.utm_campaign) } : {}),
      ...(optStr(body.utm_term) ? { utm_term: optStr(body.utm_term) } : {}),
      ...(optStr(body.utm_content) ? { utm_content: optStr(body.utm_content) } : {}),
      ...(optStr(body.utm_id) ? { utm_id: optStr(body.utm_id) } : {}),
      ...(optStr(body.utm_matchtype) ? { utm_matchtype: optStr(body.utm_matchtype) } : {}),
      ...(optStr(body.utm_device) ? { utm_device: optStr(body.utm_device) } : {}),
      ...(optStr(body.utm_network) ? { utm_network: optStr(body.utm_network) } : {}),
      ...(optStr(body.landing_page) ? { landing_page: optStr(body.landing_page) } : {}),
      ...(optStr(body.referrer) ? { referrer: optStr(body.referrer) } : {}),
      ...(optStr(body.visitor_id) ? { visitor_id: optStr(body.visitor_id) } : {}),
    };

    const crmUrl =
      process.env.CRM_LEAD_API_URL ||
      (process.env.NEXT_PUBLIC_CRM_URL
        ? `${process.env.NEXT_PUBLIC_CRM_URL.replace(/\/$/, '')}/api/webhooks/landing-page`
        : 'http://localhost:3000/api/webhooks/landing-page');
    const crmApiKey = process.env.CRM_LEAD_API_KEY || '';

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

    let crmResponse: Response;
    try {
      crmResponse = await fetch(crmUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-key': crmApiKey,
          'X-API-Key': crmApiKey,
        },
        body: JSON.stringify(crmPayload),
        signal: controller.signal,
      });
    } catch (fetchErr: any) {
      clearTimeout(timeoutId);
      console.error('[CRM API Error] Fetch network failure to URL:', crmUrl, fetchErr);
      return NextResponse.json(
        {
          ok: false,
          error: 'temporary_unavailable',
          message:
            'We could not complete your request just now. Please try again in a moment or tap WhatsApp below to connect with our Kerala specialist.',
        },
        { status: 502 },
      );
    } finally {
      clearTimeout(timeoutId);
    }

    const crmStatus = crmResponse.status;
    let crmResult: any = null;

    try {
      crmResult = await crmResponse.json();
    } catch (parseErr) {
      console.error('[CRM API Error] Failed to parse JSON response. Status:', crmStatus, parseErr);
      crmResult = null;
    }

    if (crmResponse.ok && crmResult && crmResult.ok === true) {
      return NextResponse.json({
        ok: true,
        enquiry_id: crmResult.enquiry_id || crmResult.enquiryCode || null,
        assigned_emp_id: crmResult.assigned_emp_id || null,
        message: crmResult.message || 'Thank you! Your enquiry has been received.',
      });
    }

    console.error('[CRM API Rejection] CRM did not return success.', {
      status: crmStatus,
      payload_submitted: crmPayload,
      crm_response_body: crmResult,
    });

    if (crmStatus === 422) {
      return NextResponse.json(
        {
          ok: false,
          error: 'validation_failed',
          message: crmResult?.message || 'Please check your details and try again.',
          fields: crmResult?.fields || undefined,
        },
        { status: 422 },
      );
    }

    if (crmStatus === 401) {
      return NextResponse.json(
        {
          ok: false,
          error: 'temporary_unavailable',
          message:
            'We could not complete your request just now. Please try again in a moment or tap WhatsApp below to connect with our Kerala specialist.',
        },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        ok: false,
        error: 'temporary_unavailable',
        message:
          'We could not complete your request just now. Please try again in a moment or tap WhatsApp below to connect with our Kerala specialist.',
      },
      { status: 500 },
    );
  } catch (err: any) {
    console.error('[CRM API Exception] Unhandled server error while processing lead:', err);
    return NextResponse.json(
      {
        ok: false,
        error: 'server_error',
        message:
          'We could not complete your request just now. Please try again in a moment or tap WhatsApp below to connect with our Kerala specialist.',
      },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  return handleLeadSubmission(req);
}
