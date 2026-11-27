import { createHmac, timingSafeEqual } from 'node:crypto';
import { generateAssistantReply, validateConversation } from '../services/assistantService.js';

const COOKIE_NAME = 'mbr_ai_session';
const SESSION_MAX_AGE_SECONDS = 24 * 60 * 60;
const MAX_REPLIES = 5;

function getSessionSecret() {
  const secret = String(process.env.ASSISTANT_SESSION_SECRET || '').trim();
  if (secret.length < 32) {
    const error = new Error('AI assistant session security is not configured. Add ASSISTANT_SESSION_SECRET to backend/.env.');
    error.status = 503;
    throw error;
  }
  return secret;
}

function parseCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 1) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    try { cookies[key] = decodeURIComponent(value); } catch { cookies[key] = value; }
  }
  return cookies;
}

function signPayload(payload) {
  return createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
}

function makeSessionCookieValue(count, expiresAt) {
  const payload = Buffer.from(JSON.stringify({ count, expiresAt, version: 1 })).toString('base64url');
  return `${payload}.${signPayload(payload)}`;
}

function readSession(req) {
  const token = parseCookies(req.headers.cookie || '')[COOKIE_NAME];
  if (!token || !token.includes('.')) return { count: 0, valid: false };

  const [payload, signature] = token.split('.', 2);
  if (!payload || !signature) return { count: 0, valid: false };

  const expected = Buffer.from(signPayload(payload));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return { count: 0, valid: false };
  }

  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (session.version !== 1 || !Number.isInteger(session.count)
        || session.count < 0 || session.count > MAX_REPLIES
        || !Number.isFinite(session.expiresAt) || session.expiresAt <= Date.now()) {
      return { count: 0, valid: false };
    }
    return { count: session.count, expiresAt: session.expiresAt, valid: true };
  } catch {
    return { count: 0, valid: false };
  }
}

function setSessionCookie(res, count, expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  const value = makeSessionCookieValue(count, expiresAt);
  res.append('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(value)}; Path=/api/assistant; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}${secure}`);
}

export function getAssistantStatus(req, res, next) {
  res.set('Cache-Control', 'no-store');
  try {
    const session = readSession(req);
    const expiresAt = session.valid ? session.expiresAt : Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
    if (!session.valid) setSessionCookie(res, 0, expiresAt);
    return res.status(200).json({
      success: true,
      limit: MAX_REPLIES,
      usedReplies: session.count,
      remainingReplies: Math.max(0, MAX_REPLIES - session.count),
      limitReached: session.count >= MAX_REPLIES,
    });
  } catch (error) { return next(error); }
}

export async function postAssistantChat(req, res, next) {
  res.set('Cache-Control', 'no-store');
  const session = readSession(req);
  if (session.count >= MAX_REPLIES) {
    return res.status(429).json({
      success: false,
      code: 'ASSISTANT_SESSION_LIMIT_REACHED',
      message: 'You have used all five AI replies in this chat session. Please contact our support team.',
      limit: MAX_REPLIES,
      usedReplies: MAX_REPLIES,
      remainingReplies: 0,
      limitReached: true,
    });
  }

  try {
    const messages = validateConversation(req.body?.messages);
    // The customer message and short conversation context are sent to the provider.
    // Do not log or persist request bodies or chat transcripts.
    const reply = await generateAssistantReply(messages);
    const usedReplies = session.count + 1;
    const expiresAt = session.valid ? session.expiresAt : Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
    setSessionCookie(res, usedReplies, expiresAt);

    return res.status(200).json({
      success: true,
      reply,
      limit: MAX_REPLIES,
      usedReplies,
      remainingReplies: Math.max(0, MAX_REPLIES - usedReplies),
      limitReached: usedReplies >= MAX_REPLIES,
    });
  } catch (error) {
    // Provider failures do not increment the signed session counter.
    return next(error);
  }
}
