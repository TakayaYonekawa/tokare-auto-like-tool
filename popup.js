/*
 * Copyright (c) 2026 Sense. All rights reserved.
 */
lc_switch('input[type=checkbox], input[type=radio]', {
  on_txt: 'ON',
  off_txt: 'OFF',
  on_color: false,
  compact_mode: true
});

const toggleFieldNames = [
  'online',
  'recentLogin',
  'newUser',
  'otherUser',
  'messageOnline',
  'messageRecentLogin',
  'messageNewUser',
  'messageOtherUser'
];

function namedCheckbox(fieldName) {
  return $('input[name="' + fieldName + '"]');
}

function disableInputs() {
  toggleFieldNames.forEach(function (fieldName) {
    lcs_disable(namedCheckbox(fieldName));
  });
  $('.message-text-box').prop('disabled', true);
  $('.limit-count-box').prop('disabled', true);
}

function enableInputs() {
  toggleFieldNames.forEach(function (fieldName) {
    lcs_enable(namedCheckbox(fieldName));
  });
  $('.message-text-box').prop('disabled', false);
  $('.limit-count-box').prop('disabled', false);
}

let running = false;
let draftTouched = false;

function saveMessageText(rawText) {
  const localStore = (typeof chrome !== 'undefined' && chrome.storage) ? chrome.storage.local : null;
  if (!localStore) {
    return;
  }
  localStore.set({ messageText: rawText });
}

if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
  chrome.storage.local.get('messageText', function (stored) {
    if (draftTouched || chrome.runtime.lastError) {
      return;
    }
    if (stored && typeof stored.messageText === 'string') {
      $('.message-text-box').val(stored.messageText);
    } else {
      saveMessageText($('.message-text-box').val());
    }
  });

  $('.message-text-box').on('input', function () {
    draftTouched = true;
    saveMessageText(this.value);
  });

  window.addEventListener('pagehide', function () {
    saveMessageText($('.message-text-box').val());
  });
}

// 起動時の処理
// content_scriptが実行中か確認する
chrome.tabs.query({ active: true, currentWindow: true }, function (openTabs) {
  const currentTab = openTabs[0];
  if (!currentTab) {
    return;
  }
  chrome.tabs.sendMessage(currentTab.id, { message: 'isStarted' }, function (status) {
    if (chrome.runtime.lastError || !status || !status.param) {
      return;
    }
    console.log(status);
    if (!status.stop) {
      running = true;
      $('#start-button')[0].value = '停止';
      disableInputs();
    }

    setTimeout(function () {
      toggleFieldNames.forEach(function (fieldName) {
        const active = Boolean(status.param[fieldName]);
        if (active && (fieldName === 'online' || fieldName === 'recentLogin')) {
          console.log(fieldName + ' on');
        }
        if (active) {
          lcs_on(namedCheckbox(fieldName));
        } else {
          lcs_off(namedCheckbox(fieldName));
        }
      });

      $('.limit-count-box').val(status.param.limitCount);
    }, 10);
  });
});

// 初期ではオンラインにチェックを入れる
// $('input[name="online"]').prop('checked',true)

// 開始ボタンクリック
$('#start-button').on('click', function () {
  const formState = {
    online: namedCheckbox('online').prop('checked'),
    recentLogin: namedCheckbox('recentLogin').prop('checked'),
    newUser: namedCheckbox('newUser').prop('checked'),
    otherUser: namedCheckbox('otherUser').prop('checked'),
    messageOnline: namedCheckbox('messageOnline').prop('checked'),
    messageRecentLogin: namedCheckbox('messageRecentLogin').prop('checked'),
    messageNewUser: namedCheckbox('messageNewUser').prop('checked'),
    messageOtherUser: namedCheckbox('messageOtherUser').prop('checked'),
    messageText: $('.message-text-box').val()
  };
  saveMessageText(formState.messageText);
  // const refreshCount = parseInt($('.refresh-count-box').val())
  let footprintLimit = parseInt($('.limit-count-box').val(), 10);
  if (!Number.isFinite(footprintLimit) || footprintLimit < 1) {
    footprintLimit = 1;
  }
  if (footprintLimit > 99999) {
    footprintLimit = 99999;
  }
  $('.limit-count-box').val(footprintLimit);
  const param = {
    online: formState.online,
    recentLogin: formState.recentLogin,
    newUser: formState.newUser,
    otherUser: formState.otherUser,
    messageOnline: formState.messageOnline,
    messageRecentLogin: formState.messageRecentLogin,
    messageNewUser: formState.messageNewUser,
    messageOtherUser: formState.messageOtherUser,
    messageText: formState.messageText,
    limitCount: footprintLimit
  };
  console.log(param); // {online: false, recentLogin: false, newUser: false, otherUser:false, limitCount:1000}

  const activeTabQuery = { active: true, currentWindow: true };
  if (!running) {
    chrome.tabs.query(activeTabQuery, function (openTabs) {
      const currentTab = openTabs[0];
      if (!currentTab) {
        return;
      }
      chrome.tabs.sendMessage(currentTab.id, { message: 'start', param: param }, function () {
        if (chrome.runtime.lastError) {
          return;
        }
      });
    });
    running = true;
    $('#start-button')[0].value = '停止';
    disableInputs();
  } else {
    chrome.tabs.query(activeTabQuery, function (openTabs) {
      const currentTab = openTabs[0];
      if (!currentTab) {
        return;
      }
      chrome.tabs.sendMessage(currentTab.id, { message: 'stop' }, function () {
        if (chrome.runtime.lastError) {
          return;
        }
      });
    });
    running = false;
    $('#start-button')[0].value = '開始';
    enableInputs();
  }
});
