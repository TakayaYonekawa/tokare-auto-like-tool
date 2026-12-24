/*
 * Copyright (c) 2026 Sense. All rights reserved.
 */
function setPageDialogs(muted) {
  return new Promise(function (resolve) {
    const command = muted ? 'silenceDialogs' : 'restoreDialogs';
    chrome.runtime.sendMessage({ message: command }, function () {
      resolve();
    });
  });
}

let dialogEpoch = 0;

async function online_like(param) {
  function waitUnthrottled(durationMs) {
    return new Promise(function (resolve) {
      let finished = false;
      function complete() {
        if (finished) {
          return;
        }
        finished = true;
        resolve();
      }
      const fallbackTimer = setTimeout(complete, durationMs + 1000);
      try {
        chrome.runtime.sendMessage({ message: 'sleep', msec: durationMs }, function () {
          clearTimeout(fallbackTimer);
          void chrome.runtime.lastError;
          complete();
        });
      } catch (err) {
        clearTimeout(fallbackTimer);
        setTimeout(complete, durationMs);
      }
    });
  }

  function pauseInSlices(durationMs) {
    return new Promise(function (resolve) {
      const sliceMs = 200;
      let elapsedMs = 0;
      function nextSlice() {
        if (halted || elapsedMs >= durationMs) {
          resolve();
          return;
        }
        const chunkMs = Math.min(sliceMs, durationMs - elapsedMs);
        elapsedMs += chunkMs;
        waitUnthrottled(chunkMs).then(nextSlice);
      }
      nextSlice();
    });
  }

  jq = $;
  const dialogToken = ++dialogEpoch;
  await setPageDialogs(true);

  try {
    const footprintLimit = parseInt(param.limitCount, 10);
    if (!Number.isFinite(footprintLimit) || footprintLimit < 1) {
      console.log('自動停止の人数が正しくないため停止しました');
      halted = true;
      return;
    }
    console.log(`自動停止: ${footprintLimit}人`);

    let handled = 0;
    let stalledLoads = 0;
    while (handled < footprintLimit) {
      if (halted) {
        return;
      }
      const cards = document.querySelectorAll('#matchableUsers .radius0');
      const card = cards[handled];
      if (!card) {
        const countBefore = cards.length;
        const tailCard = cards[cards.length - 1];
        if (tailCard) {
          tailCard.scrollIntoView({ block: 'end' });
        }
        const userList = document.querySelector('#matchableUsers');
        if (userList) {
          userList.scrollTop = userList.scrollHeight;
        }
        scrollTo(0, document.body.scrollHeight);
        await pauseInSlices(1500 + Math.random() * 500);
        if (halted) {
          return;
        }
        const countAfter = document.querySelectorAll('#matchableUsers .radius0').length;
        if (countAfter <= countBefore) {
          stalledLoads += 1;
          if (stalledLoads >= 3) {
            console.log(`一覧の最後まで到達したため ${handled}人で停止しました（上限 ${footprintLimit}人）`);
            break;
          }
        } else {
          stalledLoads = 0;
        }
        continue;
      }
      stalledLoads = 0;

      console.log(`${handled + 1}/${footprintLimit}番目処理開始`);
      card.click();
      await pauseInSlices(2000 + Math.random() * 500);
      if (halted) {
        return;
      }

      const onlineMark = Array.from(document.querySelectorAll('div')).filter(function (node) {
        return node.textContent == 'オンライン';
      }).length === 1;

      const recentMark = Array.from(document.querySelectorAll('div')).filter(function (node) {
        return node.textContent == '24時間以内';
      }).length === 1;

      const newMark = Array.from(document.querySelectorAll('.viewport > div')).filter(function (node) {
        return node.style.background.includes('new.png');
      }).length === 1;

      let profileTags = '';
      if (onlineMark) {
        profileTags += 'オンライン ';
      }
      if (recentMark) {
        profileTags += '24時間以内 ';
      }
      if (newMark) {
        profileTags += 'new ';
      }

      const likeTarget = (param.online && onlineMark) || (param.recentLogin && recentMark) || (param.newUser && newMark) || param.otherUser;
      const messageTarget = (param.messageOnline && onlineMark) || (param.messageRecentLogin && recentMark) || (param.messageNewUser && newMark) || param.messageOtherUser;
      const actionLabel = messageTarget ? 'メッセージ' : (likeTarget ? 'いいね' : '');

      const userButtons = Array.from(document.querySelectorAll('#user_buttons a'));
      const alreadySent = userButtons.some(function (node) {
        return node.textContent.trim() === 'メッセージを送る';
      });

      if (messageTarget && alreadySent) {
        console.log(`${profileTags} 送信済みのためメッセージはスキップ`);
      } else if (actionLabel) {
        const actionLink = userButtons.find(function (node) {
          return node.textContent.trim() === actionLabel;
        });
        if (actionLink) {
          actionLink.click();
          if (actionLabel === 'メッセージ') {
            const fallbackText = 'はじめまして、たかやと言います。\n写真の髪型似合ってますね☺️';
            const messageText = typeof param.messageText === 'string' ? param.messageText : fallbackText;
            function elementVisible(node) {
              if (!node) {
                return false;
              }
              const computed = window.getComputedStyle(node);
              if (computed.display === 'none' || computed.visibility === 'hidden' || Number(computed.opacity) === 0) {
                return false;
              }
              const rect = node.getBoundingClientRect();
              if (rect.width > 0 && rect.height > 0) {
                return true;
              }
              if (node.offsetWidth > 0 && node.offsetHeight > 0) {
                return true;
              }
              return document.visibilityState === 'hidden';
            }
            let messageField = null;
            let stableHits = 0;
            for (let attempt = 0; attempt < 25; attempt++) {
              const candidate = document.querySelector('#messageForm textarea');
              if (candidate && elementVisible(candidate)) {
                stableHits = candidate === messageField ? stableHits + 1 : 1;
                messageField = candidate;
                if (stableHits >= 2) {
                  break;
                }
              } else {
                messageField = null;
                stableHits = 0;
              }
              await pauseInSlices(200);
              if (halted) {
                return;
              }
            }
            if (!messageText.trim()) {
              console.log('メッセージが空のためスキップ');
            } else if (messageField && elementVisible(messageField)) {
              messageField.focus();
              messageField.value = messageText;
              messageField.dispatchEvent(new Event('input', { bubbles: true }));
              messageField.dispatchEvent(new Event('change', { bubbles: true }));
              await pauseInSlices(400);
              if (halted) {
                return;
              }
              const submit = messageField.closest('form').querySelector('input[type="submit"]');
              if (submit) {
                submit.click();
                console.log(`${profileTags} 女の子にメッセージを送信しました!`);
              }
              await pauseInSlices(2000 + Math.random() * 300);
              if (halted) {
                return;
              }
              const messageForm = document.querySelector('#messageForm');
              if (messageForm) {
                messageForm.style.display = 'none';
              }
            } else {
              console.log('メッセージ入力欄が表示されなかったためスキップ');
            }
          } else {
            console.log(`${profileTags} 女の子に${actionLabel}しました!`);
            await pauseInSlices(2000 + Math.random() * 300);
            if (halted) {
              return;
            }
          }
        }
      } else {
        console.log('対象外のためスキップ');
      }

      function profile_close() {
        $('#userProfile').hide();
        $('#mainContent').show();
        $('html,body').scrollTop(0, (handled - 1) * 245 / 2);
        $(window).data('loading', false);
        // jq('a.hmenu_close').trigger('click')
        // jq('a.hmenu_close')[0].dispatchEvent(new MouseEvent("click"));
      }
      // profile_close()
      document.getElementsByClassName('hmenu_close')[1].click();

      scrollTo(0, handled * 245 / 2);

      await pauseInSlices(2000 + Math.random() * 500);
      if (halted) {
        return;
      }
      handled += 1;
    }
    if (handled >= footprintLimit) {
      console.log(`上限 ${footprintLimit}人に達したため停止しました`);
      halted = true;
      alert(`上限の${footprintLimit}人に達したため停止しました`);
    }
    halted = true;
    return;
  } finally {
    await waitUnthrottled(1500);
    if (dialogToken === dialogEpoch) {
      await setPageDialogs(false);
    }
  }
}

let halted = true;
let savedParam = {
  online: true,
  recentLogin: true,
  newUser: true,
  otherUser: false,
  messageOnline: false,
  messageRecentLogin: false,
  messageNewUser: false,
  messageOtherUser: false,
  messageText: 'はじめまして、たかやと言います。\n写真の髪型似合ってますね☺️',
  limitCount: 1000
};

// popup.jsからの開始、停止メッセージの受信
chrome.runtime.onMessage.addListener(function (incoming, sender, sendResponse) {
  console.log(incoming.message);
  const kind = incoming.message;
  if (kind === 'sleep' || kind === 'silenceDialogs' || kind === 'restoreDialogs') {
    return;
  }
  if (kind === 'isStarted') {
    sendResponse({ stop: halted, param: savedParam });
    return true;
  }

  if (halted && kind === 'start') {
    console.log(incoming.param); // {online: false, recentLogin: false, newUser: false}
    halted = false;
    savedParam = incoming.param;
    online_like(incoming.param);
  }
  if (kind === 'stop') {
    halted = true;
  }
  sendResponse({ ok: true });
  return true;
});
