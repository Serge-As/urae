// Accessible in-page confirmation & reason dialog for financial edits.
// Avoids native prompt/confirm suspension across mobile WebViews and desktop panes.
export function reviewFinancialInput({ title, context, suggestion, tx = fr => fr }) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'eco-financial-reason';
    dialog.setAttribute('aria-label', title);
    const form = document.createElement('form');
    form.method = 'dialog';
    const heading = document.createElement('h2');
    heading.textContent = title;
    const detail = document.createElement('p');
    detail.textContent = context;
    form.append(heading, detail);
    let field;
    if (suggestion !== undefined) {
      const label = document.createElement('label');
      label.textContent = tx('Motif de la correction', 'Reason for adjustment');
      field = document.createElement('input');
      field.type = 'text';
      field.value = String(suggestion);
      field.required = true;
      label.append(field);
      form.append(label);
    }
    const actions = document.createElement('div');
    actions.className = 'actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'secondary';
    cancel.textContent = tx('Annuler', 'Cancel');
    cancel.onclick = () => {
      if (typeof dialog.close === 'function') dialog.close('');
      else dialog.dispatchEvent(new Event('close'));
    };
    const confirm = document.createElement('button');
    confirm.type = 'submit';
    confirm.className = 'primary';
    confirm.textContent = tx('Confirmer', 'Confirm');
    form.onsubmit = event => {
      event.preventDefault();
      if (field && !field.value.trim()) {
        field.focus();
        return;
      }
      dialog.returnValue = 'confirmed';
      if (typeof dialog.close === 'function') dialog.close('confirmed');
      else dialog.dispatchEvent(new Event('close'));
    };
    actions.append(cancel, confirm);
    form.append(actions);
    dialog.append(form);
    document.body.append(dialog);
    dialog.addEventListener('close', () => {
      const result = dialog.returnValue === 'confirmed' ? (field ? field.value.trim() : true) : null;
      dialog.remove();
      resolve(result);
    }, { once: true });
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    (field ?? cancel).focus();
    field?.select?.();
  });
}
