import type { OutboxItem } from '../../contracts/src/index.js';

export interface RelayEnvelope {
  protocolVersion: 1;
  senderDeviceId: string;
  recipient: 'server' | string;
  createdAt: string;
  expiresAt: string;
  nonce: string;
  payload: string;
  opaque: boolean;
}

export interface RelayTransport {
  readonly name: string;
  readonly local: boolean;
  available(): Promise<boolean>;
  send(envelope: RelayEnvelope): Promise<{ accepted: boolean; receiptId?: string }>;
}

export class LoopbackRelayTransport implements RelayTransport {
  readonly name = 'loopback';
  readonly local = true;
  async available(): Promise<boolean> { return true; }
  async send(envelope: RelayEnvelope): Promise<{ accepted: boolean; receiptId?: string }> {
    if (new Date(envelope.expiresAt).getTime() < Date.now()) return { accepted: false };
    return { accepted: true, receiptId: `loop_${envelope.nonce}` };
  }
}

export const envelopeForOutbox = (deviceId: string, item: OutboxItem): RelayEnvelope => ({
  protocolVersion: 1,
  senderDeviceId: deviceId,
  recipient: 'server',
  createdAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
  nonce: item.idempotencyKey+':'+([...(crypto.getRandomValues(new Uint8Array(8)))].map(x=>x.toString(16).padStart(2,'0')).join('')),
  payload: JSON.stringify({ id: item.id, type: item.type, tenantId: item.tenantId, actorId:item.actorId, idempotencyKey:item.idempotencyKey, createdAt:item.createdAt, payload: item.payload }),
  opaque: false
});


export interface EncryptedRelayEnvelope extends Omit<RelayEnvelope,'payload'|'opaque'> {
  payload: string;
  opaque: true;
  algorithm: 'AES-GCM';
  iv: string;
  keyId: string;
}

const bytesToBase64=(bytes:Uint8Array):string=>{
  let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);return btoa(binary);
};
const base64ToBytes=(value:string):Uint8Array=>{
  const binary=atob(value),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return bytes;
};
const relayAad=(e:Pick<RelayEnvelope,'protocolVersion'|'senderDeviceId'|'recipient'|'createdAt'|'expiresAt'|'nonce'>):Uint8Array=>
  new TextEncoder().encode(JSON.stringify([e.protocolVersion,e.senderDeviceId,e.recipient,e.createdAt,e.expiresAt,e.nonce]));
const relayBuffer=(bytes:Uint8Array):ArrayBuffer=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer;

export const generateRelayKey=async():Promise<{key:CryptoKey;keyId:string}>=>{
  if(!globalThis.crypto?.subtle)throw new Error('WEB_CRYPTO_REQUIRED');
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
  const raw=new Uint8Array(await crypto.subtle.exportKey('raw',key));
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',relayBuffer(raw)));
  return{key,keyId:[...digest.slice(0,8)].map(x=>x.toString(16).padStart(2,'0')).join('')};
};

export const encryptRelayEnvelope=async(envelope:RelayEnvelope,key:CryptoKey,keyId:string):Promise<EncryptedRelayEnvelope>=>{
  if(!globalThis.crypto?.subtle)throw new Error('WEB_CRYPTO_REQUIRED');
  if(Date.parse(envelope.expiresAt)<=Date.now())throw new Error('RELAY_EXPIRED');
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:relayBuffer(iv),additionalData:relayBuffer(relayAad(envelope))},key,relayBuffer(new TextEncoder().encode(envelope.payload)));
  return{protocolVersion:envelope.protocolVersion,senderDeviceId:envelope.senderDeviceId,recipient:envelope.recipient,
    createdAt:envelope.createdAt,expiresAt:envelope.expiresAt,nonce:envelope.nonce,payload:bytesToBase64(new Uint8Array(cipher)),
    opaque:true,algorithm:'AES-GCM',iv:bytesToBase64(iv),keyId};
};

export const decryptRelayEnvelope=async(envelope:EncryptedRelayEnvelope,key:CryptoKey,expectedRecipient:string):Promise<RelayEnvelope>=>{
  if(!globalThis.crypto?.subtle)throw new Error('WEB_CRYPTO_REQUIRED');
  if(envelope.recipient!==expectedRecipient&&envelope.recipient!=='server')throw new Error('RELAY_WRONG_RECIPIENT');
  if(Date.parse(envelope.expiresAt)<=Date.now())throw new Error('RELAY_EXPIRED');
  try{
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:relayBuffer(base64ToBytes(envelope.iv)),additionalData:relayBuffer(relayAad(envelope))},key,relayBuffer(base64ToBytes(envelope.payload)));
    return{protocolVersion:envelope.protocolVersion,senderDeviceId:envelope.senderDeviceId,recipient:envelope.recipient,
      createdAt:envelope.createdAt,expiresAt:envelope.expiresAt,nonce:envelope.nonce,payload:new TextDecoder().decode(plain),opaque:false};
  }catch{throw new Error('RELAY_INTEGRITY_FAILED');}
};
export interface RelayKeyMaterial { keyId:string; rawKey:string; }
export const exportRelayKey=async(key:CryptoKey):Promise<RelayKeyMaterial>=>{
  if(!globalThis.crypto?.subtle)throw new Error('WEB_CRYPTO_REQUIRED');
  const raw=new Uint8Array(await crypto.subtle.exportKey('raw',key));
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',relayBuffer(raw)));
  return{keyId:[...digest.slice(0,8)].map(x=>x.toString(16).padStart(2,'0')).join(''),rawKey:bytesToBase64(raw)};
};
export const importRelayKey=async(material:RelayKeyMaterial):Promise<CryptoKey>=>{
  if(!globalThis.crypto?.subtle)throw new Error('WEB_CRYPTO_REQUIRED');
  const raw=base64ToBytes(material.rawKey),digest=new Uint8Array(await crypto.subtle.digest('SHA-256',relayBuffer(raw))),keyId=[...digest.slice(0,8)].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(keyId!==material.keyId)throw new Error('RELAY_KEY_FINGERPRINT_MISMATCH');
  return crypto.subtle.importKey('raw',relayBuffer(raw),{name:'AES-GCM',length:256},true,['encrypt','decrypt']);
};

export class RelayReplayGuard{
  private seen=new Map<string,number>();
  constructor(private maxEntries=2000){}
  accept(envelope:Pick<RelayEnvelope,'senderDeviceId'|'nonce'|'expiresAt'>):boolean{
    const now=Date.now(),expiry=Date.parse(envelope.expiresAt);if(!Number.isFinite(expiry)||expiry<=now)return false;
    for(const [key,until] of this.seen)if(until<=now)this.seen.delete(key);
    const key=envelope.senderDeviceId+':'+envelope.nonce;if(this.seen.has(key))return false;
    this.seen.set(key,expiry);
    if(this.seen.size>this.maxEntries){const first=this.seen.keys().next().value;if(first)this.seen.delete(first);}
    return true;
  }
}


export * from './broadcast.js';
export * from './qr-v10.js';
export * from './local-room.js';

const GZIP_PREFIX = 'gzip:1:';

/** Optional backward-compatible Relay payload compression (falls back cleanly when CompressionStream is absent). */
export async function compressRelayPayload(plain: string): Promise<string> {
  const raw = String(plain ?? '');
  if (typeof CompressionStream === 'undefined' || raw.length < 128) return raw;
  try {
    const stream = new Blob([new TextEncoder().encode(raw)]).stream().pipeThrough(new CompressionStream('gzip'));
    const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
    const encoded = GZIP_PREFIX + bytesToBase64(compressed);
    return encoded.length < raw.length ? encoded : raw;
  } catch {
    return raw;
  }
}

export async function decompressRelayPayload(payload: string): Promise<string> {
  const input = String(payload ?? '');
  if (!input.startsWith(GZIP_PREFIX)) return input;
  if (typeof DecompressionStream === 'undefined') throw new Error('RELAY_GZIP_UNSUPPORTED');
  const bytes = base64ToBytes(input.slice(GZIP_PREFIX.length));
  const stream = new Blob([relayBuffer(bytes)]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).text();
}
