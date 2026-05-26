// editable.js — wires contenteditable elements to state paths when unlocked

import { getState, set, save } from './state.js';
import { isUnlocked } from './unlock.js';

/**
 * Wire a contenteditable element to a state path.
 * Saves on blur. Only edits if unlocked.
 *
 * @param {HTMLElement} el
 * @param {string} path - dot-separated state path
 * @param {Function} onChange - optional callback after save
 */
export function bindEditable(el, path, onChange) {
  if (!el) return;
  el.classList.add('editable');
  el.setAttribute('data-editable-path', path);

  const update = () => {
    el.setAttribute('contenteditable', isUnlocked() ? 'true' : 'false');
  };
  update();
  window.addEventListener('unlockchange', update);

  el.addEventListener('blur', () => {
    if (!isUnlocked()) return;
    const val = el.textContent.trim();
    const current = getValueAt(path);
    if (val !== current) {
      set(path, val);
      if (onChange) onChange(val);
    }
  });

  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      el.blur();
    }
    if (e.key === 'Escape') {
      el.textContent = getValueAt(path) ?? '';
      el.blur();
    }
  });
}

function getValueAt(path) {
  const parts = path.split('.');
  let obj = getState();
  for (const p of parts) { if (obj == null) return undefined; obj = obj[p]; }
  return obj;
}

/**
 * Wire an avatar element to a base64 image stored in state.
 * Clicking when unlocked opens a file picker.
 */
export function bindAvatar(el, path, onChange) {
  if (!el) return;
  el.setAttribute('data-editable-image', '');

  // Create a hidden file input
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/*';
  fileInput.className = 'avatar-input';
  el.appendChild(fileInput);

  el.addEventListener('click', () => {
    if (!isUnlocked()) return;
    fileInput.click();
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('Image too large (max 2 MB). Try a smaller one.');
      return;
    }
    const dataUrl = await fileToDataURL(file);
    // Resize to 192px square via canvas to keep localStorage small
    const resized = await resizeImage(dataUrl, 192);
    set(path, resized);
    if (onChange) onChange(resized);
    fileInput.value = '';
  });
}

function fileToDataURL(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

function resizeImage(dataUrl, size) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      // Cover crop
      const scale = Math.max(size / img.width, size / img.height);
      const sw = img.width * scale;
      const sh = img.height * scale;
      ctx.drawImage(img, (size - sw) / 2, (size - sh) / 2, sw, sh);
      res(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.src = dataUrl;
  });
}
