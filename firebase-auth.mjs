import { createPublicKey, verify } from 'node:crypto';

const certUrl = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certificates = null;
let certificatesExpire = 0;

async function getCertificates() {
  if (certificates && Date.now() < certificatesExpire) return certificates;
  const response = await fetch(certUrl, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('Certificats Firebase indisponibles.');
  const data = await response.json();
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Certificats Firebase invalides.');
  const maxAge = Number(response.headers.get('cache-control')?.match(/(?:^|,)\s*max-age=(\d+)/)?.[1] || 300);
  certificates = data;
  certificatesExpire = Date.now() + Math.min(maxAge, 86400) * 1000;
  return certificates;
}

export async function verifyFirebaseToken(token, projectId) {
  if (!projectId) throw new Error('Authentification Firebase non configurée.');
  if (typeof token !== 'string' || token.length > 10000) throw new Error('Session invalide.');
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) throw new Error('Session invalide.');
  let header, payload;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    throw new Error('Session invalide.');
  }
  const now = Math.floor(Date.now() / 1000);
  if (header?.alg !== 'RS256' || typeof header.kid !== 'string' ||
      payload?.aud !== projectId || payload.iss !== `https://securetoken.google.com/${projectId}` ||
      typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128 ||
      !Number.isInteger(payload.exp) || payload.exp <= now ||
      !Number.isInteger(payload.iat) || payload.iat > now ||
      !Number.isInteger(payload.auth_time) || payload.auth_time > now) throw new Error('Session invalide.');
  const certs = await getCertificates();
  const cert = Object.hasOwn(certs, header.kid) ? certs[header.kid] : null;
  if (typeof cert !== 'string' || !verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), createPublicKey(cert), Buffer.from(parts[2], 'base64url'))) throw new Error('Session invalide.');
  return { uid: payload.sub };
}
