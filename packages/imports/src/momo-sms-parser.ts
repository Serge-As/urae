export interface MomoSmsParseResult {
  matched: boolean;
  provider: 'MTN_MOMO' | 'ORANGE_MONEY' | 'UNKNOWN';
  amount?: number;
  currency: 'XAF';
  senderOrCounterparty?: string;
  reference?: string;
  dateText?: string;
  realMoneyEnabled: false;
  autoSubmitted: false;
}

function parseIntegerAmount(raw: string): number | undefined {
  const cleaned = String(raw ?? '').replace(/[\u00A0\u202F\s,.']/g, '');
  if (!/^\d+$/.test(cleaned)) return undefined;
  const n = Number(cleaned);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

/**
 * Pure client-side helper that pre-fills contribution fields from a pasted
 * Cameroon MTN Mobile Money or Orange Money confirmation SMS.
 * Never triggers payments, network calls, or automatic financial commits.
 */
export function parseMobileMoneySms(smsText: string): MomoSmsParseResult {
  const raw = String(smsText ?? '').trim();
  const normalized = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  let provider: MomoSmsParseResult['provider'] = 'UNKNOWN';
  if (/\bmtn\b|\bmomo\b|\bmobile\s*money\b/.test(normalized)) provider = 'MTN_MOMO';
  else if (/\borange\b|\bom\b/.test(normalized)) provider = 'ORANGE_MONEY';

  const amtMatch =
    raw.match(/(?:recu|recu\s+de|depot|montant|transfert(?:\s+de)?|vous\s+avez\s+recu|received)\s*[:=]?\s*(\d[\d\s\u00A0\u202F,.']*)\s*(?:f\s*cfa|fcfa|cfa|xaf|f)/i) ||
    raw.match(/(\d[\d\s\u00A0\u202F,.']*)\s*(?:f\s*cfa|fcfa|xaf)/i);
  const amount = amtMatch ? parseIntegerAmount(amtMatch[1]) : undefined;

  const refMatch = raw.match(/(?:id(?:\s*(?:de\s*)?transaction)?|ref(?:erence)?|trans(?:\s*id)?|txid)\s*[:#=\s-]*([a-z0-9.\-]{5,40})/i);
  const reference = refMatch?.[1]?.replace(/[.\-]+$/, '').trim();

  const senderMatch = raw.match(/(?:de|from|par|expediteur)\s+([A-Za-zÀ-ÿ0-9'’.\- ]{2,50}?)(?=\s*(?:\(|tel|237|\d{6,}|id|ref|le\s+\d|pour|nouveau\s+solde|$))/i);
  const senderOrCounterparty = senderMatch?.[1]?.trim();

  const dateMatch = raw.match(/(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{4}-\d{2}-\d{2})/);
  const dateText = dateMatch?.[1];

  return {
    matched: Boolean(amount && provider !== 'UNKNOWN'),
    provider,
    amount,
    currency: 'XAF',
    senderOrCounterparty,
    reference,
    dateText,
    realMoneyEnabled: false,
    autoSubmitted: false
  };
}
