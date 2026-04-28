// Словарь всех поддерживаемых валют
const CURRENCIES = {
  'USD': { symbol: '$', name: 'US Dollar' },
  'EUR': { symbol: '€', name: 'Euro' },
  'GBP': { symbol: '£', name: 'British Pound' },
  'RUB': { symbol: '₽', name: 'Russian Ruble' },
  'UAH': { symbol: '₴', name: 'Ukrainian Hryvnia' },
  'KZT': { symbol: '₸', name: 'Kazakhstani Tenge' },
  'TRY': { symbol: '₺', name: 'Turkish Lira' },
  'CNY': { symbol: '¥', name: 'Chinese Yuan' },
  'JPY': { symbol: '¥', name: 'Japanese Yen' },
  'INR': { symbol: '₹', name: 'Indian Rupee' },
  'BRL': { symbol: 'R$', name: 'Brazilian Real' },
  'AUD': { symbol: 'A$', name: 'Australian Dollar' },
  'CAD': { symbol: 'C$', name: 'Canadian Dollar' },
  'SGD': { symbol: 'S$', name: 'Singapore Dollar' },
  'HKD': { symbol: 'HK$', name: 'Hong Kong Dollar' },
  'NZD': { symbol: 'NZ$', name: 'New Zealand Dollar' },
  'CHF': { symbol: 'CHF', name: 'Swiss Franc' },
  'SEK': { symbol: 'kr', name: 'Swedish Krona' },
  'NOK': { symbol: 'kr', name: 'Norwegian Krone' },
  'DKK': { symbol: 'kr', name: 'Danish Krone' },
  'PLN': { symbol: 'zł', name: 'Polish Zloty' },
  'CZK': { symbol: 'Kč', name: 'Czech Koruna' },
  'HUF': { symbol: 'Ft', name: 'Hungarian Forint' },
  'RON': { symbol: 'lei', name: 'Romanian Leu' },
  'HRK': { symbol: 'kn', name: 'Croatian Kuna' },
  'BGN': { symbol: 'лв', name: 'Bulgarian Lev' },
  'ISK': { symbol: 'kr', name: 'Icelandic Króna' },
  'THB': { symbol: '฿', name: 'Thai Baht' },
  'MYR': { symbol: 'RM', name: 'Malaysian Ringgit' },
  'PHP': { symbol: '₱', name: 'Philippine Peso' },
  'VND': { symbol: '₫', name: 'Vietnamese Dong' },
  'IDR': { symbol: 'Rp', name: 'Indonesian Rupiah' },
  'KRW': { symbol: '₩', name: 'South Korean Won' },
  'ZAR': { symbol: 'R', name: 'South African Rand' },
  'AED': { symbol: 'د.إ', name: 'UAE Dirham' },
  'SAR': { symbol: 'ر.س', name: 'Saudi Riyal' },
  'QAR': { symbol: 'ر.ق', name: 'Qatari Riyal' },
  'ILS': { symbol: '₪', name: 'Israeli Shekel' },
  'MXN': { symbol: '$', name: 'Mexican Peso' },
  'CLP': { symbol: '$', name: 'Chilean Peso' },
  'COP': { symbol: '$', name: 'Colombian Peso' },
  'ARS': { symbol: '$', name: 'Argentine Peso' },
  'PEN': { symbol: 'S/', name: 'Peruvian Sol' }
};

// Определяем текущую валюту Steam по символам в балансе
function detectSteamCurrency() {
  // Сначала пытаемся определить по коду в URL
  const url = window.location.href;
  
  // Извлекаем код страны из URL
  if (url.includes('steampowered.com/')) {
    const urlParams = new URLSearchParams(window.location.search);
    const cc = urlParams.get('cc');
    if (cc) {
      const ccTourrency = {
        'us': 'USD', 'gb': 'GBP', 'eu': 'EUR', 'at': 'EUR', 'be': 'EUR', 'bg': 'BGN',
        'hr': 'HRK', 'cy': 'EUR', 'cz': 'CZK', 'dk': 'DKK', 'ee': 'EUR', 'fr': 'EUR',
        'de': 'EUR', 'gr': 'EUR', 'hu': 'HUF', 'ie': 'EUR', 'it': 'EUR', 'lv': 'EUR',
        'lt': 'EUR', 'lu': 'EUR', 'mt': 'EUR', 'nl': 'EUR', 'pl': 'PLN', 'pt': 'EUR',
        'ro': 'RON', 'sk': 'EUR', 'si': 'EUR', 'es': 'EUR', 'se': 'SEK', 'ch': 'CHF',
        'gb': 'GBP', 'ua': 'UAH', 'ru': 'RUB', 'kz': 'KZT', 'by': 'RUB', 'tr': 'TRY',
        'ae': 'AED', 'il': 'ILS', 'sa': 'SAR', 'qa': 'QAR', 'hk': 'HKD', 'tw': 'TWD',
        'jp': 'JPY', 'kr': 'KRW', 'cn': 'CNY', 'my': 'MYR', 'ph': 'PHP', 'sg': 'SGD',
        'th': 'THB', 'vn': 'VND', 'id': 'IDR', 'in': 'INR', 'au': 'AUD', 'nz': 'NZD',
        'br': 'BRL', 'mx': 'MXN', 'ar': 'ARS', 'cl': 'CLP', 'co': 'COP', 'pe': 'PEN',
        'za': 'ZAR', 'no': 'NOK', 'dk': 'DKK', 'is': 'ISK', 'ca': 'CAD'
      };
      if (ccTourrency[cc]) return ccTourrency[cc];
    }
  }
  
  // Ищем элементы с балансом и ценами
  const textNodes = [];
  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    null,
    false
  );
  
  let node;
  let iterations = 0;
  while ((node = walker.nextNode()) && iterations < 200) {
    iterations++;
    const text = node.nodeValue;
    if (text && text.length > 0 && text.length < 500) {
      textNodes.push(text);
    }
  }
  
  const fullText = textNodes.join(' ');
  
  // Проверяем по символам валют (в порядке вероятности)
  if (fullText.match(/₽|руб\.|RUB/i)) return 'RUB';
  if (fullText.match(/₴|грн\.|UAH/i)) return 'UAH';
  if (fullText.match(/₸|тг\.|KZT/i)) return 'KZT';
  if (fullText.match(/€|EUR/i)) return 'EUR';
  if (fullText.match(/£|GBP/i)) return 'GBP';
  if (fullText.match(/₺|TRY/i)) return 'TRY';
  if (fullText.match(/₹|INR/i)) return 'INR';
  if (fullText.match(/₩|KRW/i)) return 'KRW';
  if (fullText.match(/¥|CNY|RMB/i)) return 'CNY';
  if (fullText.match(/R\$|BRL/i)) return 'BRL';
  if (fullText.match(/A\$|AUD/i)) return 'AUD';
  if (fullText.match(/C\$|CAD/i)) return 'CAD';
  if (fullText.match(/zł|PLN/i)) return 'PLN';
  if (fullText.match(/Kč|CZK/i)) return 'CZK';
  if (fullText.match(/kr|SEK|NOK|DKK|ISK/i)) return 'SEK';
  if (fullText.match(/CHF/i)) return 'CHF';
  if (fullText.match(/HUF/i)) return 'HUF';
  if (fullText.match(/RON|lei/i)) return 'RON';
  if (fullText.match(/kn|HRK/i)) return 'HRK';
  if (fullText.match(/лв|BGN/i)) return 'BGN';
  if (fullText.match(/฿|THB/i)) return 'THB';
  if (fullText.match(/RM|MYR/i)) return 'MYR';
  if (fullText.match(/₱|PHP/i)) return 'PHP';
  if (fullText.match(/₫|VND/i)) return 'VND';
  if (fullText.match(/Rp|IDR/i)) return 'IDR';
  if (fullText.match(/S\$|SGD/i)) return 'SGD';
  if (fullText.match(/HK\$|HKD/i)) return 'HKD';
  if (fullText.match(/NZ\$|NZD/i)) return 'NZD';
  if (fullText.match(/د\.إ|AED/i)) return 'AED';
  if (fullText.match(/ر\.س|SAR/i)) return 'SAR';
  if (fullText.match(/ر\.ق|QAR/i)) return 'QAR';
  if (fullText.match(/₪|ILS/i)) return 'ILS';
  if (fullText.match(/\$|USD/i)) return 'USD';
  
  return 'USD'; // По умолчанию
}

// Конвертация валют с fallback на кэш
async function getExchangeRate(from, to, forceRefresh = false) {
  const details = await getExchangeRateDetails(from, to, forceRefresh);
  return details?.rate || null;
}

async function getExchangeRateDetails(from, to, forceRefresh = false) {
  if (from === to) return { rate: 1, fromCache: true, timestamp: Date.now() };

  const cacheKey = `rate_${from}_${to}`;
  const cacheTime = `time_${from}_${to}`;
  const now = Date.now();
  const freshTtlMs = 6 * 3600 * 1000;
  const staleTtlMs = 7 * 24 * 3600 * 1000;

  const cached = await chrome.storage.local.get([cacheKey, cacheTime]);
  const cachedRate = cached[cacheKey];
  const cachedTime = cached[cacheTime];
  const cacheAge = cachedTime ? now - cachedTime : Infinity;

  if (!forceRefresh && cachedRate && cacheAge < freshTtlMs) {
    return { rate: cachedRate, fromCache: true, timestamp: cachedTime };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(`https://api.exchangerate-api.com/v4/latest/${from}`, { signal: controller.signal });
    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    if (data.rates && data.rates[to]) {
      const rate = data.rates[to];
      await chrome.storage.local.set({
        [cacheKey]: rate,
        [cacheTime]: now
      });
      return { rate, fromCache: false, timestamp: now };
    }
  } catch (error) {
    console.error('Currency conversion error:', error);
  }

  if (cachedRate && cacheAge < staleTtlMs) {
    return { rate: cachedRate, fromCache: true, timestamp: cachedTime };
  }

  return null;
}

// Извлекаем число из строки с валютой
function extractPrice(text) {
  if (!text) return NaN;
  
  // Удаляем все символы кроме цифр, точек, запятых и пробелов
  let cleaned = text.trim().match(/[\d\s,.]+/);
  if (!cleaned) return NaN;
  
  cleaned = cleaned[0].replace(/[\s\u00A0]/g, '').replace(',', '.');
  
  // Если несколько точек, оставляем только последнюю как разделитель (1.200.50 => 1200.50)
  const parts = cleaned.split('.');
  if (parts.length > 2) {
    // Проверяем, есть ли в последней части 2 цифры (признак копейки/центов)
    if (parts[parts.length - 1].length === 2) {
      cleaned = parts.slice(0, -1).join('') + '.' + parts[parts.length - 1];
    } else {
      // Иначе просто конкатенируем
      cleaned = cleaned.replace(/\./g, '');
    }
  }
  
  const price = parseFloat(cleaned);
  return isNaN(price) || price < 0 ? NaN : price;
}

// Форматирует цену с настройками пользователя
function formatPriceWithSettings(price, decimalPlaces = 2, thousandsSeparator = 'comma') {
  const value = Number.isFinite(price) ? price : 0;
  const fixed = value.toFixed(decimalPlaces);
  let [integerPart, decimalPart] = fixed.split('.');

  let separator = ',';
  if (thousandsSeparator === 'dot') separator = '.';
  if (thousandsSeparator === 'space') separator = ' ';
  if (thousandsSeparator === 'none') separator = '';

  if (separator) {
    integerPart = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
  }

  return decimalPlaces > 0 ? `${integerPart}.${decimalPart}` : integerPart;
}

function formatPrice(price) {
  return formatPriceWithSettings(price, 2, 'comma');
}

