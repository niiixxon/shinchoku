// import.js — Settings → Import: read an Export file, show what it would add, then merge

import { getState, syncedData, replaceSynced, save, DEFAULTS } from './state.js';
import { readExport, previewImport, mergeManual, isPrefilled } from './merge.js';
import { flush } from './server.js';
import { applyTranslations, t } from './i18n.js';
import { $, escapeHtml } from './utils.js';

const ROWS = ['studyLog', 'milestones', 'studyDays', 'grammar', 'tobira', 'conjugation', 'mistakes'];

function settingsUntouched() {
  const s = getState();
  return JSON.stringify([s.identity, s.jlptDate, s.wkTarget]) ===
    JSON.stringify([DEFAULTS.identity, DEFAULTS.jlptDate, DEFAULTS.wkTarget]);
}

export function wireImport(onImported) {
  const box = $('importPreview');
  const input = $('importFile');
  const message = key => { box.innerHTML = `<p class="import-msg">${escapeHtml(t(key))}</p>`; };

  $('importBtn').addEventListener('click', () => input.click());
  $('settingsBtn').addEventListener('click', () => { box.innerHTML = ''; });

  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = ''; // so choosing the same file again works
    if (!file) return;
    let data;
    try {
      if (file.size > 5_000_000) throw new Error('Too large');
      data = readExport(await file.text());
    } catch (e) {
      console.error(e);
      message('import.invalid');
      return;
    }
    showPreview(data);
  });

  function showPreview({ manual, settings }) {
    const prefilled = manual.grammar.filter(isPrefilled).length;
    const checkbox = (id, label, checked) =>
      `<label class="import-option"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''}> ${escapeHtml(label)}</label>`;
    box.innerHTML = `
      <div class="import-title">${escapeHtml(t('import.title'))}</div>
      <div id="importRows"></div>
      ${prefilled ? checkbox('importSkip', t('import.skipPrefilled').replace('{n}', prefilled), true) : ''}
      ${checkbox('importSettings', t('import.settings'), settingsUntouched())}
      <div class="import-actions">
        <button class="btn btn-primary btn-sm" id="importApply">${escapeHtml(t('import.apply'))}</button>
        <button class="btn btn-sm" id="importCancel">${escapeHtml(t('settings.cancel'))}</button>
      </div>`;

    const chosen = () => $('importSkip')?.checked
      ? { ...manual, grammar: manual.grammar.filter(g => !isPrefilled(g)) }
      : manual;
    const paintRows = () => {
      const preview = previewImport(getState().manual, chosen());
      $('importRows').innerHTML = ROWS.map(k => `
        <div class="import-row"><span>${escapeHtml(t('import.' + k))}</span>
        <span><strong>+${preview[k].added}</strong> · ${preview[k].existing} ${escapeHtml(t('import.existing'))}</span></div>`).join('');
    };
    paintRows();
    $('importSkip')?.addEventListener('change', paintRows);
    $('importCancel').addEventListener('click', () => { box.innerHTML = ''; });
    $('importApply').addEventListener('click', async () => {
      const current = syncedData();
      replaceSynced({
        ...current,
        ...($('importSettings').checked ? settings : {}),
        manual: mergeManual(current.manual, chosen())
      });
      save();
      applyTranslations();
      onImported();
      try { await flush(); message('import.done'); } catch { message('save.offline'); }
    });
    box.scrollIntoView({ block: 'nearest' });
  }
}
