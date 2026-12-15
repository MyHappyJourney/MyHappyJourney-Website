import { NextResponse } from 'next/server';

export async function GET() {
  const crmBase = (process.env.NEXT_PUBLIC_CRM_URL || '').replace(/\/$/, '');
  return NextResponse.json({
    status: 'ok',
    crm_configured: !!process.env.CRM_LEAD_API_KEY,
    crm_url:
      process.env.CRM_LEAD_API_URL ||
      (crmBase ? `${crmBase}/api/webhooks/landing-page` : 'NOT_SET'),
    chatbot_configured: !!crmBase,
    chatbot_url: crmBase ? `${crmBase}/widget/chatbot` : 'NOT_SET',
  });
}
