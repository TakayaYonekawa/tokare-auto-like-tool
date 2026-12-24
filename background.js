/*
 * Copyright (c) 2026 Sense. All rights reserved.
 */
chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
  const kind = request.message;

  if (kind === 'sleep') {
    const delayMs = Math.min(10000, Math.max(0, Number(request.msec) || 0));
    setTimeout(function () {
      sendResponse({ ok: true });
    }, delayMs);
    return true;
  }

  const muteDialogs = kind === 'silenceDialogs';
  const restoreDialogs = kind === 'restoreDialogs';
  if (!muteDialogs && !restoreDialogs) {
    return;
  }
  if (!sender.tab || !sender.tab.id) {
    sendResponse({ ok: false });
    return;
  }

  chrome.scripting.executeScript({
    target: { tabId: sender.tab.id, allFrames: true },
    world: 'MAIN',
    func: function (muted) {
      if (!window.__tcOrigAlert) {
        window.__tcOrigAlert = window.alert.bind(window);
        window.__tcOrigConfirm = window.confirm.bind(window);
      }
      if (muted) {
        window.alert = function () {};
        window.confirm = function () { return true; };
      } else {
        window.alert = window.__tcOrigAlert;
        window.confirm = window.__tcOrigConfirm;
      }
      if (!navigator.locks) {
        return;
      }
      window.__tcKeepAliveWanted = muted;
      if (muted) {
        if (window.__tcKeepAlivePending || window.__tcReleaseKeepAlive) {
          return;
        }
        window.__tcKeepAlivePending = true;
        navigator.locks.request('tc-auto-like-keepalive', { mode: 'shared' }, function () {
          window.__tcKeepAlivePending = false;
          return new Promise(function (resolve) {
            if (!window.__tcKeepAliveWanted) {
              resolve();
              return;
            }
            window.__tcReleaseKeepAlive = resolve;
          });
        });
      } else if (typeof window.__tcReleaseKeepAlive === 'function') {
        const unlock = window.__tcReleaseKeepAlive;
        window.__tcReleaseKeepAlive = null;
        unlock();
      }
    },
    args: [muteDialogs]
  }).then(function () {
    sendResponse({ ok: true });
  }).catch(function () {
    sendResponse({ ok: false });
  });
  return true;
});
