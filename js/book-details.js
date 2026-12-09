import { element as el } from './data.js';

export function bookDetails(details) {
  const summary = details.querySelector(':scope > summary');
  const heading = el('h2', {}, summary.textContent);
  const close = el('button', { type: 'submit', class: 'button', 'aria-label': 'Close ' + summary.textContent }, 'Close');
  const body = el('div', { class: 'book-dialog-body' });
  for (const child of [...details.childNodes]) {
    if (child !== summary) body.append(child);
  }
  const dialog = el('dialog', { class: 'book-dialog', 'aria-label': summary.textContent },
    el('form', { method: 'dialog', class: 'book-dialog-heading' }, heading, close), body);
  details.append(dialog);

  function sync() {
    if (details.open && !dialog.open && details.closest('.book-current')) dialog.showModal();
    if (!details.open && dialog.open) dialog.close();
  }
  details.addEventListener('toggle', event => {
    if (event.target === details) sync();
  });
  dialog.addEventListener('close', () => {
    if (!dialog.open) details.open = false;
  });
  return sync;
}
