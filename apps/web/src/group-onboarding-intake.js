import { normalizeMemberKey, parseWhatsAppTontineBatch } from '../../../packages/imports/src/index.js';
import { commitGroupOnboardingDraft } from '../../../packages/application/src/group-onboarding-commit.js';
import { mountRegisterCaptureUI } from './register-capture-ui.js';
import { mountVoiceOnboardingUI } from './voice-onboarding-ui.js';

const STORAGE_PREFIX = 'eco.onboardingDraft.v1:';
const el = (tag, text, className) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (className) n.className = className;
  return n;
};

function createEmptyDraft() {
  return {
    draftId: `onboard_${Date.now().toString(36)}`,
    groupName: '',
    kind: 'rotating_tontine',
    cadence: 'MONTHLY',
    openingBalance: null,
    openingBalanceMode: 'PAST_SESSIONS_PLUS_ADJUSTMENT',
    members: [],
    rubrics: [],
    sessions: [],
    beneficiaries: [],
    ambiguities: [],
    sources: []
  };
}

export function mountGroupOnboardingIntake({
  host,
  app,
  addRubric = () => {},
  invalidate = () => {},
  toast = () => {},
  tx = fr => fr,
  onDraftChanged = () => {}
}) {
  if (!host) return null;
  host.replaceChildren();

  const scopeKey = () => STORAGE_PREFIX + encodeURIComponent(String(app?.currentActor?.() || 'anon')) + ':' + encodeURIComponent(String(app?.currentTenant?.() || 'local'));
  const loadDraft = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(scopeKey()) || 'null');
      return saved && typeof saved === 'object' ? { ...createEmptyDraft(), ...saved } : createEmptyDraft();
    } catch {
      return createEmptyDraft();
    }
  };
  let currentScope = scopeKey();
  let lastCommitMessage = '';
  let lastCommitGroupId = '';
  let draft = loadDraft();
  const saveDraft = () => {
    try { localStorage.setItem(scopeKey(), JSON.stringify(draft)); } catch {}
    window.__ecoOnboardingDraft = draft;
    onDraftChanged(draft);
  };

  const title = el('h3', tx('Création assistée de votre groupe (messages, cahier ou voix)', 'Guided group setup (messages, paper register or voice)'));
  const hint = el('p', tx('Choisissez une ou plusieurs méthodes ci-dessous : vous pouvez commencer par une photo ou un message WhatsApp et finir à la voix. Rien n’est écrit en caisse avant votre confirmation.', 'Combine any method below: start with a photo or WhatsApp message and finish by voice. Nothing touches the ledger before your confirmation.'), 'hint');

  const btnRow = el('div', undefined, 'actions onboarding-intake-triggers');
  const waBtn = el('button', tx('Coller un message (WhatsApp par exemple)', 'Paste a message (e.g. WhatsApp)'), 'secondary eco-touch-btn');
  waBtn.type = 'button';
  waBtn.id = 'onboardingWhatsappBtn';

  const camBtn = el('button', tx('Montrer mon cahier', 'Show my register'), 'secondary eco-touch-btn');
  camBtn.type = 'button';
  camBtn.id = 'onboardingRegisterBtn';

  const voiceBtn = el('button', tx('Tout faire à la voix', 'Do everything by voice'), 'secondary eco-touch-btn');
  voiceBtn.type = 'button';
  voiceBtn.id = 'onboardingVoiceBtn';

  btnRow.append(waBtn, camBtn, voiceBtn);

  // 1. WhatsApp / message paste panel
  const waPanel = el('section', undefined, 'panel compact stack');
  waPanel.id = 'whatsappIntakeSection';
  waPanel.hidden = true;
  const waText = document.createElement('textarea');
  waText.id = 'whatsappPasteInput';
  waText.rows = 6;
  waText.placeholder = tx(
    'Exemple :\nSéance 01/11/2026\n1. Maman Marie : 5100\n2. Papa Paul : 5000\n3. Jeanne : 5000\nBénéficiaire : Maman Marie',
    'Example:\nSession 01/11/2026\n1. Maman Marie : 5100\n2. Papa Paul : 5000\nBeneficiary : Maman Marie'
  );
  const waOpts = el('div', undefined, 'form-grid');
  const waRubricInput = document.createElement('input');
  waRubricInput.id = 'whatsappDefaultRubric';
  waRubricInput.placeholder = tx('Nom de la tontine / rubrique (ex. Tontine 5 000)', 'Rubric name (e.g. Tontine 5000)');
  const waBaseInput = document.createElement('input');
  waBaseInput.id = 'whatsappExpectedBase';
  waBaseInput.type = 'number';
  waBaseInput.min = '0';
  waBaseInput.placeholder = tx('Part habituelle (ex. 5000) · facultatif', 'Typical share (e.g. 5000)');
  waOpts.append(waRubricInput, waBaseInput);

  const waParseBtn = el('button', tx('Analyser les séances collées', 'Analyze pasted sessions'), 'primary eco-touch-btn');
  waParseBtn.type = 'button';
  waParseBtn.id = 'whatsappParseBtn';
  waPanel.append(el('strong', tx('Collez un ou plusieurs messages de séances', 'Paste one or more session messages')), waText, waOpts, waParseBtn);

  // 2. Register camera / screenshots / video panel
  const regPanel = el('section', undefined, 'panel compact stack');
  regPanel.id = 'registerCaptureSection';
  regPanel.hidden = true;
  const regHost = el('div');
  regPanel.append(el('strong', tx('Filmez votre cahier, prenez des photos ou importez des captures d’écran', 'Film your register, take photos or pick screenshots')), regHost);

  // 3. Voice guided onboarding panel
  const voicePanel = el('section', undefined, 'panel compact stack');
  voicePanel.id = 'voiceOnboardingSection';
  voicePanel.hidden = true;
  const voiceHost = el('div');
  voicePanel.append(el('strong', tx('Assistant vocal pas-à-pas (hors ligne possible)', 'Step-by-step voice assistant')), voiceHost);

  // Unified editable preview + form sync + commit host slot
  const previewBox = el('section', undefined, 'panel compact stack');
  previewBox.id = 'onboardingUnifiedPreview';
  const commitSlot = el('div');
  commitSlot.id = 'onboardingCommitHost';

  const mergeBatchIntoDraft = (batch, sourceLabel) => {
    lastCommitMessage = '';
    lastCommitGroupId = '';
    draft.sources = [...new Set([...(draft.sources || []), sourceLabel])];
    const memberByKey = new Map((draft.members || []).map(m => [m.key, m]));
    for (const m of batch.members || []) {
      if (!memberByKey.has(m.key)) memberByKey.set(m.key, { key: m.key, displayName: m.displayName });
    }
    draft.members = [...memberByKey.values()];

    const rubricByKey = new Map((draft.rubrics || []).map(r => [r.key, r]));
    for (const r of batch.rubrics || []) {
      if (!rubricByKey.has(r.key)) rubricByKey.set(r.key, { ...r });
    }
    draft.rubrics = [...rubricByKey.values()];

    const rubricKey = batch.rubrics?.[0]?.key || 'tontine-principale';
    for (const s of batch.sessions || []) {
      draft.sessions.push({
        id: `sess_${draft.sessions.length + 1}_${Date.now().toString(36)}`,
        sessionTitle: s.sessionTitle,
        sessionDate: s.sessionDate,
        rubricKey,
        entries: s.entries,
        beneficiaries: s.beneficiaries
      });
      for (const b of s.beneficiaries || []) draft.beneficiaries.push(b);
    }
    for (const a of batch.ambiguities || []) {
      if (!draft.ambiguities.some(x => x.id === a.id && x.message === a.message)) {
        draft.ambiguities.push({ ...a, resolved: false });
      }
    }
    saveDraft();
    renderPreview();
  };

  const renderPreview = () => {
    saveDraft();
    previewBox.replaceChildren();
    const hasContent = Boolean(draft.groupName || draft.members.length || draft.rubrics.length || draft.sessions.length);
    if (!hasContent) {
      previewBox.append(el('p', tx('Aucun brouillon importé pour le moment. Utilisez un des 3 boutons ci-dessus ou continuez l’étape manuellement.', 'No imported draft yet. Use one of the 3 options above or continue manually.'), 'hint'));
      previewBox.append(commitSlot);
      return;
    }

    previewBox.append(el('h4', tx(`Brouillon unifié : ${draft.members.length} membre(s) · ${draft.rubrics.length} rubrique(s) · ${draft.sessions.length} séance(s)`, `Unified draft: ${draft.members.length} member(s) · ${draft.rubrics.length} rubric(s) · ${draft.sessions.length} session(s)`)));

    // Quick add beneficiary & opening balance row
    const benForm = el('div', undefined, 'form-grid');
    const benName = document.createElement('input');
    benName.placeholder = tx('Nom du bénéficiaire à ajouter', 'Beneficiary name to add');
    const benStatus = document.createElement('select');
    benStatus.innerHTML = `<option value="SERVED">${tx('Déjà servi (séance passée)', 'Already served (past)')}</option><option value="UPCOMING">${tx('À venir (prochain tour)', 'Upcoming turn')}</option>`;
    const benSess = document.createElement('input');
    benSess.placeholder = tx('Séance (ex. Séance 1)', 'Session label');
    const benAddBtn = el('button', tx('+ Signaler bénéficiaire', '+ Add beneficiary'), 'secondary');
    benAddBtn.type = 'button';
    benAddBtn.onclick = () => {
      const name = benName.value.trim();
      if (!name) return;
      const key = normalizeMemberKey(name);
      if (!draft.members.some(m => m.key === key)) draft.members.push({ key, displayName: name });
      draft.beneficiaries.push({
        sessionLabel: benSess.value.trim() || tx('Tour planifié', 'Planned turn'),
        memberName: name,
        canonicalMemberKey: key,
        status: benStatus.value
      });
      benName.value = '';
      renderPreview();
    };
    benForm.append(benName, benStatus, benSess, benAddBtn);
    previewBox.append(benForm);

    // Opening balance reconciliation field
    const balRow = el('div', undefined, 'form-grid');
    const balInput = document.createElement('input');
    balInput.type = 'number';
    balInput.min = '0';
    balInput.id = 'onboardingOpeningBalance';
    balInput.value = draft.openingBalance === null ? '' : String(draft.openingBalance);
    balInput.placeholder = tx('Solde de reprise connu (F CFA, facultatif)', 'Known opening balance (optional)');
    balInput.onchange = () => {
      draft.openingBalance = balInput.value.trim() === '' ? null : Math.max(0, Math.round(Number(balInput.value) || 0));
      saveDraft();
    };
    const balMode = document.createElement('select');
    balMode.innerHTML = `<option value="PAST_SESSIONS_PLUS_ADJUSTMENT">${tx('Séances importées + ajustement d’ouverture', 'Imported sessions + opening adjustment')}</option><option value="EXPLICIT_OPENING_ONLY">${tx('Solde de reprise seul (pas d’historique détaillé)', 'Opening balance only')}</option>`;
    balMode.value = draft.openingBalanceMode || 'PAST_SESSIONS_PLUS_ADJUSTMENT';
    balMode.onchange = () => {
      draft.openingBalanceMode = balMode.value;
      saveDraft();
    };
    balRow.append(balInput, balMode);
    previewBox.append(balRow);

    // Members & Rubrics summary
    if (draft.members.length) {
      const mLine = el('p', tx('Membres : ', 'Members: ') + draft.members.map(m => m.displayName).join(', '));
      previewBox.append(mLine);
    }
    if (draft.beneficiaries.length) {
      const bLine = el('p', tx('Bénéficiaires : ', 'Beneficiaries: ') + draft.beneficiaries.map(b => `${b.memberName} (${b.sessionLabel} · ${b.status === 'UPCOMING' ? tx('à venir', 'upcoming') : tx('servi', 'served')})`).join(' | '));
      previewBox.append(bLine);
    }

    // Open ambiguities list with interactive resolution
    const openAmbiguities = (draft.ambiguities || []).filter(a => !a.resolved);
    if (openAmbiguities.length) {
      const ambWrap = el('div', undefined, 'stack compact');
      ambWrap.append(el('strong', tx(`Points à vérifier avant transfert (${openAmbiguities.length}) :`, `Items to verify (${openAmbiguities.length}):`)));
      for (const amb of openAmbiguities.slice(0, 12)) {
        const card = el('article', undefined, amb.blocking ? 'item truth-notice' : 'item');
        card.append(el('p', amb.message));
        const act = el('div', undefined, 'actions');
        if (Array.isArray(amb.options) && amb.options.length) {
          for (const opt of amb.options) {
            const ob = el('button', opt.label, 'secondary');
            ob.type = 'button';
            ob.onclick = () => {
              for (const s of draft.sessions) {
                for (const e of s.entries) {
                  if (e.lineNumber === amb.lineNumber && e.canonicalMemberKey === amb.memberKey) {
                    if (opt.baseAmount !== undefined) e.baseAmount = opt.baseAmount;
                    if (opt.feeAmount !== undefined) e.feeAmount = opt.feeAmount;
                    e.ambiguous = false;
                  }
                }
              }
              amb.resolved = true;
              renderPreview();
            };
            act.append(ob);
          }
        } else {
          const ignoreBtn = el('button', tx('Confirmer / Ignorer', 'Confirm / Dismiss'), 'secondary');
          ignoreBtn.type = 'button';
          ignoreBtn.onclick = () => {
            amb.resolved = true;
            renderPreview();
          };
          act.append(ignoreBtn);
        }
        card.append(act);
        ambWrap.append(card);
      }
      previewBox.append(ambWrap);
    }

    // Apply onto standard Launch Wizard controls
    const actionsRow = el('div', undefined, 'actions');
    const applyFormBtn = el('button', tx('Appliquer au formulaire de création', 'Apply to creation form'), 'primary eco-touch-btn');
    applyFormBtn.type = 'button';
    applyFormBtn.id = 'onboardingApplyFormBtn';
    applyFormBtn.onclick = () => {
      const originSel = document.getElementById('launchOrigin');
      if (originSel && draft.sessions.length > 0) {
        originSel.value = 'IMPORT_EXISTING';
        originSel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const nameInput = document.getElementById('projectName');
      if (nameInput && draft.groupName) nameInput.value = draft.groupName;
      const kindSel = document.getElementById('groupKind');
      if (kindSel && draft.kind) kindSel.value = draft.kind;
      const cadSel = document.getElementById('cycleCadence');
      if (cadSel && draft.cadence) cadSel.value = draft.cadence;
      const countInput = document.getElementById('expectedMembers');
      if (countInput && draft.members.length > 0) countInput.value = String(draft.members.length);
      for (const r of draft.rubrics) {
        try {
          addRubric({
            plan: {
              name: r.name,
              kind: 'TONTINE',
              contributionMode: 'MONEY',
              participationMode: 'FIXED_SHARE',
              nominalAmount: { amount: Math.max(0, Number(r.defaultAmount || 0)), currency: 'XAF' },
              managementFeePerPayment: Number(r.feeAmount || 0)
            },
            skipFocus: true
          });
        } catch {}
      }
      invalidate();
      toast(tx('Brouillon appliqué au formulaire : vérifiez les étapes et créez le groupe.', 'Draft applied to creation form: verify steps and create group.'));
    };

    const resetBtn = el('button', tx('Vider ce brouillon importé', 'Clear imported draft'), 'link-btn');
    resetBtn.type = 'button';
    resetBtn.onclick = () => {
      lastCommitMessage = '';
      lastCommitGroupId = '';
      draft = createEmptyDraft();
      renderPreview();
    };
    actionsRow.append(applyFormBtn, resetBtn);

    commitSlot.replaceChildren();
    const activeGroupId = app?.activeGroup?.();
    const commitBtn = el('button', tx('Transférer dans le groupe actif', 'Transfer to active group'), 'primary eco-touch-btn');
    commitBtn.type = 'button';
    commitBtn.id = 'onboardingCommitGroupBtn';
    commitBtn.disabled = !activeGroupId;
    const defaultStatusText = activeGroupId ? tx('Prêt à transférer de façon idempotente dans le groupe sélectionné.', 'Ready for idempotent canonical transfer into active group.') : tx('Créez ou sélectionnez d’abord un groupe cible pour activer le transfert des séances.', 'Create or select a target group first to transfer sessions.');
    const commitStatus = el('p', (lastCommitMessage && lastCommitGroupId === String(activeGroupId || '')) ? lastCommitMessage : defaultStatusText, 'hint');
    commitBtn.onclick = async () => {
      if (!app?.activeGroup?.()) return;
      commitBtn.disabled = true;
      try {
        const result = await commitGroupOnboardingDraft(app, draft, {
          onProgress: msg => { commitStatus.textContent = msg; }
        });
        commitStatus.textContent = tx(
          `Transfert réussi : ${result.createdMembers} membre(s), ${result.openedMeetings} séance(s), ${result.appliedCells} saisie(s).`,
          `Transfer complete: ${result.createdMembers} member(s), ${result.openedMeetings} session(s), ${result.appliedCells} cell(s).`
        );
        lastCommitMessage = commitStatus.textContent;
        lastCommitGroupId = String(app?.activeGroup?.() || '');
        toast(commitStatus.textContent);
        window.dispatchEvent(new CustomEvent('eco:onboarding-committed', { detail: result }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        commitStatus.textContent = msg.startsWith('PARTIAL_AMBIGUITY_BLOCKED')
          ? tx('Résolvez d’abord les points à vérifier avant de transférer.', 'Resolve flagged ambiguities before committing.')
          : msg;
        toast(commitStatus.textContent);
      } finally {
        commitBtn.disabled = !app?.activeGroup?.();
      }
    };
    commitSlot.append(commitBtn, commitStatus);
    previewBox.append(actionsRow, commitSlot);
  };

  let registerApi = null;
  let voiceApi = null;

  const showSubPanel = target => {
    waPanel.hidden = target !== 'wa';
    regPanel.hidden = target !== 'reg';
    voicePanel.hidden = target !== 'voice';
    if (target === 'reg' && !registerApi) {
      registerApi = mountRegisterCaptureUI({
        container: regHost,
        scopeId: scopeKey(),
        tx,
        onExtracted: ({ text }) => {
          const batch = parseWhatsAppTontineBatch(text, {
            defaultRubricName: waRubricInput.value.trim() || undefined,
            expectedBaseAmount: waBaseInput.value.trim() ? Number(waBaseInput.value) : undefined
          });
          mergeBatchIntoDraft(batch, 'REGISTER_OCR');
          toast(tx('Texte du cahier extrait et fusionné. Vous pouvez le compléter à la voix.', 'Register text extracted and merged. Complete by voice if needed.'));
        }
      });
    }
    if (target === 'voice' && !voiceApi) {
      voiceApi = mountVoiceOnboardingUI({
        container: voiceHost,
        tx,
        getContextWords: () => [
          ...draft.members.map(m => m.displayName),
          ...draft.rubrics.map(r => r.name)
        ],
        onCommand: cmd => {
          if (cmd.action === 'SET_GROUP_NAME' && cmd.groupName) draft.groupName = cmd.groupName;
          if (cmd.action === 'SET_CADENCE' && cmd.cadence) draft.cadence = cmd.cadence;
          if (cmd.action === 'ADD_MEMBER' && cmd.memberName) {
            const key = normalizeMemberKey(cmd.memberName);
            if (!draft.members.some(m => m.key === key)) draft.members.push({ key, displayName: cmd.memberName });
          }
          if (cmd.action === 'ADD_RUBRIC' && cmd.rubricName) {
            const key = normalizeMemberKey(cmd.rubricName) || `rub_${draft.rubrics.length + 1}`;
            if (!draft.rubrics.some(r => r.key === key)) {
              draft.rubrics.push({ key, name: cmd.rubricName, defaultAmount: cmd.amount || 0, hasFee: false, feeAmount: 0 });
            }
          }
          if (cmd.action === 'SET_BENEFICIARY' && cmd.memberName) {
            const key = normalizeMemberKey(cmd.memberName);
            if (!draft.members.some(m => m.key === key)) draft.members.push({ key, displayName: cmd.memberName });
            draft.beneficiaries.push({ sessionLabel: draft.sessions.at(-1)?.sessionTitle || tx('Séance vocale', 'Voice session'), memberName: cmd.memberName, canonicalMemberKey: key, status: 'SERVED' });
          }
          if (cmd.action === 'RECORD_PAYMENT' && cmd.memberName && cmd.amount !== undefined) {
            const key = normalizeMemberKey(cmd.memberName);
            if (!draft.members.some(m => m.key === key)) draft.members.push({ key, displayName: cmd.memberName });
            let session = draft.sessions.at(-1);
            if (!session) {
              session = { id: `sess_voice_${Date.now().toString(36)}`, sessionTitle: tx('Séance vocale 1', 'Voice session 1'), rubricKey: draft.rubrics[0]?.key || 'tontine-principale', entries: [], beneficiaries: [] };
              draft.sessions.push(session);
            }
            session.entries.push({
              rawLine: cmd.raw,
              lineNumber: session.entries.length + 1,
              memberName: cmd.memberName,
              canonicalMemberKey: key,
              totalAmount: cmd.amount,
              baseAmount: cmd.amount,
              feeAmount: 0,
              feeDetected: false,
              status: 'PAID',
              ambiguous: false
            });
          }
          renderPreview();
        }
      });
    }
  };

  waBtn.onclick = () => showSubPanel('wa');
  camBtn.onclick = () => showSubPanel('reg');
  voiceBtn.onclick = () => showSubPanel('voice');

  waParseBtn.onclick = () => {
    const raw = waText.value.trim();
    if (!raw) {
      toast(tx('Collez d’abord le texte d’au moins une séance.', 'Paste at least one session message first.'));
      return;
    }
    const baseVal = waBaseInput.value.trim() ? Number(waBaseInput.value) : undefined;
    const batch = parseWhatsAppTontineBatch(raw, {
      defaultRubricName: waRubricInput.value.trim() || undefined,
      expectedBaseAmount: Number.isFinite(baseVal) ? baseVal : undefined
    });
    mergeBatchIntoDraft(batch, 'WHATSAPP_PASTE');
    toast(tx(`Analyse terminée : ${batch.members.length} membre(s) et ${batch.sessions.length} séance(s) détectés.`, `Analysis done: ${batch.members.length} member(s), ${batch.sessions.length} session(s).`));
  };

  host.append(title, hint, btnRow, waPanel, regPanel, voicePanel, previewBox);
  renderPreview();

  // Check if opened via Web Share Target (/?ecoShareIntake=1)
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('ecoShareIntake') === '1') {
    void fetch('/__eco_pending_share_intake__', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(async payload => {
        if (!payload) return;
        if (payload.text) {
          showSubPanel('wa');
          waText.value = [payload.title, payload.text, payload.url].filter(Boolean).join('\n');
          waParseBtn.click();
        }
        if (Array.isArray(payload.files) && payload.files.length) {
          showSubPanel('reg');
          const restored = payload.files.map(f => {
            const bin = atob(f.base64 || '');
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            return new File([bytes], f.name || 'shared-capture.jpg', { type: f.type || 'image/jpeg' });
          });
          await registerApi?.addExternalFiles(restored);
        }
      })
      .catch(() => {});
  }

  return {
    getDraft: () => draft,
    setDraft: next => { lastCommitMessage = ''; lastCommitGroupId = ''; draft = next; renderPreview(); },
    openWhatsapp: () => showSubPanel('wa'),
    openRegister: () => showSubPanel('reg'),
    openVoice: () => showSubPanel('voice'),
    getCommitSlot: () => commitSlot,
    syncContext: () => {
      const nextScope = scopeKey();
      if (nextScope !== currentScope) {
        currentScope = nextScope;
        lastCommitMessage = '';
        lastCommitGroupId = '';
        draft = loadDraft();
      }
      renderPreview();
    },
    refresh: renderPreview
  };
}
