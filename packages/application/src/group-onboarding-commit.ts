import type { Group, MeetingSession, Membership, RubricDefinition, RubricOperatingModel } from '../../contracts/src/index.js';

export type MembershipLike = Membership & { displayName?: string };

export interface OnboardingDraftEntry {
  rawLine?: string;
  lineNumber?: number;
  memberName: string;
  canonicalMemberKey: string;
  totalAmount?: number;
  baseAmount: number;
  feeAmount?: number;
  status?: 'PAID' | 'UNPAID' | 'LATE' | 'ABSENT' | 'PROMISED';
  ambiguous?: boolean;
}

export interface OnboardingDraftSession {
  id: string;
  sessionTitle: string;
  sessionDate?: string;
  rubricKey?: string;
  closed?: boolean;
  entries: OnboardingDraftEntry[];
  beneficiaries?: Array<{
    sessionLabel?: string;
    memberName: string;
    canonicalMemberKey: string;
    status: 'SERVED' | 'UPCOMING';
    amount?: number;
  }>;
}

export interface OnboardingDraft {
  draftId: string;
  groupName?: string;
  openingBalance?: number | null;
  openingBalanceMode?: 'PAST_SESSIONS_PLUS_ADJUSTMENT' | 'EXPLICIT_OPENING_ONLY';
  members: Array<{ key: string; displayName: string }>;
  rubrics: Array<{ key: string; name: string; defaultAmount?: number; hasFee?: boolean; feeAmount?: number }>;
  sessions: OnboardingDraftSession[];
  beneficiaries?: Array<{
    sessionLabel?: string;
    memberName: string;
    canonicalMemberKey: string;
    status: 'SERVED' | 'UPCOMING';
    amount?: number;
  }>;
  ambiguities?: Array<{ id: string; blocking?: boolean; resolved?: boolean; message: string }>;
}

export interface CanonicalOnboardingApp {
  activeGroup(): string | undefined;
  listGroups?(): Promise<Group[]>;
  listMembers(): Promise<MembershipLike[]>;
  addMember(displayName: string): Promise<MembershipLike>;
  listRubrics(): Promise<RubricDefinition[]>;
  createRubric(input: { name: string; writtenRule?: string; observedPractice?: string; model: RubricOperatingModel }): Promise<RubricDefinition>;
  listMeetings(): Promise<MeetingSession[]>;
  openMeeting(input: string | { title?: string; scheduledAt?: string; location?: string; theme?: string; dressCode?: string }): Promise<MeetingSession>;
  closeMeeting(meetingId: string): Promise<MeetingSession>;
  setFinancialCellTarget(input: { meetingId: string; membershipId: string; rubricId: string; targetAmount: number; currentAmount?: number; currentVersion?: number; reason?: string; deferSync?: boolean; idempotencyKey?: string }): Promise<any>;
  declareMeetingBeneficiary(meetingId: string, input: { membershipId: string; rubricId?: string; amount: number; currency?: string; note?: string }): Promise<any>;
  recordOpeningBalance(amount: number, note: string, idempotencyKey?: string): Promise<any>;
  ledger?(): Promise<any>;
}

export interface OnboardingCheckpointState {
  draftId: string;
  groupId: string;
  completedKeys: string[];
  memberIdsByKey: Record<string, string>;
  rubricIdsByKey: Record<string, string>;
  meetingIdsByKey: Record<string, string>;
  updatedAt: string;
}

export interface OnboardingCheckpointStore {
  load(key: string): OnboardingCheckpointState | null;
  save(key: string, state: OnboardingCheckpointState): void;
}

export interface CommitOnboardingOptions {
  checkpointStore?: OnboardingCheckpointStore;
  closeImportedSessions?: boolean;
  onProgress?: (message: string) => void;
  abortAfterCells?: number;
}

export interface CommitOnboardingResult {
  groupId: string;
  draftId: string;
  createdMembers: number;
  createdRubrics: number;
  openedMeetings: number;
  appliedCells: number;
  declaredBeneficiaries: number;
  openingBalancePosted: number;
  skippedSteps: number;
  completed: boolean;
}

const DEFAULT_MODEL: RubricOperatingModel = {
  ruleRealityStatus: 'ALIGNED',
  targetMode: 'OPEN',
  mandatoryForAbsentees: false,
  shortfallHandling: 'LEAVE_SHORT',
  payoutMode: 'COLLECTED_ONLY',
  immediateFullPayout: false
};

const norm = (value: string): string =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

function defaultCheckpointStore(): OnboardingCheckpointStore {
  return {
    load(key: string): OnboardingCheckpointState | null {
      try {
        if (typeof localStorage === 'undefined') return null;
        const raw = localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as OnboardingCheckpointState) : null;
      } catch {
        return null;
      }
    },
    save(key: string, state: OnboardingCheckpointState): void {
      try {
        if (typeof localStorage === 'undefined') return;
        localStorage.setItem(key, JSON.stringify(state));
      } catch {}
    }
  };
}

function validateBeforeCommit(draft: OnboardingDraft): { importedNet: number; openingDelta: number } {
  const unresolvedBlocking = (draft.ambiguities ?? []).filter(a => a.blocking && !a.resolved);
  if (unresolvedBlocking.length > 0) {
    throw new Error('PARTIAL_AMBIGUITY_BLOCKED:' + unresolvedBlocking.map(a => a.message).join(' | '));
  }

  const sessions = draft.sessions ?? [];
  const totalBaseCollected = sessions.reduce(
    (sum, s) => sum + (s.entries ?? []).reduce((n, e) => n + Math.max(0, Math.round(Number(e.baseAmount ?? 0))), 0),
    0
  );
  const totalServedOut = sessions.reduce(
    (sum, s) => sum + (s.beneficiaries ?? []).filter(b => b.status === 'SERVED').reduce((n, b) => n + Math.max(0, Math.round(Number(b.amount ?? 0))), 0),
    0
  );
  const importedNet = totalBaseCollected - totalServedOut;

  const mode = draft.openingBalanceMode ?? 'PAST_SESSIONS_PLUS_ADJUSTMENT';
  const hasSessionEntries = totalBaseCollected > 0;
  if (mode === 'EXPLICIT_OPENING_ONLY' && hasSessionEntries) {
    throw new Error('OPENING_BALANCE_DOUBLE_COUNT_RISK');
  }

  let openingDelta = 0;
  if (draft.openingBalance !== null && draft.openingBalance !== undefined) {
    const declared = Math.round(Number(draft.openingBalance));
    if (!Number.isSafeInteger(declared) || declared < 0) throw new Error('INVALID_OPENING_BALANCE');
    if (mode === 'EXPLICIT_OPENING_ONLY') {
      openingDelta = declared;
    } else {
      if (declared < importedNet) {
        throw new Error('OPENING_BALANCE_RECONCILIATION_MISMATCH');
      }
      openingDelta = declared - importedNet;
    }
  }
  return { importedNet, openingDelta };
}

export async function commitGroupOnboardingDraft(
  app: CanonicalOnboardingApp,
  draft: OnboardingDraft,
  options: CommitOnboardingOptions = {}
): Promise<CommitOnboardingResult> {
  const groupId = app.activeGroup();
  if (!groupId) throw new Error('ACTIVE_GROUP_REQUIRED');

  const { openingDelta } = validateBeforeCommit(draft);
  const store = options.checkpointStore ?? defaultCheckpointStore();
  const cpKey = `onboard:checkpoint:${groupId}:${draft.draftId}`;
  const checkpoint: OnboardingCheckpointState = store.load(cpKey) ?? {
    draftId: draft.draftId,
    groupId,
    completedKeys: [],
    memberIdsByKey: {},
    rubricIdsByKey: {},
    meetingIdsByKey: {},
    updatedAt: new Date().toISOString()
  };
  const doneSet = new Set(checkpoint.completedKeys);
  const markDone = (stepKey: string) => {
    doneSet.add(stepKey);
    checkpoint.completedKeys = [...doneSet];
    checkpoint.updatedAt = new Date().toISOString();
    store.save(cpKey, checkpoint);
  };

  let createdMembers = 0;
  let createdRubrics = 0;
  let openedMeetings = 0;
  let appliedCells = 0;
  let declaredBeneficiaries = 0;
  let openingBalancePosted = 0;
  let skippedSteps = 0;

  // 1. Canonical members
  options.onProgress?.('Synchronisation des membres…');
  const existingMembers = await app.listMembers();
  const memberByNorm = new Map(existingMembers.map(m => [norm(m.displayName ?? ''), m]));
  for (const m of draft.members ?? []) {
    const key = norm(m.key || m.displayName);
    if (!key) continue;
    if (checkpoint.memberIdsByKey[key]) {
      skippedSteps++;
      continue;
    }
    const existing = memberByNorm.get(norm(m.displayName));
    if (existing) {
      checkpoint.memberIdsByKey[key] = existing.id;
      store.save(cpKey, checkpoint);
      skippedSteps++;
      continue;
    }
    const created = await app.addMember(m.displayName);
    memberByNorm.set(norm(created.displayName ?? m.displayName), created);
    checkpoint.memberIdsByKey[key] = created.id;
    createdMembers++;
    markDone(`member:${key}`);
  }

  // 2. Canonical rubrics
  options.onProgress?.('Préparation des rubriques…');
  const existingRubrics = await app.listRubrics();
  const rubricByNorm = new Map(existingRubrics.map(r => [norm(r.name), r]));
  const rubricInput = draft.rubrics?.length ? draft.rubrics : [{ key: 'tontine-principale', name: 'Tontine', hasFee: false, feeAmount: 0 }];
  for (const r of rubricInput) {
    const rKey = norm(r.key || r.name) || 'tontine-principale';
    if (!checkpoint.rubricIdsByKey[rKey]) {
      const existing = rubricByNorm.get(norm(r.name));
      if (existing) {
        checkpoint.rubricIdsByKey[rKey] = existing.id;
        store.save(cpKey, checkpoint);
        skippedSteps++;
      } else {
        const created = await app.createRubric({
          name: r.name,
          writtenRule: `Import initial ${draft.draftId}`,
          observedPractice: `Montant usuel ${Number(r.defaultAmount ?? 0)} XAF`,
          model: DEFAULT_MODEL
        });
        rubricByNorm.set(norm(created.name), created);
        checkpoint.rubricIdsByKey[rKey] = created.id;
        createdRubrics++;
        markDone(`rubric:${rKey}`);
      }
    } else {
      skippedSteps++;
    }
  }

  // Optional withdrawal fee rubric if any session entry has feeAmount > 0
  const hasAnyFees = (draft.sessions ?? []).some(s => (s.entries ?? []).some(e => Number(e.feeAmount ?? 0) > 0));
  if (hasAnyFees && !checkpoint.rubricIdsByKey['frais-retrait']) {
    const existingFee = rubricByNorm.get(norm('Frais de retrait'));
    if (existingFee) {
      checkpoint.rubricIdsByKey['frais-retrait'] = existingFee.id;
      store.save(cpKey, checkpoint);
      skippedSteps++;
    } else {
      const createdFee = await app.createRubric({
        name: 'Frais de retrait',
        writtenRule: 'Frais annexes détectés lors de l’import initial',
        model: DEFAULT_MODEL
      });
      checkpoint.rubricIdsByKey['frais-retrait'] = createdFee.id;
      createdRubrics++;
      markDone('rubric:frais-retrait');
    }
  }

  // 3. Canonical meetings, financial cells, beneficiaries
  options.onProgress?.('Création des séances et saisie canonique…');
  const existingMeetings = await app.listMeetings();
  const meetingByNorm = new Map(existingMeetings.map(m => [norm(m.title), m]));
  const ledgerState = app.ledger ? await app.ledger().catch(() => null) : null;
  const revisionByCell = new Map<string, { amount: number; version: number }>();
  for (const rev of ledgerState?.cellRevisions ?? []) {
    revisionByCell.set(JSON.stringify([rev.meetingId, rev.membershipId, rev.rubricId]), {
      amount: Number(rev.amount ?? 0),
      version: Number(rev.version ?? 0)
    });
  }

  for (let sIdx = 0; sIdx < (draft.sessions ?? []).length; sIdx++) {
    const session = draft.sessions[sIdx];
    const sKey = session.id || `sess-${sIdx + 1}`;
    let meetingId = checkpoint.meetingIdsByKey[sKey];
    if (!meetingId) {
      const existing = meetingByNorm.get(norm(session.sessionTitle));
      if (existing) {
        meetingId = existing.id;
        checkpoint.meetingIdsByKey[sKey] = meetingId;
        store.save(cpKey, checkpoint);
        skippedSteps++;
      } else {
        let isoDate: string | undefined;
        if (session.sessionDate && /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(session.sessionDate)) {
          const [dd, mm, yy] = session.sessionDate.split('/');
          const yyyy = yy.length === 2 ? `20${yy}` : yy;
          isoDate = new Date(`${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}T12:00:00.000Z`).toISOString();
        }
        const createdMeeting = await app.openMeeting({
          title: session.sessionTitle,
          ...(isoDate ? { scheduledAt: isoDate } : {})
        });
        meetingId = createdMeeting.id;
        meetingByNorm.set(norm(createdMeeting.title), createdMeeting);
        checkpoint.meetingIdsByKey[sKey] = meetingId;
        openedMeetings++;
        markDone(`meeting:${sKey}`);
      }
    }

    const rKey = norm(session.rubricKey || rubricInput[0].key || rubricInput[0].name) || 'tontine-principale';
    const primaryRubricId = checkpoint.rubricIdsByKey[rKey] ?? Object.values(checkpoint.rubricIdsByKey)[0];
    const feeRubricId = checkpoint.rubricIdsByKey['frais-retrait'];

    for (const entry of session.entries ?? []) {
      const mKey = norm(entry.canonicalMemberKey || entry.memberName);
      const membershipId = checkpoint.memberIdsByKey[mKey];
      if (!membershipId || !primaryRubricId) continue;

      const baseAmount = Math.max(0, Math.round(Number(entry.baseAmount ?? 0)));
      const cellIntentId = `cell-target:onboard:${groupId}:cell:${sKey}:${mKey}:${primaryRubricId}`;
      if (doneSet.has(cellIntentId)) {
        skippedSteps++;
      } else {
        if (options.abortAfterCells !== undefined && appliedCells >= options.abortAfterCells) {
          throw new Error('SIMULATED_MID_COMMIT_CRASH');
        }
        const currentCell = revisionByCell.get(JSON.stringify([meetingId, membershipId, primaryRubricId])) ?? { amount: 0, version: 0 };
        const res = await app.setFinancialCellTarget({
          meetingId,
          membershipId,
          rubricId: primaryRubricId,
          targetAmount: baseAmount,
          currentAmount: currentCell.amount,
          currentVersion: currentCell.version,
          reason: `[ONBOARDING_CANONICAL] ${session.sessionTitle}`,
          idempotencyKey: cellIntentId
        });
        revisionByCell.set(JSON.stringify([meetingId, membershipId, primaryRubricId]), {
          amount: baseAmount,
          version: Number(res?.cellVersion ?? currentCell.version + 1)
        });
        appliedCells++;
        markDone(cellIntentId);
      }

      const feeAmt = Math.max(0, Math.round(Number(entry.feeAmount ?? 0)));
      if (feeAmt > 0 && feeRubricId) {
        const feeIntentId = `cell-target:onboard:${groupId}:fee:${sKey}:${mKey}:${feeRubricId}`;
        if (doneSet.has(feeIntentId)) {
          skippedSteps++;
        } else {
          const curFee = revisionByCell.get(JSON.stringify([meetingId, membershipId, feeRubricId])) ?? { amount: 0, version: 0 };
          const resFee = await app.setFinancialCellTarget({
            meetingId,
            membershipId,
            rubricId: feeRubricId,
            targetAmount: feeAmt,
            currentAmount: curFee.amount,
            currentVersion: curFee.version,
            reason: `[ONBOARDING_FEE] ${session.sessionTitle}`,
            idempotencyKey: feeIntentId
          });
          revisionByCell.set(JSON.stringify([meetingId, membershipId, feeRubricId]), {
            amount: feeAmt,
            version: Number(resFee?.cellVersion ?? curFee.version + 1)
          });
          appliedCells++;
          markDone(feeIntentId);
        }
      }
    }

    for (const ben of session.beneficiaries ?? []) {
      const mKey = norm(ben.canonicalMemberKey || ben.memberName);
      const membershipId = checkpoint.memberIdsByKey[mKey];
      if (!membershipId) continue;
      if (ben.status === 'SERVED') {
        const benIntentId = `onboard:${groupId}:ben:${sKey}:${mKey}`;
        if (doneSet.has(benIntentId)) {
          skippedSteps++;
        } else {
          const amount = Math.max(0, Math.round(Number(ben.amount ?? 0)));
          await app.declareMeetingBeneficiary(meetingId, {
            membershipId,
            rubricId: primaryRubricId,
            amount,
            currency: 'XAF',
            note: `Bénéficiaire importé (${session.sessionTitle})`
          });
          declaredBeneficiaries++;
          markDone(benIntentId);
        }
      }
    }

    if ((session.closed || options.closeImportedSessions) && !doneSet.has(`close:${sKey}`)) {
      await app.closeMeeting(meetingId).catch(() => null);
      markDone(`close:${sKey}`);
    }
  }

  // 4. Explicit reconciled opening balance delta (only positive non-double-counted delta)
  if (openingDelta > 0) {
    const openIntentId = `onboard:${groupId}:opening:${draft.draftId}`;
    if (doneSet.has(openIntentId)) {
      skippedSteps++;
    } else {
      await app.recordOpeningBalance(
        openingDelta,
        `Reprise initiale réconciliée (${draft.draftId})`,
        openIntentId
      );
      openingBalancePosted = openingDelta;
      markDone(openIntentId);
    }
  }

  options.onProgress?.('Transfert canonique terminé sans doublon.');
  return {
    groupId,
    draftId: draft.draftId,
    createdMembers,
    createdRubrics,
    openedMeetings,
    appliedCells,
    declaredBeneficiaries,
    openingBalancePosted,
    skippedSteps,
    completed: true
  };
}
