/**
 * UI helpers following Modern Web Guidance:
 * - Toast notifications using `popover="manual"` + `ariaNotify()` / live-region fallback
 * - Native `<dialog>` helpers with `returnValue` reset and pointerdown/pointerup outside-click fallback
 * - Progressive-enhancement PWA installation (`navigator.install()` with `beforeinstallprompt` fallback)
 */

const toastRegion = document.getElementById('toast-region');
const srAnnouncer = document.getElementById('sr-announcer');

const supportsPopover =
  typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

function announceMessage(text) {
  if (!text) return;
  if (typeof document.ariaNotify === 'function') {
    document.ariaNotify(text);
    return;
  }
  if (srAnnouncer) {
    srAnnouncer.textContent = '';
    requestAnimationFrame(() => {
      srAnnouncer.textContent = text;
    });
  }
}

/**
 * Mirrors MIT App Inventor `ntfPesan.ShowAlert(notice)`.
 * Suppresses rendering while a modal `<dialog open>` is visible to keep top-layer & AT coherent.
 * @param {string} message
 * @param {'info' | 'error' | 'success'} [tone='info']
 */
export function showAlert(message, tone = 'info') {
  const cleanMsg = String(message ?? '').trim();
  if (!cleanMsg || !toastRegion) return;

  announceMessage(cleanMsg);

  // Do not pop a background toast behind an open modal dialog
  if (document.querySelector('dialog[open]')) {
    return;
  }

  // Keep notification region clean by replacing prior transient notice
  for (const existing of [...toastRegion.children]) {
    if (supportsPopover && typeof existing.hidePopover === 'function') {
      try {
        existing.hidePopover();
      } catch {
        // Ignore if already closed
      }
    }
    existing.remove();
  }

  const toast = document.createElement('div');
  toast.className = 'nutri-toast';
  toast.dataset.tone = tone;
  if (supportsPopover) {
    toast.setAttribute('popover', 'manual');
  }

  const textSpan = document.createElement('span');
  textSpan.textContent = cleanMsg;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'toast-close-btn';
  closeBtn.textContent = 'Tutup';
  closeBtn.setAttribute('aria-label', 'Tutup notifikasi');

  const priorFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  let timerId;
  const dismiss = (returnFocus = false) => {
    clearTimeout(timerId);
    if (supportsPopover && typeof toast.hidePopover === 'function') {
      try {
        toast.hidePopover();
      } catch {
        // Ignore
      }
    }
    toast.classList.remove('toast-visible');
    toast.remove();
    if (returnFocus && priorFocus?.isConnected) {
      priorFocus.focus({ preventScroll: true });
    }
  };

  closeBtn.addEventListener('click', () => dismiss(true));

  const scheduleAutoDismiss = () => {
    clearTimeout(timerId);
    timerId = setTimeout(() => {
      if (!toast.contains(document.activeElement)) {
        dismiss(false);
      }
    }, 3600);
  };

  toast.addEventListener('focusin', () => clearTimeout(timerId));
  toast.addEventListener('focusout', scheduleAutoDismiss);
  toast.addEventListener('pointerenter', () => clearTimeout(timerId));
  toast.addEventListener('pointerleave', scheduleAutoDismiss);

  toast.append(textSpan, closeBtn);
  toastRegion.appendChild(toast);

  if (supportsPopover && typeof toast.showPopover === 'function') {
    try {
      toast.showPopover();
    } catch {
      toast.classList.add('toast-visible');
    }
  } else {
    toast.classList.add('toast-visible');
  }

  scheduleAutoDismiss();
}

/**
 * Install outside-click light-dismiss fallback for `dialog[closedby="any"]`
 * in browsers lacking native `closedBy` support, and always reset `returnValue` after `close`.
 */
export function wireModalDialogs() {
  const needsClosedByFallback =
    typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype);

  for (const dialog of document.querySelectorAll('dialog')) {
    if (needsClosedByFallback && dialog.getAttribute('closedby') === 'any') {
      const isOutside = (e) => {
        const rect = dialog.getBoundingClientRect();
        return (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        );
      };
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e)) {
          dialog.close('');
        }
      });
    }
  }
}

/**
 * Open a modal `<dialog>` and resolve with its `returnValue` (`''` if dismissed).
 * Always resets `dialog.returnValue = ''` on close so stale values never leak.
 * @param {HTMLDialogElement} dialog
 * @returns {Promise<string>}
 */
export function openModalDialog(dialog) {
  return new Promise((resolve) => {
    if (!dialog) {
      resolve('');
      return;
    }
    const onClose = () => {
      const value = dialog.returnValue || '';
      dialog.returnValue = '';
      dialog.removeEventListener('close', onClose);
      resolve(value);
    };
    dialog.returnValue = '';
    dialog.addEventListener('close', onClose);
    if (!dialog.open) {
      dialog.showModal();
    }
  });
}

/**
 * Wire progressive-enhancement PWA installation (`navigator.install()` + `beforeinstallprompt` fallback).
 * Keeps `#install-app` hidden unless installation is genuinely supported by the user agent.
 * @param {HTMLButtonElement | null} installButton
 */
export function wirePwaInstall(installButton) {
  if (!installButton) return;

  const supportsWebInstall =
    typeof Navigator !== 'undefined' && typeof Navigator.prototype.install === 'function';
  let deferredInstallPrompt;

  if (supportsWebInstall) {
    installButton.hidden = false;
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (!supportsWebInstall) {
      installButton.hidden = false;
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = undefined;
    installButton.hidden = true;
    showAlert('NutriCheck berhasil dipasang di perangkatmu!', 'success');
  });

  installButton.addEventListener('click', async () => {
    if (installButton.getAttribute('aria-disabled') === 'true') return;
    installButton.setAttribute('aria-disabled', 'true');

    try {
      if (supportsWebInstall) {
        await navigator.install();
        installButton.hidden = true;
        showAlert('NutriCheck berhasil dipasang atau dibuka.', 'success');
      } else if (deferredInstallPrompt) {
        const promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = undefined;
        await promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;
        if (outcome === 'accepted') {
          installButton.hidden = true;
          showAlert('NutriCheck sedang dipasang...', 'success');
        } else {
          showAlert('Pemasangan aplikasi dibatalkan.', 'info');
        }
      }
    } catch (error) {
      if (error?.name === 'AbortError') {
        showAlert('Pemasangan dibatalkan atau belum selesai.', 'info');
      } else {
        showAlert('Pemasangan aplikasi tidak dapat dimulai.', 'error');
      }
    } finally {
      installButton.removeAttribute('aria-disabled');
    }
  });
}
