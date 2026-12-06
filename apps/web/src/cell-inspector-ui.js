// Shared non-invasive inspector panel, queue (1 of N) and desktop hover/keyboard preview
// for canonical financial cells. Opening, hovering or advancing never equals approval.
import { contextLink } from './context-link.js';
import { reviewFinancialInput } from './accessible-confirm.js';

export function createCellInspectorUI({
  tx,
  fmt,
  date,
  getCellData,
  getQueueKeys,
  getPositionText,
  onReview,
  onSeen,
  onEditAgain,
  onOpenFinance,
  getLivePresence,
  getLocalPendingText,
  getCellElement
}) {
  let panel = null;
  let hoverBox = null;
  let currentKey = '';
  let openedVersion = -1;
  let openedAmount = NaN;
  let versionChangedBanner = false;
  let hoverTimer = 0;

  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = String(text);
    if (cls) n.className = cls;
    return n;
  };

  const ensureHoverBox = () => {
    if (hoverBox && hoverBox.isConnected) return hoverBox;
    hoverBox = el('div', undefined, 'eco-cell-hover-preview');
    hoverBox.id = 'ecoCellHoverPreview';
    hoverBox.setAttribute('role', 'tooltip');
    hoverBox.hidden = true;
    document.body.append(hoverBox);
    return hoverBox;
  };

  const hideHover = () => {
    if (hoverTimer) {
      clearTimeout(hoverTimer);
      hoverTimer = 0;
    }
    if (hoverBox) hoverBox.hidden = true;
  };

  const formatChangeSummary = data => {
    const author = String(data.authorName || tx('Autre gestionnaire', 'Another manager'));
    const when = data.updatedAt ? date(data.updatedAt) : '';
    const amountText = fmt(Math.abs(Number(data.amount ?? 0)));
    if (data.isFirstEntry) {
      return {
        headline: tx(`Première saisie attestée par ${author}`, `First attested entry by ${author}`),
        transition: `${when ? when + ' · ' : ''}${amountText}`
      };
    }
    const prev = data.previousAmount;
    const prevText = prev !== undefined && prev !== null && Number.isFinite(Number(prev))
      ? fmt(Math.abs(Number(prev)))
      : tx('Valeur précédente indisponible', 'Previous value unavailable');
    return {
      headline: tx(`Modifié par ${author}`, `Changed by ${author}`),
      transition: `${when ? when + ' · ' : ''}${prevText} → ${amountText}`
    };
  };

  const showHover = (anchorEl, key) => {
    if (!anchorEl || !key) return;
    const data = getCellData(key);
    if (!data) return;
    const box = ensureHoverBox();
    box.replaceChildren();
    const { headline, transition } = formatChangeSummary(data);
    box.append(
      el('strong', `${data.memberName} · ${data.rubricName}`, 'eco-hover-title'),
      el('div', headline, 'eco-hover-line'),
      el('div', transition, 'eco-hover-line')
    );
    if (data.reason) box.append(el('small', tx('Motif : ', 'Reason: ') + data.reason, 'eco-hover-meta'));
    const pos = getPositionText(key);
    if (pos) box.append(el('small', pos, 'eco-hover-pos'));
    box.hidden = false;
    const rect = anchorEl.getBoundingClientRect();
    const boxW = Math.min(310, window.innerWidth - 16);
    const left = Math.max(8, Math.min(window.innerWidth - boxW - 8, rect.left));
    const preferTop = rect.top > 150;
    const top = preferTop ? Math.max(8, rect.top - box.offsetHeight - 8) : Math.min(window.innerHeight - box.offsetHeight - 8, rect.bottom + 8);
    box.dataset.posX = String(Math.round(left));
    box.dataset.posY = String(Math.round(top));
    box.style.setProperty('--eco-hover-left', `${Math.round(left)}px`);
    box.style.setProperty('--eco-hover-top', `${Math.round(top)}px`);
  };

  const scheduleHover = (anchorEl, key) => {
    hideHover();
    hoverTimer = setTimeout(() => showHover(anchorEl, key), 180);
  };

  const ensurePanel = () => {
    if (panel && panel.isConnected) return panel;
    panel = el('aside', undefined, 'eco-cell-inspector-panel');
    panel.id = 'ecoCellInspectorPanel';
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', tx('Détails de la cellule financière', 'Financial cell details'));
    panel.hidden = true;
    document.body.append(panel);
    return panel;
  };

  const close = () => {
    if (panel) panel.hidden = true;
    currentKey = '';
    openedVersion = -1;
    openedAmount = NaN;
    versionChangedBanner = false;
  };

  const renderPanel = () => {
    const p = ensurePanel();
    if (!currentKey) {
      p.hidden = true;
      return;
    }
    const data = getCellData(currentKey);
    if (!data) {
      close();
      return;
    }
    const queue = getQueueKeys();
    const qIndex = queue.indexOf(currentKey);
    const tone = data.tone || 'neutral';
    p.dataset.reviewTone = tone;
    p.replaceChildren();

    // Header
    const head = el('div', undefined, 'eco-inspector-head');
    const titleWrap = el('div', undefined, 'eco-inspector-title-wrap');
    const links = el('div', undefined, 'eco-inspector-links');
    links.append(
      contextLink(data.memberName, 'member', data.membershipId),
      el('span', ' · '),
      contextLink(data.meetingTitle || tx('Séance', 'Session'), 'meeting', data.meetingId),
      el('span', ' · '),
      contextLink(data.rubricName, 'rubric', data.rubricId)
    );
    const amountEl = el('strong', fmt(data.signedAmount), 'eco-inspector-amount' + (data.signedAmount < 0 ? ' is-negative' : ''));
    titleWrap.append(links, amountEl);
    const closeBtn = el('button', '✕', 'secondary eco-inspector-close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', tx('Fermer le panneau de détails', 'Close details panel'));
    closeBtn.onclick = close;
    head.append(titleWrap, closeBtn);
    p.append(head);

    // Queue navigation (1 of N)
    if (queue.length > 0) {
      const qBar = el('div', undefined, 'eco-inspector-queue');
      const prevBtn = el('button', tx('◀ Précédente', '◀ Previous'), 'secondary');
      prevBtn.type = 'button';
      prevBtn.disabled = queue.length <= 1;
      prevBtn.onclick = () => {
        const idx = qIndex >= 0 ? (qIndex - 1 + queue.length) % queue.length : 0;
        open(queue[idx], { focusTargetCell: true });
      };
      const posLabel = qIndex >= 0
        ? tx(`Cellule ${qIndex + 1} sur ${queue.length}`, `Cell ${qIndex + 1} of ${queue.length}`)
        : tx(`${queue.length} cellule(s) à examiner`, `${queue.length} cell(s) to review`);
      const counter = el('span', posLabel, 'eco-inspector-counter');
      counter.setAttribute('aria-live', 'polite');
      const nextBtn = el('button', tx('Suivante ▶', 'Next ▶'), 'secondary');
      nextBtn.type = 'button';
      nextBtn.disabled = queue.length <= 1;
      nextBtn.onclick = () => {
        const idx = qIndex >= 0 ? (qIndex + 1) % queue.length : 0;
        open(queue[idx], { focusTargetCell: true });
      };
      qBar.append(prevBtn, counter, nextBtn);
      p.append(qBar);
    }

    // Dynamic version update guard if cell changed while panel was open
    if (versionChangedBanner) {
      const staleAlert = el('div', tx('Nouvelle version reçue · relisez ce montant avant d’approuver.', 'New version received · review this amount before approving.'), 'eco-inspector-stale-alert');
      staleAlert.setAttribute('role', 'alert');
      p.append(staleAlert);
    }

    // Audit body (uses .cell-remote-change-note class cleanly inside the shared panel)
    const body = el('div', undefined, 'eco-inspector-body');
    const { headline, transition } = formatChangeSummary(data);
    const note = el('div', `${headline} · ${transition}`, 'cell-remote-change-note');
    note.setAttribute('role', 'status');
    body.append(note);

    if (data.reason) {
      body.append(el('p', tx('Motif : ', 'Reason: ') + data.reason, 'eco-inspector-detail'));
    }
    if (data.meetingClosed) {
      body.append(el('p', tx('🔒 Séance clôturée lors de cette écriture.', '🔒 Meeting was closed at the time of this entry.'), 'eco-inspector-flag is-closed'));
    }
    if (data.hasOpenDispute || data.isConflict) {
      body.append(el('p', tx('⚠ Contestation ou divergence ouverte sur cette cellule. La valeur courante reste affichée jusqu’à décision.', '⚠ Dispute or divergence open on this cell. Current value remains displayed pending decision.'), 'eco-inspector-flag is-danger'));
    }
    const approvedBy = Array.isArray(data.approvedBy) ? data.approvedBy : [];
    const disputedBy = Array.isArray(data.disputedBy) ? data.disputedBy : [];
    const disputeReasons = Array.isArray(data.disputeReasons) ? data.disputeReasons : [];
    const activeManagerCount = Number(data.activeManagerCount ?? 0);
    if (activeManagerCount > 0 || approvedBy.length > 0 || disputedBy.length > 0) {
      const reviewWrap = el('div', undefined, 'eco-inspector-bureau-reviews');
      const countText = activeManagerCount > 0
        ? tx(`Avis du Bureau : ${approvedBy.length} / ${activeManagerCount} gestionnaires`, `Board reviews: ${approvedBy.length} / ${activeManagerCount} managers`)
        : tx(`Avis du Bureau : ${approvedBy.length} approbation(s)`, `Board reviews: ${approvedBy.length} approval(s)`);
      reviewWrap.append(el('p', countText, 'eco-inspector-bureau-summary'));
      if (approvedBy.length > 0) {
        reviewWrap.append(el('p', tx('Validé par : ', 'Approved by: ') + approvedBy.join(', '), 'eco-inspector-bureau-approved'));
      }
      if (disputedBy.length > 0 || disputeReasons.length > 0) {
        const disputeLabel = disputeReasons.length > 0
          ? disputeReasons.map(item => `${item.actorName || item.actorId || tx('Gestionnaire', 'Manager')}${item.reason ? ` (${item.reason})` : ''}`).join(' ; ')
          : disputedBy.join(', ');
        reviewWrap.append(el('p', tx('Contesté par : ', 'Disputed by: ') + disputeLabel, 'eco-inspector-bureau-disputed'));
      }
      body.append(reviewWrap);
    }
    const live = getLivePresence(currentKey);
    if (live) {
      body.append(el('p', live, 'eco-inspector-flag is-live'));
    }
    const localPending = getLocalPendingText(currentKey);
    if (localPending) {
      body.append(el('p', localPending, 'eco-inspector-flag is-pending'));
    }
    const posText = getPositionText(currentKey);
    if (posText) {
      body.append(el('p', posText, 'eco-inspector-position'));
    }
    p.append(body);

    // Actions (all 4 existing decisions + specialized finance record link)
    const actions = el('div', undefined, 'eco-inspector-actions');
    if (data.hasReviewPending) {
      const approveBtn = el('button', versionChangedBanner ? tx('Approuver la nouvelle version', 'Approve new version') : tx('Approuver', 'Approve'), 'primary eco-inspector-approve');
      approveBtn.type = 'button';
      approveBtn.onclick = () => void onReview(currentKey, 'APPROVE', '', approveBtn, data.cellVersion);

      const seenBtn = el('button', data.seenOnly ? tx('Vu · accusé envoyé', 'Seen · receipt sent') : tx('Vu · sans accord', 'Seen · no approval'), 'secondary cell-remote-seen-btn');
      seenBtn.type = 'button';
      seenBtn.disabled = Boolean(data.seenOnly);
      seenBtn.title = tx('Accusé de lecture uniquement : validez ou contestez séparément', 'Read receipt only: approve or dispute separately');
      seenBtn.onclick = () => {
        onSeen(currentKey);
        renderPanel();
      };

      const disputeBtn = el('button', tx('Contester', 'Dispute'), 'secondary eco-inspector-dispute');
      disputeBtn.type = 'button';
      disputeBtn.onclick = async () => {
        const reason = await reviewFinancialInput({
          title: tx('Contester cette valeur', 'Dispute this amount'),
          context: tx('Motif de la contestation (le montant actuel reste maintenu pendant la procédure) :', 'Reason for dispute (current amount remains active during review):'),
          suggestion: '',
          tx
        });
        if (!reason?.trim()) return;
        await onReview(currentKey, 'RESERVE', reason.trim(), disputeBtn, data.cellVersion);
      };
      actions.append(approveBtn, seenBtn, disputeBtn);
    }

    const editBtn = el('button', tx('Remodifier', 'Edit again'), 'secondary eco-inspector-edit');
    editBtn.type = 'button';
    editBtn.onclick = () => {
      if (window.matchMedia('(max-width: 860px)').matches) p.hidden = true;
      onEditAgain(currentKey);
    };
    actions.append(editBtn);

    if (data.nature && data.nature !== 'CONTRIBUTION') {
      const financeBtn = el('button', tx('Examiner dans le dossier financier', 'Review in financial record'), 'secondary cell-remote-specialized');
      financeBtn.type = 'button';
      financeBtn.onclick = () => onOpenFinance(currentKey);
      actions.append(financeBtn);
    }

    p.append(actions);
    p.hidden = false;
  };

  const open = (key, { focusTargetCell = false } = {}) => {
    hideHover();
    if (!key) return;
    const data = getCellData(key);
    if (!data) return;
    currentKey = key;
    openedVersion = Number(data.cellVersion ?? 0);
    openedAmount = Math.abs(Number(data.amount ?? 0));
    versionChangedBanner = false;
    renderPanel();
    if (focusTargetCell) {
      const cellEl = getCellElement(key);
      cellEl?.scrollIntoView?.({ behavior: 'smooth', block: 'center', inline: 'center' });
    }
    panel?.querySelector('.eco-inspector-close')?.focus?.({ preventScroll: true });
  };

  const refreshOpen = changedKey => {
    if (!panel || panel.hidden || !currentKey) return;
    if (changedKey && changedKey !== currentKey) return;
    const data = getCellData(currentKey);
    if (!data) {
      close();
      return;
    }
    const nextVersion = Number(data.cellVersion ?? 0);
    const nextAmount = Math.abs(Number(data.amount ?? 0));
    if (openedVersion >= 0 && (nextVersion > openedVersion || nextAmount !== openedAmount)) {
      versionChangedBanner = true;
      openedVersion = nextVersion;
      openedAmount = nextAmount;
    }
    renderPanel();
  };

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      hideHover();
      if (panel && !panel.hidden) close();
    }
  });

  return {
    open,
    close,
    refreshOpen,
    scheduleHover,
    showHover,
    hideHover,
    isOpen: () => Boolean(panel && !panel.hidden),
    currentKey: () => currentKey
  };
}
