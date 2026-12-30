// i18n.js — internationalization (English / Japanese)

import { getState, set } from './state.js';

const TRANSLATIONS = {
  en: {
    'brand.tag': 'JLPT {exam} Tracker',
    'nav.home': 'Today',
    'nav.verbs': 'Verbs',
    'nav.practice': 'Practice',
    'nav.goals': 'Goals',
    'nav.sessions': 'Sessions',
    'nav.share': 'Share',

    'sync.synced': 'Synced',
    'sync.syncing': 'Syncing',
    'sync.error': 'Sync failed',
    'sync.none': 'No WaniKani data yet. Tap ↻ to sync.',
    'save.offline': 'Not saved to the server yet. Your changes are kept on this device.',
    'error.server': 'Server error',

    'loading.syncing': 'Syncing',
    'loading.profile': 'Fetching profile',
    'loading.assignments': 'Loading SRS data',
    'loading.reviewStats': 'Loading statistics',
    'loading.kanji': 'Loading kanji',
    'loading.vocabulary': 'Loading vocabulary',

    'settings.title': 'Settings',
    'settings.examLevel': 'JLPT level',
    'settings.examDate': 'Exam date',
    'settings.tobira': 'Tobira book version',
    'settings.wkTarget': 'WaniKani level target by exam',
    'settings.export': 'Export data',
    'settings.import': 'Import data',
    'import.title': 'This file would add:',
    'import.studyLog': 'Sessions',
    'import.milestones': 'Milestones',
    'import.studyDays': 'Marked study days',
    'import.grammar': 'Grammar patterns',
    'import.tobira': 'Tobira chapters',
    'import.conjugation': 'Conjugation answers',
    'import.mistakes': 'Mistake list',
    'import.existing': 'already here',
    'import.skipPrefilled': 'Skip the {n} grammar patterns that v2 filled in by itself',
    'import.settings': 'Also use the name, motto, picture and goals from this file',
    'import.apply': 'Import',
    'import.done': 'Imported and saved.',
    'import.invalid': "This isn't a Shinchoku export file.",
    'settings.cancel': 'Cancel',
    'settings.save': 'Save',
    'settings.reset': 'Erase my study data',
    'settings.resetConfirm': 'Erase all sessions, milestones, grammar and settings on every device? This cannot be undone. Export first if you want a backup.',
    'settings.signOut': 'Sign out',
    'settings.signOutAll': 'Sign out all devices',

    'unlock.active': 'Edit mode',
    'footer.tracked': 'items tracked',

    'page.placeholder.title': 'Coming together…',
    'page.placeholder.text': 'This page is being built. Check back soon.',

    'common.days': 'days',
    'common.hours': 'hours',
    'common.minutes': 'minutes',
    'common.level': 'Level',
    'common.kanji': 'Kanji',
    'common.vocab': 'Vocabulary',
    'common.remove': 'Remove',
    'common.add': 'Add',
    'common.save': 'Save',
    'common.cancel': 'Cancel'
  },
  ja: {
    'brand.tag': 'JLPT {exam} 進捗',
    'nav.home': '今日',
    'nav.verbs': '活用',
    'nav.practice': '練習',
    'nav.goals': '目標',
    'nav.sessions': '学習記録',
    'nav.share': '共有',

    'sync.synced': '同期済み',
    'sync.syncing': '同期中',
    'sync.error': '同期失敗',
    'sync.none': 'WaniKaniのデータがまだありません。↻ で同期してください。',
    'save.offline': 'サーバーに未保存です。変更はこの端末に残っています。',
    'error.server': 'サーバーエラー',

    'loading.syncing': '同期中',
    'loading.profile': 'プロフィール取得中',
    'loading.assignments': 'SRSデータを読込中',
    'loading.reviewStats': '統計を読込中',
    'loading.kanji': '漢字を読込中',
    'loading.vocabulary': '語彙を読込中',

    'settings.title': '設定',
    'settings.examLevel': 'JLPT レベル',
    'settings.examDate': '試験日',
    'settings.tobira': 'Tobira 教科書バージョン',
    'settings.wkTarget': '試験までのWaniKani目標レベル',
    'settings.export': 'データを書き出す',
    'settings.import': 'データを読み込む',
    'import.title': 'このファイルから追加される項目：',
    'import.studyLog': '学習記録',
    'import.milestones': '節目',
    'import.studyDays': '勉強した日',
    'import.grammar': '文法項目',
    'import.tobira': 'Tobira 章',
    'import.conjugation': '活用の解答',
    'import.mistakes': '間違いリスト',
    'import.existing': '件は登録済み',
    'import.skipPrefilled': 'v2 が自動で入れた文法 {n} 件を除く',
    'import.settings': '名前・モットー・画像・目標もこのファイルから使う',
    'import.apply': '読み込む',
    'import.done': '読み込んで保存しました。',
    'import.invalid': 'Shinchoku の書き出しファイルではありません。',
    'settings.cancel': 'キャンセル',
    'settings.save': '保存',
    'settings.reset': '学習データを消去',
    'settings.resetConfirm': 'すべての端末の学習記録・節目・文法・設定を消去しますか？元に戻せません。必要なら先に書き出してください。',
    'settings.signOut': 'サインアウト',
    'settings.signOutAll': 'すべての端末でサインアウト',

    'unlock.active': '編集モード',
    'footer.tracked': '個追跡中',

    'page.placeholder.title': '準備中…',
    'page.placeholder.text': 'このページは現在準備中です。',

    'common.days': '日',
    'common.hours': '時間',
    'common.minutes': '分',
    'common.level': 'レベル',
    'common.kanji': '漢字',
    'common.vocab': '語彙',
    'common.remove': '削除',
    'common.add': '追加',
    'common.save': '保存',
    'common.cancel': 'キャンセル'
  }
};

export function t(key, fallback = key) {
  const lang = getState().lang || 'en';
  const text = TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.en[key] ?? fallback;
  return text.replace('{exam}', getState().examLevel);
}

// Apply translations to all elements with data-i18n attributes
export function applyTranslations() {
  document.body.dataset.lang = getState().lang;
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    const value = t(key);
    if (value.includes('<')) el.innerHTML = value;
    else el.textContent = value;
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
  });
  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    el.setAttribute('title', t(el.getAttribute('data-i18n-title')));
  });
  // Update active language indicator
  document.querySelectorAll('.lang-opt').forEach(el => {
    el.classList.toggle('active', el.dataset.lang === getState().lang);
  });
  // Update <html> lang attribute
  document.documentElement.lang = getState().lang === 'ja' ? 'ja' : 'en';
}

export function setLanguage(lang) {
  set('lang', lang);
  applyTranslations();
  // Re-render current page to translate dynamic content
  window.dispatchEvent(new CustomEvent('langchange', { detail: { lang } }));
}
