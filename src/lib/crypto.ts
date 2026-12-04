import type { DecryptedPayload, LocalAccount, WrappedRoomKey } from '../types.ts';

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function formatNumericSafetyBlocks(digest: ArrayBuffer): string {
  const bytes = new Uint8Array(digest);
  const digits: string[] = [];
  for (let i = 0; i < 12; i++) {
    const a = bytes[(i * 2) % bytes.length];
    const b = bytes[(i * 2 + 1) % bytes.length];
    const val = ((a << 8) | b) % 100000;
    digits.push(String(val).padStart(5, '0'));
  }
  return digits.join(' ');
}

export async function generateIdentityKeyPair(): Promise<{
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
  identityFingerprint: string;
}> {
  const keyPair = await window.crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey', 'deriveBits']
  );

  const publicKeyJwk = await window.crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKeyJwk = await window.crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const identityFingerprint = await computeSingleFingerprint(publicKeyJwk);

  return { publicKeyJwk, privateKeyJwk, identityFingerprint };
}

export async function computeSingleFingerprint(pubJwk: JsonWebKey): Promise<string> {
  const material = `${pubJwk.kty}|${pubJwk.crv}|${pubJwk.x}|${pubJwk.y}`;
  const hash = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(material));
  return formatNumericSafetyBlocks(hash);
}

export async function computeSafetyNumber(pubA: JsonWebKey, pubB: JsonWebKey): Promise<string> {
  const strA = `${pubA.x || ''}:${pubA.y || ''}`;
  const strB = `${pubB.x || ''}:${pubB.y || ''}`;
  const ordered = [strA, strB].sort().join('::');
  const hash = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(ordered));
  return formatNumericSafetyBlocks(hash);
}

const ecdhKeyCache = new Map<string, CryptoKey>();

export async function deriveSharedAesKey(
  myPrivateJwk: JsonWebKey,
  peerPublicJwk: JsonWebKey
): Promise<CryptoKey> {
  const cacheKey = `${myPrivateJwk.x}:${peerPublicJwk.x}:${peerPublicJwk.y}`;
  const cached = ecdhKeyCache.get(cacheKey);
  if (cached) return cached;

  const myPriv = await window.crypto.subtle.importKey(
    'jwk',
    myPrivateJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveKey']
  );

  const peerPub = await window.crypto.subtle.importKey(
    'jwk',
    peerPublicJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const aesKey = await window.crypto.subtle.deriveKey(
    { name: 'ECDH', public: peerPub },
    myPriv,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  ecdhKeyCache.set(cacheKey, aesKey);
  return aesKey;
}

export async function generateRoomAesKey(): Promise<{
  key: CryptoKey;
  rawB64: string;
}> {
  const key = await window.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
  const raw = await window.crypto.subtle.exportKey('raw', key);
  return { key, rawB64: toBase64(new Uint8Array(raw)) };
}

export async function importRoomAesKey(rawB64: string): Promise<CryptoKey> {
  const raw = fromBase64(rawB64);
  return window.crypto.subtle.importKey(
    'raw',
    raw.buffer as ArrayBuffer,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export async function exportRoomAesKeyB64(key: CryptoKey): Promise<string> {
  const raw = await window.crypto.subtle.exportKey('raw', key);
  return toBase64(new Uint8Array(raw));
}

export async function wrapRoomKeyForMember(
  roomKey: CryptoKey,
  myPrivateJwk: JsonWebKey,
  myPublicJwk: JsonWebKey,
  memberPublicJwk: JsonWebKey
): Promise<WrappedRoomKey> {
  const rawRoom = await window.crypto.subtle.exportKey('raw', roomKey);
  const sharedKey = await deriveSharedAesKey(myPrivateJwk, memberPublicJwk);
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    sharedKey,
    rawRoom
  );
  return {
    wrappedKeyB64: toBase64(new Uint8Array(encrypted)),
    ivB64: toBase64(iv),
    senderPubKeyJwk: myPublicJwk,
  };
}

export async function unwrapRoomKey(
  wrapped: WrappedRoomKey,
  myPrivateJwk: JsonWebKey
): Promise<CryptoKey> {
  const sharedKey = await deriveSharedAesKey(myPrivateJwk, wrapped.senderPubKeyJwk);
  const iv = fromBase64(wrapped.ivB64);
  const cipher = fromBase64(wrapped.wrappedKeyB64);
  const rawRoom = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    sharedKey,
    cipher.buffer as ArrayBuffer
  );
  return window.crypto.subtle.importKey(
    'raw',
    rawRoom,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export async function encryptPayload(
  aesKey: CryptoKey,
  payload: DecryptedPayload
): Promise<{ ciphertextB64: string; ivB64: string }> {
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const encrypted = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    encoded
  );
  return {
    ciphertextB64: toBase64(new Uint8Array(encrypted)),
    ivB64: toBase64(iv),
  };
}

export async function decryptPayload(
  aesKey: CryptoKey,
  ciphertextB64: string,
  ivB64: string
): Promise<DecryptedPayload> {
  const iv = fromBase64(ivB64);
  const cipher = fromBase64(ciphertextB64);
  const plainBuf = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    aesKey,
    cipher.buffer as ArrayBuffer
  );
  const text = new TextDecoder().decode(plainBuf);
  return JSON.parse(text) as DecryptedPayload;
}

// PBKDF2-AES-GCM key bundle encryption for Companion Device Linking
async function deriveCodeKey(code: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await window.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(code),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt.buffer as ArrayBuffer,
      iterations: 60000,
      hash: 'SHA-256',
    },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptAccountBundleForCompanion(
  account: LocalAccount,
  code: string
): Promise<{ encryptedBundleB64: string; ivB64: string; saltB64: string }> {
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveCodeKey(code, salt);
  const encoded = new TextEncoder().encode(JSON.stringify(account));
  const cipher = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return {
    encryptedBundleB64: toBase64(new Uint8Array(cipher)),
    ivB64: toBase64(iv),
    saltB64: toBase64(salt),
  };
}

export async function decryptAccountBundleFromCompanion(
  encryptedBundleB64: string,
  ivB64: string,
  saltB64: string,
  code: string
): Promise<LocalAccount> {
  const salt = fromBase64(saltB64);
  const iv = fromBase64(ivB64);
  const cipher = fromBase64(encryptedBundleB64);
  const key = await deriveCodeKey(code, salt);
  const plain = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    cipher.buffer as ArrayBuffer
  );
  return JSON.parse(new TextDecoder().decode(plain)) as LocalAccount;
}
