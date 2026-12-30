// unlock.js — secret edit mode unlocked by triple-click on the 進 brand mark

import { $ } from './utils.js';

let unlocked = false;
let clickCount = 0;
let clickTimer = null;
const TRIPLE_CLICK_MS = 700;

export function isUnlocked() { return unlocked; }

export function initUnlock() {
  const mark = $('brandMark');
  const badge = $('unlockBadge');
  const lockBtn = $('unlockLock');
  if (!mark || !badge) return;

  mark.addEventListener('click', (e) => {
    e.preventDefault();
    clickCount++;
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => { clickCount = 0; }, TRIPLE_CLICK_MS);
    if (clickCount >= 3) {
      clickCount = 0;
      toggle();
    }
  });

  if (lockBtn) {
    lockBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setUnlocked(false);
    });
  }
}

export function setUnlocked(v) {
  unlocked = !!v;
  const mark = $('brandMark');
  const badge = $('unlockBadge');
  if (mark) mark.classList.toggle('unlocked', unlocked);
  document.body.classList.toggle('unlocked', unlocked);
  if (badge) badge.style.display = unlocked ? 'flex' : 'none';
  window.dispatchEvent(new CustomEvent('unlockchange', { detail: { unlocked } }));
}

function toggle() { setUnlocked(!unlocked); }
