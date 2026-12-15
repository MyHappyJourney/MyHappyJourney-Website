# Milo Mascot — Rive Animation & Fallback Guide

Milo (`MiloMascot`) is integrated with `@rive-app/react-canvas` and connected directly to the real chatbot lifecycle inside `MhjChatbotWidget` (`myhappyjourney-website`) and `ChatbotWidget` (`my-happy-journey-crm`).

## 1. Current Asset Status

- **Rive Runtime Installed:** `@rive-app/react-canvas`
- **Visual Reference / Static Fallback Asset:** `/public/brand/milo-portrait.png` and `/public/brand/milo-full.png` (cropped cleanly with transparent background from the approved Milo 3D travel robot illustration).
- **Still Needed (for full skeletal Rive animation):** Export a rigged Rive binary named `milo-mascot.riv` placed at `/public/animations/milo-mascot.riv` and set `NEXT_PUBLIC_MILO_RIVE_SRC="/animations/milo-mascot.riv"` in `.env.local` / Vercel environment variables.
- **Active Fallback Today:** Until `/public/animations/milo-mascot.riv` is supplied, `MiloMascot` renders an articulated GPU-accelerated multi-part SVG + CSS rig matching Milo's straw hat, palm leaves, blue band, glowing navy visor, expressive eyes, scarf pin, and waving hand. Under `prefers-reduced-motion: reduce`, or if rendering fails, it falls back cleanly to the static `/brand/milo-portrait.png` image.

---

## 2. Rive File Contract (`milo-mascot.riv`)

When creating or updating the Rive file in Rive Editor, configure:

- **Default Artboard:** Optional override via `<MiloMascot artboard="..." />` (uses default artboard if omitted).
- **State Machine Name:** `MiloStateMachine` (configurable via `stateMachine` prop).

### Required State Machine Inputs

| Input Name | Rive Type | Driven Values / Behaviour |
|---|---|---|
| `stateIndex` | `Number` | `0=IDLE`, `1=CHAT_OPEN`, `2=USER_TYPING`, `3=THINKING`, `4=RESPONDING`, `5=SUCCESS`, `6=ERROR` |
| `isTyping` | `Boolean` | `true` while visitor is composing (`USER_TYPING`) |
| `isThinking` | `Boolean` | `true` while awaiting API response (`THINKING`) |
| `isResponding` | `Boolean` | `true` while Milo's reply is streaming (`RESPONDING`) |
| `isError` | `Boolean` | `true` on failed/timed-out request (`ERROR`) |
| `triggerOpen` | `Trigger` | Fires once when chat panel opens (`CHAT_OPEN`) |
| `triggerSuccess` | `Trigger` | Fires once when quotation tiers/itinerary finish (`SUCCESS`) |
| `triggerError` | `Trigger` | Fires once when API request fails or times out (`ERROR`) |

---

## 3. Lifecycle Event Mapping

1. **Widget Closed / Rest (`IDLE`)** — Gentle float, natural eye blink, calm subtle head sway, occasional small wave.
2. **Widget Opened (`CHAT_OPEN`)** — Friendly entrance pop + short wave -> settles back to `IDLE`.
3. **Visitor Typing (`USER_TYPING`)** — Pupils glance slightly toward the message area; debounces back to `IDLE` after 1.5s of inactivity.
4. **API Request Running (`THINKING`)** — Upward/sideways gaze, gentle head tilt, subtle hat thought dots, and three-dot indicator in the message list. Cancelled cleanly via `AbortController` if closed or timed out.
5. **Reply Streaming (`RESPONDING`)** — Speaking mouth movement synchronized with word-chunk reveal; returns immediately to `IDLE` or `SUCCESS` on completion.
6. **Quote Ready (`SUCCESS`)** — Happy curved/winking eyes, short celebration wave, then settles to `IDLE`.
7. **Error / Timeout (`ERROR`)** — Gentle empathetic tilt with warm amber brow tone and inline **Retry** button.

---

## 4. How to Replace or Update the Rive Asset

1. Drop your compiled `.riv` file into `/public/animations/milo-mascot.riv` (in both `myhappyjourney-website` and `my-happy-journey-crm` if using the standalone CRM embed).
2. Add `NEXT_PUBLIC_MILO_RIVE_SRC=/animations/milo-mascot.riv` to `.env.local` (or Vercel project env vars) and rebuild/restart.
3. If the Rive file ever fails to load, `MiloRivePlayer` triggers `onLoadError`, automatically switching to the CSS/SVG animated Milo rig with zero layout shift.
