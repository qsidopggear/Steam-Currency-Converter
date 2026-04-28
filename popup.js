let appState = {
  sourceCurrency: 'USD',
  targetCurrency: '',
  exchangeRate: 1,
  theme: 'dark',
  notifications: true,
  saveCurrency: true,
  decimalPlaces: 2,
  thousandsSeparator: 'comma',
  lastRateTimestamp: 0
};

document.addEventListener('DOMContentLoaded', async () => {
  try {
    const saved = await chrome.storage.local.get(appState);
    appState = { ...appState, ...saved };
    applyTheme();
    initializeUI();
    loadSettings();
    setupEventListeners();
    console.log('[Steam Converter Popup] Ready', appState);
  } catch (error) {
    console.error('[Steam Converter Popup] Init error:', error);
    showStatus('Не удалось загрузить настройки', 'error');
  }
});

function initializeUI() {
  const targetCurrencySelect = document.getElementById('targetCurrency');
  const currentCurrencyDiv = document.getElementById('currentCurrency');
  const sortedCodes = Object.keys(CURRENCIES).sort((a, b) => CURRENCIES[a].name.localeCompare(CURRENCIES[b].name));

  sortedCodes.forEach((code) => {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = `${CURRENCIES[code].symbol} ${code} - ${CURRENCIES[code].name}`;
    targetCurrencySelect.appendChild(option);
  });

  if (CURRENCIES[appState.sourceCurrency]) {
    currentCurrencyDiv.textContent = `${CURRENCIES[appState.sourceCurrency].symbol} ${appState.sourceCurrency}`;
  }

  if (appState.targetCurrency && appState.targetCurrency !== appState.sourceCurrency) {
    targetCurrencySelect.value = appState.targetCurrency;
    updateExchangeRateInfo();
  }
}

async function updateExchangeRateInfo(forceRefresh = false) {
  const targetCurrency = document.getElementById('targetCurrency').value;
  const exchangeRateInfo = document.getElementById('exchangeRateInfo');
  const rateMeta = document.getElementById('rateMeta');
  const previewAmountRaw = Number(document.getElementById('previewAmount').value || 0);
  const previewAmount = Number.isFinite(previewAmountRaw) ? Math.max(previewAmountRaw, 0) : 0;

  if (!targetCurrency) {
    exchangeRateInfo.textContent = 'Выберите валюту для просмотра курса';
    rateMeta.textContent = '';
    return;
  }

  exchangeRateInfo.textContent = 'Загрузка курса...';
  rateMeta.textContent = '';

  try {
    const details = await getExchangeRateDetails(appState.sourceCurrency, targetCurrency, forceRefresh);
    if (!details || !details.rate) {
      throw new Error('Курс недоступен');
    }

    appState.exchangeRate = details.rate;
    appState.lastRateTimestamp = details.timestamp || Date.now();
    await saveState();

    const converted = formatPriceWithSettings(previewAmount * details.rate, appState.decimalPlaces, appState.thousandsSeparator);
    exchangeRateInfo.innerHTML =
      `<strong>1 ${appState.sourceCurrency} = ${details.rate.toFixed(6)} ${targetCurrency}</strong>` +
      `<span>${formatPriceWithSettings(previewAmount, appState.decimalPlaces, appState.thousandsSeparator)} ${appState.sourceCurrency} ≈ ${converted} ${targetCurrency}</span>`;

    rateMeta.textContent = `${details.fromCache ? 'Кэшированный' : 'Актуальный'} курс, обновлен ${new Date(appState.lastRateTimestamp).toLocaleTimeString()}`;
  } catch (error) {
    exchangeRateInfo.textContent = 'Не удалось получить курс';
    rateMeta.textContent = 'Проверьте интернет или попробуйте обновить вручную';
    console.error('Exchange rate error:', error);
  }
}

function setupEventListeners() {
  document.getElementById('settingsBtn').addEventListener('click', showSettings);
  document.getElementById('targetCurrency').addEventListener('change', () => updateExchangeRateInfo(false));
  document.getElementById('refreshRateBtn').addEventListener('click', () => updateExchangeRateInfo(true));
  document.getElementById('previewAmount').addEventListener('input', () => updateExchangeRateInfo(false));
  document.getElementById('applyButton').addEventListener('click', applyConversion);
  document.getElementById('resetButton').addEventListener('click', resetConversion);
  document.getElementById('themeBtn').addEventListener('click', toggleTheme);
  document.getElementById('backBtn').addEventListener('click', showConverter);
  document.getElementById('notificationsToggle').addEventListener('click', toggleSetting('notifications'));
  document.getElementById('saveCurrencyToggle').addEventListener('click', toggleSetting('saveCurrency'));
  document.getElementById('darkThemeToggle').addEventListener('click', toggleSetting('darkTheme'));

  document.getElementById('decimalPlaces').addEventListener('change', (e) => {
    appState.decimalPlaces = Number.parseInt(e.target.value, 10);
    saveState();
    updateExchangeRateInfo(false);
  });

  document.getElementById('thousandsSeparator').addEventListener('change', (e) => {
    appState.thousandsSeparator = e.target.value;
    saveState();
    updateExchangeRateInfo(false);
  });
}

function showConverter() {
  document.getElementById('converterView').classList.add('active');
  document.getElementById('settingsView').classList.remove('active');
}

function showSettings() {
  document.getElementById('converterView').classList.remove('active');
  document.getElementById('settingsView').classList.add('active');
}

async function applyConversion() {
  const targetCurrency = document.getElementById('targetCurrency').value;
  if (!targetCurrency) return showStatus('Пожалуйста, выберите валюту', 'error');
  if (targetCurrency === appState.sourceCurrency) return showStatus('Целевая валюта должна отличаться от текущей', 'error');

  try {
    const details = await getExchangeRateDetails(appState.sourceCurrency, targetCurrency, false);
    if (!details || !details.rate || details.rate === 1) {
      showStatus('Курс недоступен. Проверьте интернет', 'error');
      return;
    }

    appState.targetCurrency = targetCurrency;
    appState.exchangeRate = details.rate;
    appState.lastRateTimestamp = details.timestamp || Date.now();
    await saveState();

    if (!appState.saveCurrency) {
      await chrome.storage.local.remove(['targetCurrency']);
    }

    const tab = await getActiveSteamTab();
    if (!tab) {
      showStatus('Откройте страницу Steam и повторите', 'error');
      return;
    }

    chrome.tabs.sendMessage(
      tab.id,
      {
        action: 'convertCurrency',
        targetCurrency,
        sourceCurrency: appState.sourceCurrency,
        settings: {
          decimalPlaces: appState.decimalPlaces,
          thousandsSeparator: appState.thousandsSeparator
        }
      },
      (response) => {
        if (chrome.runtime.lastError) {
          showStatus('Не удалось связаться со страницей Steam', 'error');
        } else if (response?.success) {
          showStatus('Конвертация применена', 'success');
          setTimeout(() => window.close(), 1200);
        } else {
          showStatus(response?.error || 'Ошибка конвертации', 'error');
        }
      }
    );
  } catch (error) {
    showStatus(`Ошибка: ${error.message}`, 'error');
    console.error('Conversion error:', error);
  }
}

async function resetConversion() {
  try {
    appState.targetCurrency = '';
    await chrome.storage.local.remove(['targetCurrency']);
    await saveState();

    const tab = await getActiveSteamTab();
    if (!tab) {
      showStatus('Конвертация отключена. Steam-страница не найдена', 'info');
      return;
    }

    chrome.tabs.sendMessage(
      tab.id,
      {
        action: 'convertCurrency',
        targetCurrency: appState.sourceCurrency,
        sourceCurrency: appState.sourceCurrency
      },
      () => {
        if (chrome.runtime.lastError) {
          showStatus('Отключено локально. Обновите страницу Steam', 'info');
          return;
        }
        showStatus('Конвертация отключена', 'success');
        document.getElementById('targetCurrency').value = '';
        document.getElementById('rateMeta').textContent = '';
        setTimeout(() => window.close(), 1200);
      }
    );
  } catch (error) {
    showStatus('Ошибка при отключении', 'error');
  }
}

function showStatus(message, type) {
  const statusDiv = document.getElementById('status');
  statusDiv.textContent = message;
  statusDiv.className = `status show ${type}`;
  setTimeout(() => statusDiv.classList.remove('show'), 3000);
}

function loadSettings() {
  document.getElementById('decimalPlaces').value = appState.decimalPlaces;
  document.getElementById('thousandsSeparator').value = appState.thousandsSeparator;
  document.getElementById('notificationsToggle').classList.toggle('active', appState.notifications);
  document.getElementById('saveCurrencyToggle').classList.toggle('active', appState.saveCurrency);
  document.getElementById('darkThemeToggle').classList.toggle('active', appState.theme === 'dark');
}

function toggleSetting(settingName) {
  return async () => {
    const toggleBtn = document.getElementById(`${settingName}Toggle`);
    const key = settingName.replace('Toggle', '');

    if (settingName === 'darkThemeToggle') {
      appState.theme = appState.theme === 'dark' ? 'light' : 'dark';
      applyTheme();
    } else {
      appState[key] = !appState[key];
    }

    toggleBtn.classList.toggle('active');
    await saveState();
  };
}

function applyTheme() {
  document.body.setAttribute('data-theme', appState.theme);
  document.getElementById('themeBtn').textContent = appState.theme === 'dark' ? '🌙' : '☀️';
}

function toggleTheme() {
  appState.theme = appState.theme === 'dark' ? 'light' : 'dark';
  applyTheme();
  saveState();
}

async function saveState() {
  await chrome.storage.local.set(appState);
}

async function getActiveSteamTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab || !tab.id || !tab.url) return null;
  if (!tab.url.includes('store.steampowered.com') && !tab.url.includes('steamcommunity.com')) return null;
  return tab;
}
