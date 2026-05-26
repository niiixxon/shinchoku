// i18n.js — internationalization (English / Japanese)

import { getState, set } from './state.js';

const TRANSLATIONS = {
  en: {
    'brand.tag': 'JLPT N3 Tracker',
    'nav.home': 'Home',
    'nav.practice': 'Practice',
    'nav.goals': 'Goals',
    'nav.sessions': 'Sessions',
    'nav.share': 'Share',

    'sync.synced': 'Synced',
    'sync.syncing': 'Syncing',
    'sync.error': 'Sync failed',

    'loading.syncing': 'Syncing',
    'loading.user': 'Fetching profile',
    'loading.levels': 'Loading levels',
    'loading.assignments': 'Loading SRS data',
    'loading.reviewStats': 'Loading statistics',
    'loading.subjects': 'Loading subjects',
    'loading.reviews': 'Loading review history',

    'setup.title': 'Track your path to <em>JLPT N3.</em>',
    'setup.intro': 'A personal progress dashboard built on the WaniKani API. Paste your API token below — it\'s saved locally in this browser and never sent anywhere except WaniKani.',
    'setup.getToken': 'Get your token at',
    'setup.readOnly': '(read-only is fine).',
    'setup.tokenLabel': 'WaniKani API Token',
    'setup.dateLabel': 'JLPT N3 Exam Date',
    'setup.connect': 'Connect WaniKani →',
    'setup.footnote': 'Your API token stays in your browser\'s local storage. No server, no tracking, no analytics. Open the source — it\'s a tiny set of static files.',

    'settings.title': 'Settings',
    'settings.token': 'WaniKani API Token',
    'settings.examDate': 'JLPT N3 Exam Date',
    'settings.tobira': 'Tobira book version',
    'settings.wkTarget': 'WaniKani level target by exam',
    'settings.export': 'Export data',
    'settings.cancel': 'Cancel',
    'settings.save': 'Save',
    'settings.reset': 'Disconnect & reset everything',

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
    'brand.tag': 'JLPT N3 進捗',
    'nav.home': 'ホーム',
    'nav.practice': '練習',
    'nav.goals': '目標',
    'nav.sessions': '学習記録',
    'nav.share': '共有',

    'sync.synced': '同期済み',
    'sync.syncing': '同期中',
    'sync.error': '同期失敗',

    'loading.syncing': '同期中',
    'loading.user': 'プロフィール取得中',
    'loading.levels': 'レベル履歴を読込中',
    'loading.assignments': 'SRSデータを読込中',
    'loading.reviewStats': '統計を読込中',
    'loading.subjects': '漢字・語彙を読込中',
    'loading.reviews': '復習履歴を読込中',

    'setup.title': '<em>JLPT N3</em>への道を記録する。',
    'setup.intro': 'WaniKani API で作られた、個人用の学習進捗ダッシュボード。APIトークンを下に貼り付けてください — このブラウザにのみ保存され、WaniKani以外のどこにも送信されません。',
    'setup.getToken': 'トークンの取得：',
    'setup.readOnly': '（読み取り専用でOK）',
    'setup.tokenLabel': 'WaniKani APIトークン',
    'setup.dateLabel': 'JLPT N3 試験日',
    'setup.connect': 'WaniKaniに接続 →',
    'setup.footnote': 'APIトークンはブラウザのローカルストレージに保存されます。サーバーなし、トラッキングなし、分析なし。ソースは小さな静的ファイル群です。',

    'settings.title': '設定',
    'settings.token': 'WaniKani APIトークン',
    'settings.examDate': 'JLPT N3 試験日',
    'settings.tobira': 'Tobira 教科書バージョン',
    'settings.wkTarget': '試験までのWaniKani目標レベル',
    'settings.export': 'データを書き出す',
    'settings.cancel': 'キャンセル',
    'settings.save': '保存',
    'settings.reset': '接続解除・全データ削除',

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
  return TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.en[key] ?? fallback;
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
