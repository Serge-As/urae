export interface WhatsAppParsedEntry {
  rawLine: string;
  lineNumber: number;
  memberName: string;
  canonicalMemberKey: string;
  totalAmount: number;
  baseAmount: number;
  feeAmount: number;
  feeDetected: boolean;
  status: 'PAID' | 'UNPAID' | 'LATE' | 'ABSENT' | 'PROMISED';
  ambiguous: boolean;
  ambiguityReason?: string;
}

export interface WhatsAppAmbiguity {
  id: string;
  kind: 'FEE_SPLIT' | 'UNPARSED_LINE' | 'MISSING_BENEFICIARY' | 'MEMBER_ALIAS' | 'DUPLICATE_MEMBER' | 'UNEXPECTED_AMOUNT';
  blocking: boolean;
  lineNumber?: number;
  memberKey?: string;
  message: string;
  options?: Array<{ label: string; baseAmount?: number; feeAmount?: number; canonicalMemberKey?: string }>;
  resolved?: boolean;
}

export interface WhatsAppBeneficiaryRecord {
  sessionLabel: string;
  sessionDate?: string;
  memberName: string;
  canonicalMemberKey: string;
  status: 'SERVED' | 'UPCOMING';
  amount?: number;
}

export interface WhatsAppSessionParseResult {
  sessionTitle: string;
  sessionDate?: string;
  rawText: string;
  modalBaseAmount: number | null;
  detectedFeeUnit: number;
  rubricName: string;
  entries: WhatsAppParsedEntry[];
  beneficiaries: WhatsAppBeneficiaryRecord[];
  ambiguities: WhatsAppAmbiguity[];
  needsHumanConfirmation: boolean;
  confidence: number;
  unparsedLines: Array<{ lineNumber: number; rawLine: string }>;
}

export interface WhatsAppBatchParseResult {
  members: Array<{ key: string; displayName: string; aliases: string[] }>;
  rubrics: Array<{ key: string; name: string; defaultAmount: number; hasFee: boolean; feeAmount: number }>;
  sessions: WhatsAppSessionParseResult[];
  beneficiaries: WhatsAppBeneficiaryRecord[];
  ambiguities: WhatsAppAmbiguity[];
  needsHumanConfirmation: boolean;
  totalCollected: number;
  totalFees: number;
}

export function normalizeMemberKey(name: string): string {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseAmountToken(raw: string): number | null {
  const cleaned = String(raw ?? '').trim().replace(/[\u00A0\u202F\s,.']/g, '');
  if (!cleaned) return null;
  const kMatch = cleaned.match(/^(\d+)k$/i);
  if (kMatch) {
    const val = Number(kMatch[1]) * 1000;
    return Number.isSafeInteger(val) && val >= 0 ? val : null;
  }
  const num = Number(cleaned.replace(/(?:fcfa|cfa|xaf|f)$/i, ''));
  return Number.isSafeInteger(num) && num >= 0 ? num : null;
}

function extractAmountsAndStatus(rest: string): {
  totalAmount: number | null;
  explicitBase: number | null;
  explicitFee: number | null;
  status: WhatsAppParsedEntry['status'];
} {
  const lower = rest.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let status: WhatsAppParsedEntry['status'] = 'PAID';
  if (/\b(absent|absente|ab)\b/.test(lower)) status = 'ABSENT';
  else if (/\b(impaye|non\s*paye|reste|du|dette|rien|pas\s*encore|om)\b/.test(lower)) status = 'UNPAID';
  else if (/\b(retard)\b/.test(lower)) status = 'LATE';
  else if (/\b(promis|demain|plus\s*tard)\b/.test(lower)) status = 'PROMISED';

  // Pattern like "5000 + 100" or "5000+100 frais"
  const splitMatch = rest.match(/(\d[\d\s,.']*k?)\s*(?:f|fcfa|cfa|xaf)?\s*\+\s*(\d[\d\s,.']*k?)\s*(?:f|fcfa|cfa|xaf)?/i);
  if (splitMatch) {
    const b = parseAmountToken(splitMatch[1]);
    const f = parseAmountToken(splitMatch[2]);
    if (b !== null && f !== null) {
      return { totalAmount: b + f, explicitBase: b, explicitFee: f, status };
    }
  }

  // Standard single numeric token with optional FCFA / XAF / F / k
  const amountMatches = [...rest.matchAll(/(?:^|[\s:=-])(\d{1,3}(?:[\s\u00A0\u202F.,]\d{3})+|\d+k|\d{2,7})(?:\s*(?:f\s*cfa|fcfa|cfa|xaf|f))?(?=\b|[\s,;)✅❌👍✓]|$)/gi)];
  if (!amountMatches.length) {
    return { totalAmount: status === 'UNPAID' || status === 'ABSENT' ? 0 : null, explicitBase: null, explicitFee: null, status };
  }
  // Pick the largest plausible amount (avoid picking stray small ordinal numbers unless only one)
  const parsed = amountMatches
    .map(m => parseAmountToken(m[1]))
    .filter((v): v is number => v !== null);
  if (!parsed.length) return { totalAmount: null, explicitBase: null, explicitFee: null, status };
  const totalAmount = parsed[0];
  return { totalAmount, explicitBase: null, explicitFee: null, status };
}

function splitSections(rawText: string): string[] {
  const lines = String(rawText ?? '').replace(/\r\n?/g, '\n').split('\n');
  const blocks: string[] = [];
  let current: string[] = [];
  const headerRe = /^(?:s[ée]ance|r[ée]union|tour|tontine\s+du|semaine|\d{1,2}[\/\-.]\d{1,2}(?:[\/\-.]\d{2,4})?)\b/i;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^---+$/.test(trimmed) || (current.length > 2 && headerRe.test(trimmed) && current.some(l => /\d/.test(l)))) {
      blocks.push(current.join('\n').trim());
      current = /^---+$/.test(trimmed) ? [] : [line];
    } else {
      current.push(line);
    }
  }
  if (current.some(l => l.trim())) blocks.push(current.join('\n').trim());
  return blocks.filter(Boolean);
}

export function parseWhatsAppTontineMessage(rawText: string, options: { expectedBaseAmount?: number; defaultRubricName?: string } = {}): WhatsAppSessionParseResult {
  const lines = String(rawText ?? '').replace(/\r\n?/g, '\n').split('\n');
  let sessionTitle = 'Séance importée';
  let sessionDate: string | undefined;
  let rubricName = options.defaultRubricName?.trim() || 'Tontine';
  const rawEntries: Array<{ lineNumber: number; rawLine: string; memberName: string; canonicalMemberKey: string; totalAmount: number; explicitBase: number | null; explicitFee: number | null; status: WhatsAppParsedEntry['status'] }> = [];
  const beneficiaries: WhatsAppBeneficiaryRecord[] = [];
  const ambiguities: WhatsAppAmbiguity[] = [];
  const unparsedLines: Array<{ lineNumber: number; rawLine: string }> = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Strip WhatsApp timestamp/sender prefix like "[12/03/2026, 18:45] Mama Paul:" if standalone metadata line
    if (/^\[?\d{1,2}[\/\-.]\d{1,2}(?:[\/\-.]\d{2,4})?[,\s]+\d{1,2}:\d{2}(?::\d{2})?\]?\s*[^:]+:\s*$/.test(trimmed)) continue;

    // Beneficiary line detection (past or upcoming)
    const benMatch = trimmed.match(/^(?:[-*•✅🎁💰👉]*\s*)?(?:b[ée]n[ée]ficiaire(?:\s+du\s+jour)?|bouffe|mange|re[çc]oit|gagnant(?:e)?(?:\s+du\s+jour)?|prochain(?:e)?\s+b[ée]n[ée]ficiaire)\s*(?:du\s+[\w\s\/.-]+)?\s*[:=\-–]\s*(.+)$/i);
    if (benMatch) {
      const targetRaw = benMatch[1].trim();
      const isUpcoming = /prochain|[àa]\s+venir|suivant/i.test(trimmed);
      const amtMatch = targetRaw.match(/(\d[\d\s,.']*k?)\s*(?:f\s*cfa|fcfa|cfa|xaf|f)?$/i);
      const benAmount = amtMatch ? parseAmountToken(amtMatch[1]) ?? undefined : undefined;
      const cleanName = targetRaw.replace(/\(.*?\)/g, '').replace(/[:\-–]?\s*\d[\d\s,.']*k?\s*(?:f\s*cfa|fcfa|cfa|xaf|f)?$/i, '').trim();
      if (cleanName) {
        const key = normalizeMemberKey(cleanName);
        beneficiaries.push({
          sessionLabel: sessionTitle,
          sessionDate,
          memberName: cleanName,
          canonicalMemberKey: key,
          status: isUpcoming ? 'UPCOMING' : 'SERVED',
          amount: benAmount
        });
      }
      continue;
    }

    // Total line skip
    if (/^(?:total(?:\s+collect[ée]|\s+caisse|\s+g[ée]n[ée]ral)?|caisse|solde|bilan)\s*[:=\-]/i.test(trimmed)) continue;

    // Session header / date detection
    const dateMatch = trimmed.match(/\b(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{4}-\d{2}-\d{2})\b/);
    if (!rawEntries.length && (/(?:s[ée]ance|r[ée]union|tontine|cotisation)/i.test(trimmed) || dateMatch) && !/[:\-]\s*\d{3,}/.test(trimmed)) {
      sessionTitle = trimmed.replace(/^[*_#]+|[*_#]+$/g, '').trim();
      if (dateMatch) sessionDate = dateMatch[1];
      continue;
    }

    // Member contribution line: "1. Maman Marie : 5100 ✅", "- Paul 5 000", "Jean = 5000+100", "4) Tata Jeanne impayé"
    const cleanedLine = trimmed.replace(/^(?:\d+\s*[.)\-]\s*|[-*•▪◦✅❌👍✓]\s*)+/, '').trim();
    if (!cleanedLine) continue;

    const sepMatch = cleanedLine.match(/^([A-Za-zÀ-ÿ0-9'’.]+(?:[\s\-][A-Za-zÀ-ÿ0-9'’.]+)*?)\s*(?:[:=]\s*|\s+[-–]\s+|\s+)(?=\d|impay|absent|retard|rien|aucun|promis|non\s+pay)(.+)$/i);
    if (!sepMatch) {
      // Check lines with embedded numbers or trailing marker cleanly
      const nameFirst = cleanedLine.match(/^([A-Za-zÀ-ÿ'’.\- ]{2,48}?)\s+(\d[\d\s,.']*k?(?:\s*\+\s*\d+[\d\s,.']*k?)?.*)$/i);
      if (!nameFirst) {
        unparsedLines.push({ lineNumber: idx + 1, rawLine: trimmed });
        ambiguities.push({
          id: `amb-line-${idx + 1}`,
          kind: 'UNPARSED_LINE',
          blocking: false,
          lineNumber: idx + 1,
          message: `Ligne ${idx + 1} non reconnue automatiquement : « ${trimmed.slice(0, 80)} »`
        });
        continue;
      }
      const memberName = nameFirst[1].trim();
      const ext = extractAmountsAndStatus(nameFirst[2]);
      if (ext.totalAmount === null) {
        unparsedLines.push({ lineNumber: idx + 1, rawLine: trimmed });
        ambiguities.push({
          id: `amb-amt-${idx + 1}`,
          kind: 'UNPARSED_LINE',
          blocking: true,
          lineNumber: idx + 1,
          message: `Montant introuvable à la ligne ${idx + 1} pour « ${memberName} ».`
        });
        continue;
      }
      rawEntries.push({
        lineNumber: idx + 1,
        rawLine: trimmed,
        memberName,
        canonicalMemberKey: normalizeMemberKey(memberName),
        totalAmount: ext.totalAmount,
        explicitBase: ext.explicitBase,
        explicitFee: ext.explicitFee,
        status: ext.status
      });
      continue;
    }

    const memberName = sepMatch[1].replace(/[✅❌👍✓]/g, '').trim();
    const ext = extractAmountsAndStatus(sepMatch[2]);
    if (!memberName || ext.totalAmount === null) {
      unparsedLines.push({ lineNumber: idx + 1, rawLine: trimmed });
      ambiguities.push({
        id: `amb-parse-${idx + 1}`,
        kind: 'UNPARSED_LINE',
        blocking: true,
        lineNumber: idx + 1,
        message: `Montant incertain à la ligne ${idx + 1} (« ${trimmed.slice(0, 60)} »).`
      });
      continue;
    }
    rawEntries.push({
      lineNumber: idx + 1,
      rawLine: trimmed,
      memberName,
      canonicalMemberKey: normalizeMemberKey(memberName),
      totalAmount: ext.totalAmount,
      explicitBase: ext.explicitBase,
      explicitFee: ext.explicitFee,
      status: ext.status
    });
  }

  // Infer modal base amount across paid positive lines (e.g. majority at 5000 vs some 5100)
  const positiveAmounts = rawEntries.filter(e => e.totalAmount > 0).map(e => e.explicitBase ?? e.totalAmount);
  let modalBaseAmount: number | null = options.expectedBaseAmount ?? null;
  if (modalBaseAmount === null && positiveAmounts.length) {
    // Prefer round bases (multiples of 100 or 500) that divide/underlie small surcharges (e.g. 5000 under 5100)
    const roundedCounts = new Map<number, number>();
    for (const amt of positiveAmounts) {
      const floor500 = Math.floor(amt / 500) * 500;
      const candidate = amt - floor500 > 0 && amt - floor500 <= Math.max(500, floor500 * 0.1) ? floor500 : amt;
      roundedCounts.set(candidate, (roundedCounts.get(candidate) ?? 0) + 1);
    }
    modalBaseAmount = [...roundedCounts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
  }

  // Detect modal fee unit (e.g. 5100 - 5000 = 100)
  const inferredFees = rawEntries
    .map(e => {
      if (e.explicitFee !== null) return e.explicitFee;
      if (modalBaseAmount && e.totalAmount > modalBaseAmount && e.totalAmount - modalBaseAmount <= Math.max(1000, modalBaseAmount * 0.15)) {
        return e.totalAmount - modalBaseAmount;
      }
      return 0;
    })
    .filter(f => f > 0);
  const feeFreq = new Map<number, number>();
  for (const f of inferredFees) feeFreq.set(f, (feeFreq.get(f) ?? 0) + 1);
  const detectedFeeUnit = [...feeFreq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;

  // Build final entries with fee split & ambiguity flags (no silent overwrite of ambiguous lines)
  const seenKeys = new Map<string, number>();
  const entries: WhatsAppParsedEntry[] = rawEntries.map(r => {
    seenKeys.set(r.canonicalMemberKey, (seenKeys.get(r.canonicalMemberKey) ?? 0) + 1);
    let baseAmount = r.totalAmount;
    let feeAmount = 0;
    let feeDetected = false;
    let ambiguous = false;
    let ambiguityReason: string | undefined;

    if (r.explicitBase !== null && r.explicitFee !== null) {
      baseAmount = r.explicitBase;
      feeAmount = r.explicitFee;
      feeDetected = feeAmount > 0;
    } else if (modalBaseAmount && r.totalAmount > modalBaseAmount) {
      const diff = r.totalAmount - modalBaseAmount;
      if (diff <= Math.max(1000, modalBaseAmount * 0.15)) {
        baseAmount = modalBaseAmount;
        feeAmount = diff;
        feeDetected = true;
        // Flag surcharge as fee candidate when first/mixed for explicit user confirmation
        ambiguous = true;
        ambiguityReason = `${r.memberName} : ${r.totalAmount} = ${modalBaseAmount} cotisation + ${diff} frais de retrait ?`;
        ambiguities.push({
          id: `amb-fee-${r.lineNumber}`,
          kind: 'FEE_SPLIT',
          blocking: false,
          lineNumber: r.lineNumber,
          memberKey: r.canonicalMemberKey,
          message: ambiguityReason,
          options: [
            { label: `${modalBaseAmount} + ${diff} frais`, baseAmount: modalBaseAmount, feeAmount: diff },
            { label: `${r.totalAmount} cotisation seule (0 frais)`, baseAmount: r.totalAmount, feeAmount: 0 }
          ]
        });
      }
    }

    if ((seenKeys.get(r.canonicalMemberKey) ?? 0) > 1) {
      ambiguous = true;
      ambiguityReason = `Doublon potentiel pour « ${r.memberName} » (ligne ${r.lineNumber}).`;
      ambiguities.push({
        id: `amb-dup-${r.lineNumber}`,
        kind: 'DUPLICATE_MEMBER',
        blocking: true,
        lineNumber: r.lineNumber,
        memberKey: r.canonicalMemberKey,
        message: ambiguityReason
      });
    }

    return {
      rawLine: r.rawLine,
      lineNumber: r.lineNumber,
      memberName: r.memberName,
      canonicalMemberKey: r.canonicalMemberKey,
      totalAmount: r.totalAmount,
      baseAmount,
      feeAmount,
      feeDetected,
      status: r.status,
      ambiguous,
      ambiguityReason
    };
  });

  if (entries.length > 0 && beneficiaries.length === 0) {
    ambiguities.push({
      id: 'amb-no-beneficiary',
      kind: 'MISSING_BENEFICIARY',
      blocking: false,
      message: `Aucun bénéficiaire détecté dans « ${sessionTitle} ». Renseignez le bénéficiaire si la séance a déjà eu lieu.`
    });
  }

  const parsedCount = entries.length;
  const skippedCount = unparsedLines.length;
  const confidence = parsedCount === 0 ? 0 : Math.round((parsedCount / (parsedCount + skippedCount)) * 100) / 100;

  return {
    sessionTitle,
    sessionDate,
    rawText,
    modalBaseAmount,
    detectedFeeUnit,
    rubricName,
    entries,
    beneficiaries,
    ambiguities,
    needsHumanConfirmation: true,
    confidence,
    unparsedLines
  };
}

export function parseWhatsAppTontineBatch(rawText: string, options: { expectedBaseAmount?: number; defaultRubricName?: string } = {}): WhatsAppBatchParseResult {
  const sections = splitSections(rawText);
  const sessions = (sections.length ? sections : [rawText]).map(sec => parseWhatsAppTontineMessage(sec, options)).filter(s => s.entries.length > 0 || s.beneficiaries.length > 0);
  const memberMap = new Map<string, { key: string; displayName: string; aliases: Set<string> }>();
  const allBeneficiaries: WhatsAppBeneficiaryRecord[] = [];
  const allAmbiguities: WhatsAppAmbiguity[] = [];
  let totalCollected = 0;
  let totalFees = 0;

  for (const session of sessions) {
    for (const e of session.entries) {
      totalCollected += e.baseAmount;
      totalFees += e.feeAmount;
      const existing = memberMap.get(e.canonicalMemberKey);
      if (!existing) memberMap.set(e.canonicalMemberKey, { key: e.canonicalMemberKey, displayName: e.memberName, aliases: new Set([e.memberName]) });
      else existing.aliases.add(e.memberName);
    }
    for (const b of session.beneficiaries) {
      allBeneficiaries.push(b);
      if (!memberMap.has(b.canonicalMemberKey)) {
        memberMap.set(b.canonicalMemberKey, { key: b.canonicalMemberKey, displayName: b.memberName, aliases: new Set([b.memberName]) });
      }
    }
    allAmbiguities.push(...session.ambiguities);
  }

  const modalBase = sessions.find(s => s.modalBaseAmount !== null)?.modalBaseAmount ?? options.expectedBaseAmount ?? 0;
  const maxFee = Math.max(0, ...sessions.map(s => s.detectedFeeUnit));
  const rubrics = [{
    key: 'tontine-principale',
    name: options.defaultRubricName?.trim() || (modalBase > 0 ? `Tontine ${modalBase}` : 'Tontine'),
    defaultAmount: modalBase,
    hasFee: maxFee > 0,
    feeAmount: maxFee
  }];

  return {
    members: [...memberMap.values()].map(m => ({ key: m.key, displayName: m.displayName, aliases: [...m.aliases] })),
    rubrics,
    sessions,
    beneficiaries: allBeneficiaries,
    ambiguities: allAmbiguities,
    needsHumanConfirmation: true,
    totalCollected,
    totalFees
  };
}
