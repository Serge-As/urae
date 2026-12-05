// Mobile keyboard-aware floating entry dock for canonical financial sheets.
// Tracks window.visualViewport via --eco-kb-bottom (CSSOM only, CSP-safe),
// keeps entry controls >=44px reachable above the keyboard, never auto-submits
// suggested values, and always preserves the mandatory member-review gate.

export function mountMobileKeyboardDock({ tx, fmt, getPositionPayload, onVisitMember, onClose }) {
  let dock = null;
  let contextLabel = null;
  let suggestBtn = null;
  let dictateBtn = null;
  let validateBtn = null;
  let nextMemberBtn = null;
  let nextRubricBtn = null;
  let closeBtn = null;
  let activeInput = null;
  let activeCell = null;
  let hideTimer = 0;

  const isMobileContext = () => {
    if (window.matchMedia('(max-width: 860px)').matches) return true;
    const vv = window.visualViewport;
    return Boolean(vv && vv.height < window.innerHeight - 100);
  };

  const syncViewportOffset = () => {
    const vv = window.visualViewport;
    if (!vv) {
      document.documentElement.style.setProperty('--eco-kb-bottom', '0px');
      return;
    }
    const bottom = Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
    document.documentElement.style.setProperty('--eco-kb-bottom', `${bottom}px`);
  };

  const ensureDock = () => {
    if (dock && dock.isConnected) return dock;
    dock = document.createElement('div');
    dock.id = 'ecoMobileKeyboardDock';
    dock.className = 'eco-mobile-kb-dock';
    dock.setAttribute('role', 'region');
    dock.setAttribute('aria-label', tx('Barre de saisie mobile', 'Mobile entry bar'));
    dock.hidden = true;

    const topRow = document.createElement('div');
    topRow.className = 'eco-kb-context-strip';
    contextLabel = document.createElement('span');
    contextLabel.className = 'eco-kb-context-label';
    suggestBtn = document.createElement('button');
    suggestBtn.type = 'button';
    suggestBtn.className = 'secondary eco-kb-suggest-btn';
    suggestBtn.hidden = true;
    topRow.append(contextLabel, suggestBtn);

    const actionRow = document.createElement('div');
    actionRow.className = 'eco-kb-action-strip';

    const makeBtn = (text, cls, aria) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.textContent = text;
      if (aria) b.setAttribute('aria-label', aria);
      return b;
    };

    dictateBtn = makeBtn('🎙', 'secondary eco-kb-dictate', tx('Dicter un montant', 'Dictate amount'));
    validateBtn = makeBtn('✓', 'primary eco-kb-validate', tx('Valider la saisie', 'Confirm entry'));
    nextMemberBtn = makeBtn(tx('↓ Suivant', '↓ Next'), 'secondary eco-kb-next-member', tx('Membre suivant', 'Next member'));
    nextRubricBtn = makeBtn(tx('→ Rubrique', '→ Rubric'), 'secondary eco-kb-next-rubric', tx('Rubrique suivante', 'Next rubric'));
    closeBtn = makeBtn('✕', 'secondary eco-kb-close', tx('Fermer le clavier', 'Close keyboard'));

    actionRow.append(dictateBtn, validateBtn, nextMemberBtn, nextRubricBtn, closeBtn);
    dock.append(topRow, actionRow);

    // Keep focus on the cell input while tapping dock buttons so the soft keyboard doesn't collapse.
    dock.addEventListener('pointerdown', event => {
      if (event.target instanceof HTMLButtonElement) event.preventDefault();
    });

    suggestBtn.onclick = () => {
      if (!activeInput || activeInput.disabled || activeInput.readOnly) return;
      const suggested = Number(suggestBtn.dataset.suggestedAmount ?? '');
      if (!Number.isSafeInteger(suggested) || suggested < 0) return;
      activeInput.value = String(suggested);
      activeInput.dispatchEvent(new Event('input', { bubbles: true }));
      activeInput.focus({ preventScroll: true });
    };

    dictateBtn.onclick = () => {
      activeCell?.querySelector('.cell-dictate')?.click();
    };

    validateBtn.onclick = () => {
      activeCell?.querySelector('.cell-validate')?.click();
    };

    nextMemberBtn.onclick = async () => {
      if (!activeCell) return;
      const table = activeCell.closest('.canonical-financial-matrix');
      const rubricId = activeCell.dataset.rubricId;
      const meetingId = activeCell.dataset.meetingId;
      if (!table || !rubricId) return;
      const rows = [...table.querySelectorAll('tbody tr:not(.table-total-row):not(.eco-filtered-total)')];
      const currentRow = activeCell.closest('tr');
      const idx = rows.indexOf(currentRow);
      for (let i = idx + 1; i < rows.length; i++) {
        const nextCell = rows[i].querySelector(`.matrix-cell-entry[data-rubric-id="${CSS.escape(rubricId)}"]`);
        const nextInput = nextCell?.querySelector('input.cell-target-input:not(:disabled)');
        const nextMemberId = String(nextCell?.dataset?.membershipId ?? rows[i].dataset.membershipId ?? '');
        if (!nextInput || !nextCell) continue;
        if (onVisitMember && meetingId && nextMemberId) {
          const allowed = await onVisitMember(meetingId, nextMemberId);
          if (allowed === false || !nextInput.isConnected) return;
        }
        nextInput.focus({ preventScroll: true });
        nextCell.scrollIntoView({ block: 'center', inline: 'start', behavior: 'smooth' });
        return;
      }
    };

    nextRubricBtn.onclick = () => {
      if (!activeCell) return;
      const row = activeCell.closest('tr');
      if (!row) return;
      const inputs = [...row.querySelectorAll('input.cell-target-input:not(:disabled)')];
      const idx = inputs.indexOf(activeInput);
      const nextInput = idx >= 0 ? inputs[idx + 1] : null;
      if (nextInput) {
        nextInput.focus({ preventScroll: true });
        nextInput.closest('.matrix-cell-entry')?.scrollIntoView({ block: 'center', inline: 'start', behavior: 'smooth' });
      }
    };

    closeBtn.onclick = () => {
      activeInput?.blur();
      hide();
      onClose?.();
    };

    document.body.append(dock);
    return dock;
  };

  const activeCellKey = () => {
    if (!activeCell) return '';
    return JSON.stringify([
      String(activeCell.dataset.meetingId ?? ''),
      String(activeCell.dataset.membershipId ?? ''),
      String(activeCell.dataset.rubricId ?? '')
    ]);
  };

  const updateSuggestion = () => {
    if (!suggestBtn || !activeCell) return;
    const key = activeCellKey();
    const payload = key && getPositionPayload ? getPositionPayload(key) : null;
    const pos = payload?.position;
    let suggested = null;
    if (pos) {
      if (pos.kind === 'REPAYMENT' && Number(pos.totalDue) > 0) suggested = Math.round(Number(pos.totalDue));
      else if (pos.applies && Number(pos.remainingDue) > 0) suggested = Math.round(Number(pos.remainingDue));
      else if (pos.applies && Number(pos.periodic) > 0) suggested = Math.round(Number(pos.periodic));
    }
    if (Number.isSafeInteger(suggested) && suggested > 0) {
      suggestBtn.dataset.suggestedAmount = String(suggested);
      suggestBtn.textContent = tx('Préremplir ', 'Prefill ') + fmt(suggested);
      suggestBtn.hidden = false;
    } else {
      delete suggestBtn.dataset.suggestedAmount;
      suggestBtn.hidden = true;
    }
  };

  const refreshContext = () => {
    if (!activeCell || !contextLabel) return;
    const table = activeCell.closest('.canonical-financial-matrix');
    const row = activeCell.closest('tr');
    const memberLink = row?.querySelector('th:nth-child(2) .eco-context-link') ?? row?.querySelector('th:nth-child(2) a') ?? row?.querySelector('th:nth-child(2)');
    const memberText = String(memberLink?.textContent ?? tx('Membre', 'Member')).trim();
    const colCells = table ? [...row.children] : [];
    const td = activeCell.closest('td');
    const colIndex = td ? colCells.indexOf(td) : -1;
    const headerLink = colIndex >= 0 ? table.querySelector(`thead tr th:nth-child(${colIndex + 1}) .eco-context-link`) : null;
    const rubricText = String(headerLink?.textContent ?? tx('Rubrique', 'Rubric')).trim();
    const currentText = String(activeCell.querySelector('.cell-current')?.textContent ?? '').trim();
    contextLabel.textContent = `${memberText} · ${rubricText}${currentText ? ' · ' + currentText : ''}`;
    updateSuggestion();
  };

  const showForInput = input => {
    const cell = input?.closest?.('.matrix-cell-entry');
    if (!cell || !isMobileContext()) return;
    clearTimeout(hideTimer);
    activeInput = input;
    activeCell = cell;
    const d = ensureDock();
    syncViewportOffset();
    refreshContext();
    d.hidden = false;
    document.body.classList.add('eco-keyboard-open');
    requestAnimationFrame(() => {
      if (activeCell?.isConnected) {
        activeCell.scrollIntoView({ block: 'center', inline: 'start', behavior: 'smooth' });
      }
    });
  };

  const hide = () => {
    clearTimeout(hideTimer);
    activeInput = null;
    activeCell = null;
    if (dock) dock.hidden = true;
    document.body.classList.remove('eco-keyboard-open');
    document.documentElement.style.setProperty('--eco-kb-bottom', '0px');
  };

  document.addEventListener('focusin', event => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.classList.contains('cell-target-input') && target.closest('.canonical-financial-matrix')) {
      showForInput(target);
    }
  });

  document.addEventListener('focusout', event => {
    if (!activeInput) return;
    const next = event.relatedTarget;
    if (next instanceof Node && dock?.contains(next)) return;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      const focused = document.activeElement;
      if (focused instanceof HTMLInputElement && focused.classList.contains('cell-target-input') && focused.closest('.canonical-financial-matrix')) {
        return;
      }
      if (dock && focused instanceof Node && dock.contains(focused)) return;
      hide();
    }, 120);
  });

  window.addEventListener('visualViewport' in window ? 'resize' : 'resize', syncViewportOffset);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncViewportOffset);
    window.visualViewport.addEventListener('scroll', syncViewportOffset);
  }
  window.addEventListener('eco:financial-position-updated', event => {
    if (!dock || dock.hidden || !activeCell) return;
    if (!event?.detail?.key || event.detail.key === activeCellKey()) {
      updateSuggestion();
    }
  });

  return { hide, refresh: refreshContext, isOpen: () => Boolean(dock && !dock.hidden) };
}
