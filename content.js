let sourceCurrency = 'USD';
let targetCurrency = '';
let exchangeRate = 1;
let conversionActive = false;
let observer;
let processedNodes = new WeakSet();
let formatSettings = {
  decimalPlaces: 2,
  thousandsSeparator: 'comma'
};

// Регулярки для поиска цен в тексте
const pricePatterns = [
  /[\d,.\s]+\s?[$€₽₴₸₺¥₹R$A$C$krłFtzł]/g,  // Цена + символ (например: 100.50 $)
  /[$€₽₴₸₺¥₹]\s?[\d,.\s]+/g,  // Символ + цена (например: $ 100.50)
  /[\d\s,.]+ (руб\.|грн\.|тг\.)/gi,  // Цена + текстовое обозначение валюты
];

// Инициализация при загрузке страницы
async function initialize() {
  try {
    // Определяем текущую валюту Steam
    sourceCurrency = detectSteamCurrency();
    console.log('[Steam Converter] Detected currency:', sourceCurrency);
    
    // Сохраняем текущую валюту
    await chrome.storage.local.set({ sourceCurrency });
    
    // Загружаем настройки
    const settings = await chrome.storage.local.get([
      'targetCurrency',
      'saveCurrency',
      'decimalPlaces',
      'thousandsSeparator'
    ]);

    if (Number.isInteger(settings.decimalPlaces)) {
      formatSettings.decimalPlaces = settings.decimalPlaces;
    }
    if (settings.thousandsSeparator) {
      formatSettings.thousandsSeparator = settings.thousandsSeparator;
    }

    if (settings.saveCurrency !== false && settings.targetCurrency && settings.targetCurrency !== sourceCurrency) {
      targetCurrency = settings.targetCurrency;
      console.log('[Steam Converter] Restoring saved conversion:', sourceCurrency, '=>', targetCurrency);
      
      // Получаем курс конвертации
      exchangeRate = await getExchangeRate(sourceCurrency, targetCurrency);
      console.log('[Steam Converter] Exchange rate:', exchangeRate);
      
      if (exchangeRate && exchangeRate !== 1) {
        conversionActive = true;
        applyConversion();
        startObserver();
      }
    }
  } catch (error) {
    console.error('[Steam Converter] Initialization error:', error);
  }
}

// Обработчик сообщений от popup.js
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'convertCurrency') {
    const newTargetCurrency = request.targetCurrency;
    const reqSourceCurrency = request.sourceCurrency || sourceCurrency;
    
    console.log('[Steam Converter] Conversion request:', reqSourceCurrency, '=>', newTargetCurrency);
    
    const incomingSettings = request.settings || {};
    formatSettings.decimalPlaces = Number.isInteger(incomingSettings.decimalPlaces) ? incomingSettings.decimalPlaces : 2;
    formatSettings.thousandsSeparator = incomingSettings.thousandsSeparator || 'comma';

    convertAndApply(reqSourceCurrency, newTargetCurrency).then(() => {
      console.log('[Steam Converter] Conversion applied successfully');
      sendResponse({ success: true });
    }).catch(error => {
      console.error('[Steam Converter] Conversion error:', error);
      sendResponse({ success: false, error: error.message });
    });
    
    return true; // Асинхронный ответ
  }
});

// Преобразуем валюту и применяем изменения
async function convertAndApply(from, to) {
  if (from === to) {
    conversionActive = false;
    if (observer) observer.disconnect();
    // Перезагружаем страницу, чтобы вернуть оригинальные цены
    location.reload();
    return;
  }
  
  sourceCurrency = from;
  targetCurrency = to;
  const rate = await getExchangeRate(from, to);
  if (!rate) {
    throw new Error('Курс недоступен');
  }
  exchangeRate = rate;
  
  if (exchangeRate) {
    conversionActive = true;
    processedNodes = new WeakSet(); // Очищаем кеш уже обработанных узлов
    applyConversion();
    
    if (observer) observer.disconnect();
    startObserver();
  }
}

// Применяем конвертацию ко всей странице
function applyConversion() {
  if (!conversionActive || !exchangeRate) return;
  if (!document.body) return;
  
  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    null,
    false
  );
  
  const nodesToUpdate = [];
  let node;
  
  while (node = walker.nextNode()) {
    // Пропускаем уже обработанные узлы
    if (processedNodes.has(node)) continue;
    
    const parent = node.parentElement;
    
    // Пропускаем скрипты, стили и поля ввода
    if (!parent || 
        ['SCRIPT', 'STYLE', 'INPUT', 'TEXTAREA', 'NOSCRIPT'].includes(parent.tagName) ||
        parent.style.display === 'none' ||
        parent.getAttribute('data-converted') === 'true') {
      continue;
    }
    
    const originalText = node.nodeValue;
    if (!originalText || originalText.trim().length === 0) continue;
    
    // Проверяем, содержит ли текст цену
    let hasPrice = false;
    for (let pattern of pricePatterns) {
      if (pattern.test(originalText)) {
        hasPrice = true;
        pattern.lastIndex = 0;
        break;
      }
    }
    
    if (hasPrice) {
      nodesToUpdate.push(node);
    }
  }
  
  // Преобразуем найденные узлы
  nodesToUpdate.forEach(node => {
    try {
      const originalText = node.nodeValue;
      const convertedText = convertPricesInText(originalText);
      
      if (convertedText !== originalText) {
        node.nodeValue = convertedText;
        processedNodes.add(node); // Добавляем в кеш обработанных узлов
      }
    } catch (error) {
      console.error('[Steam Converter] Error processing node:', error);
    }
  });
}

// Преобразует цены в тексте
function convertPricesInText(text) {
  let result = text;
  
  // Паттерн 1: Цена + символ (100.50 $)
  result = result.replace(/(\d[\d,.\s]*?)(\s?)(\$|€|₽|₴|₸|₺)/g, (match, price, space, symbol) => {
    const numericPrice = extractPrice(price);
    if (!isNaN(numericPrice) && numericPrice > 0) {
      const converted = formatPrice(numericPrice * exchangeRate);
      return `${converted} ${CURRENCIES[targetCurrency].symbol}`;
    }
    return match;
  });
  
  // Паттерн 2: Символ + цена ($ 100.50)
  result = result.replace(/(\$|€|₽|₴|₸|₺)(\s?)(\d[\d,.\s]*?)/g, (match, symbol, space, price) => {
    const numericPrice = extractPrice(price);
    if (!isNaN(numericPrice) && numericPrice > 0) {
      const converted = formatPrice(numericPrice * exchangeRate);
      return `${CURRENCIES[targetCurrency].symbol}${space}${converted}`;
    }
    return match;
  });
  
  // Паттерн 3: Текстовые валюты
  result = result.replace(/(\d[\d,.\s]*?)\s(руб\.|грн\.|тг\.)/gi, (match, price, currency) => {
    const numericPrice = extractPrice(price);
    if (!isNaN(numericPrice) && numericPrice > 0) {
      const converted = formatPrice(numericPrice * exchangeRate);
      return `${converted} ${CURRENCIES[targetCurrency].symbol}`;
    }
    return match;
  });
  
  return result;
}

// Форматирует цену
function formatPrice(price) {
  return formatPriceWithSettings(price, formatSettings.decimalPlaces, formatSettings.thousandsSeparator);
}

// Запускаем наблюдение за динамическим контентом
function startObserver() {
  if (observer) observer.disconnect();
  if (!document.body) return;
  
  observer = new MutationObserver((mutations) => {
    if (!conversionActive || !targetCurrency) return;
    
    for (let mutation of mutations) {
      // Обработка добавленных узлов
      if (mutation.type === 'childList') {
        for (let node of mutation.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            // Прямо применяем конвертацию к добавленному элементу
            processElement(node);
          } else if (node.nodeType === Node.TEXT_NODE) {
            // Обработка текстовых узлов
            if (processedNodes.has(node)) continue;
            
            const originalText = node.nodeValue;
            if (originalText && originalText.trim().length > 0) {
              // Проверяем на цены
              let hasPrice = false;
              for (let pattern of pricePatterns) {
                if (pattern.test(originalText)) {
                  hasPrice = true;
                  pattern.lastIndex = 0;
                  break;
                }
              }
              
              if (hasPrice) {
                const convertedText = convertPricesInText(originalText);
                if (convertedText !== originalText) {
                  node.nodeValue = convertedText;
                  processedNodes.add(node);
                }
              }
            }
          }
        }
      }
      // Обработка измененных текстовых узлов
      else if (mutation.type === 'characterData') {
        const node = mutation.target;
        if (processedNodes.has(node)) continue;
        
        const originalText = node.nodeValue;
        if (originalText && originalText.trim().length > 0) {
          // Проверяем на цены
          let hasPrice = false;
          for (let pattern of pricePatterns) {
            if (pattern.test(originalText)) {
              hasPrice = true;
              pattern.lastIndex = 0;
              break;
            }
          }
          
          if (hasPrice) {
            const convertedText = convertPricesInText(originalText);
            if (convertedText !== originalText) {
              node.nodeValue = convertedText;
              processedNodes.add(node);
            }
          }
        }
      }
    }
  });
  
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    characterDataOldValue: true
  });
}

// Обрабатывает элемент и все его текстовые потомки
function processElement(element) {
  if (!conversionActive || !targetCurrency) return;
  
  // Пропускаем скрипты и стили
  if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(element.tagName)) return;
  
  const walker = document.createTreeWalker(
    element,
    NodeFilter.SHOW_TEXT,
    null,
    false
  );
  
  let node;
  while (node = walker.nextNode()) {
    if (processedNodes.has(node)) continue;
    
    const parent = node.parentElement;
    if (!parent || parent.style.display === 'none') continue;
    
    const originalText = node.nodeValue;
    if (!originalText || originalText.trim().length === 0) continue;
    
    // Проверяем на цены
    let hasPrice = false;
    for (let pattern of pricePatterns) {
      if (pattern.test(originalText)) {
        hasPrice = true;
        pattern.lastIndex = 0;
        break;
      }
    }
    
    if (hasPrice) {
      try {
        const convertedText = convertPricesInText(originalText);
        if (convertedText !== originalText) {
          node.nodeValue = convertedText;
          processedNodes.add(node);
        }
      } catch (error) {
        console.error('[Steam Converter] Error processing element:', error);
      }
    }
  }
}

// Инициализируем расширение с небольшой задержкой
setTimeout(() => {
  initialize().catch(error => {
    console.error('[Steam Converter] Extension initialization error:', error);
  });
}, 100);
