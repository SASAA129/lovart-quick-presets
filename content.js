/**
 * Lovart Quick Presets - Content Script v1.6.1
 * 核心逻辑：支持悬停/点击两种触发模式 + 极简黑白主题
 */

(function () {
  'use strict';

  // 默认预设指令
  const DEFAULT_PRESETS = [
    '自然真实，随机小幅度pose',
    '自然真实',
    '展示侧面',
    '展示背面',
    '双手叉腰',
    '双手插在裤子口袋',
    '双手插在外套口袋',
    '双臂交互在胸前',
    '固定镜头'
  ];

  // 输入框选择器
  const INPUT_SELECTORS = [
    '[data-testid="video-prompt-input"]',
    '[data-testid="agent-message-input"]',
    'textarea.ant-input',
    '.ant-input textarea',
    'textarea[class*="ant-input"]',
    '.ant-input',
    'textarea[placeholder*="video"]',
    'textarea[placeholder*="create"]',
    'textarea[placeholder*="描述"]',
    'textarea[placeholder*="输入"]',
    'textarea',
    '[contenteditable="true"]'
  ];

  // 状态管理
  let panel = null;
  let searchInput = null;
  let presetList = null;
  let currentInput = null;
  let presets = DEFAULT_PRESETS;
  let filteredPresets = [];
  let isPanelVisible = false;
  let hideTimer = null;
  let isLightTheme = false;
  let triggerMode = 'hover'; // 'hover' or 'click'

  // 已绑定的输入框集合
  const boundInputs = new WeakSet();
  const clickToggles = new WeakMap(); // 存储点击切换状态

  /**
   * 初始化
   */
  async function init() {
    try {
      const result = await chrome.storage.local.get(['lovartPresets', 'lightTheme', 'triggerMode']);
      if (result.lovartPresets && result.lovartPresets.length > 0) {
        presets = result.lovartPresets;
      }
      isLightTheme = result.lightTheme || false;
      triggerMode = result.triggerMode || 'hover';
    } catch (e) {
      console.log('Lovart Quick Presets: 使用默认预设');
    }

    filteredPresets = [...presets];
    createPanel();
    applyTheme();
    bindInputListeners();
    setupGlobalListeners();
    setupMessageListener();
  }

  /**
   * 应用主题
   */
  function applyTheme() {
    if (!panel) return;

    if (isLightTheme) {
      panel.classList.add('lovart-light-theme');
    } else {
      panel.classList.remove('lovart-light-theme');
    }
  }

  /**
   * 创建指令选择面板
   */
  function createPanel() {
    panel = document.createElement('div');
    panel.className = 'lovart-presets-panel';
    panel.id = 'lovart-presets-panel';

    // 搜索框
    const searchContainer = document.createElement('div');
    searchContainer.className = 'lovart-search-container';

    searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.className = 'lovart-search-input';
    searchInput.placeholder = '搜索...';
    searchInput.id = 'lovart-search-input';

    searchContainer.appendChild(searchInput);
    panel.appendChild(searchContainer);

    // 预设列表容器
    presetList = document.createElement('div');
    presetList.className = 'lovart-preset-list';
    panel.appendChild(presetList);

    document.body.appendChild(panel);
  }

  /**
   * 渲染预设列表
   */
  function renderPresetList() {
    if (!presetList) return;

    presetList.innerHTML = '';

    if (filteredPresets.length === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.className = 'lovart-empty-message';
      emptyMsg.textContent = '无匹配';
      presetList.appendChild(emptyMsg);
      return;
    }

    const displayPresets = filteredPresets.slice(0, 9);

    displayPresets.forEach((preset, index) => {
      const itemEl = document.createElement('div');
      itemEl.className = 'lovart-preset-item';
      itemEl.dataset.index = index;
      itemEl.dataset.text = preset;

      // 数字键提示
      const keyHint = document.createElement('span');
      keyHint.className = 'lovart-key-hint';
      keyHint.textContent = index + 1;
      itemEl.appendChild(keyHint);

      // 预设文本
      const textSpan = document.createElement('span');
      textSpan.className = 'lovart-preset-text';
      textSpan.textContent = preset;
      itemEl.appendChild(textSpan);

      // 高亮搜索匹配
      if (searchInput && searchInput.value.trim()) {
        highlightSearchMatch(textSpan, searchInput.value.trim());
      }

      itemEl.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        insertText(preset);
        hidePanel();
      });

      itemEl.addEventListener('mousedown', (e) => {
        e.preventDefault();
      });

      presetList.appendChild(itemEl);
    });

    if (filteredPresets.length > 9) {
      const moreHint = document.createElement('div');
      moreHint.className = 'lovart-more-hint';
      moreHint.textContent = `+${filteredPresets.length - 9} 更多`;
      presetList.appendChild(moreHint);
    }
  }

  /**
   * 高亮搜索匹配
   */
  function highlightSearchMatch(element, searchText) {
    const text = element.textContent;
    if (!searchText) return;

    const regex = new RegExp(`(${escapeRegex(searchText)})`, 'gi');
    const highlighted = text.replace(regex, '<mark>$1</mark>');
    element.innerHTML = highlighted;
  }

  function escapeRegex(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * 过滤预设
   */
  function filterPresets(searchText) {
    if (!searchText.trim()) {
      filteredPresets = [...presets];
    } else {
      const lowerSearch = searchText.toLowerCase();
      filteredPresets = presets.filter(preset =>
        preset.toLowerCase().includes(lowerSearch)
      );
    }
    renderPresetList();
  }

  /**
   * 查找输入框元素
   */
  function findInputElement(target) {
    const specificSelectors = [
      '[data-testid="video-prompt-input"]',
      '[data-testid="agent-message-input"]'
    ];

    for (const selector of specificSelectors) {
      if (target.matches && target.matches(selector)) {
        return target;
      }
      if (target.closest && target.closest(selector)) {
        return target.closest(selector);
      }
    }

    for (const selector of INPUT_SELECTORS) {
      if (target.matches && target.matches(selector)) {
        return target;
      }
    }

    for (const selector of INPUT_SELECTORS) {
      if (target.closest && target.closest(selector)) {
        return target.closest(selector);
      }
    }

    return null;
  }

  /**
   * 检查是否是输入框本身
   */
  function isInputBox(element) {
    if (!element) return false;

    for (const selector of INPUT_SELECTORS) {
      if (element.matches && element.matches(selector)) {
        return true;
      }
    }

    return false;
  }

  /**
   * 绑定输入框监听器
   */
  function bindInputListeners() {
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === 1) {
            if (isInputBox(node)) {
              bindInputEvents(node);
            }
            const inputs = node.querySelectorAll(INPUT_SELECTORS.join(','));
            inputs.forEach(input => {
              if (!boundInputs.has(input)) {
                bindInputEvents(input);
              }
            });
          }
        });
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    const existingInputs = document.querySelectorAll(INPUT_SELECTORS.join(','));
    existingInputs.forEach(input => {
      bindInputEvents(input);
    });
  }

  /**
   * 为单个输入框绑定事件
   */
  function bindInputEvents(input) {
    if (boundInputs.has(input)) return;

    boundInputs.add(input);

    // 悬停事件
    input.addEventListener('mouseenter', (e) => {
      if (triggerMode === 'hover' && e.target === input) {
        handleMouseEnter(e);
      }
    }, true);

    input.addEventListener('mouseleave', (e) => {
      if (triggerMode === 'hover' && e.target === input) {
        handleMouseLeave(e);
      }
    }, true);

    // 点击事件
    input.addEventListener('click', (e) => {
      if (triggerMode === 'click' && e.target === input) {
        handleClick(e);
      }
    }, true);
  }

  /**
   * 处理鼠标悬停
   */
  function handleMouseEnter(e) {
    const input = e.target;

    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }

    currentInput = input;
    showPanel(input);
  }

  /**
   * 处理鼠标移出
   */
  function handleMouseLeave(e) {
    hideTimer = setTimeout(() => {
      if (!panel.matches(':hover')) {
        hidePanel();
      }
    }, 150);
  }

  /**
   * 处理点击
   */
  function handleClick(e) {
    const input = e.target;

    // 如果面板已显示且点击的是当前输入框，则隐藏面板
    if (isPanelVisible && currentInput === input) {
      hidePanel();
      return;
    }

    currentInput = input;
    showPanel(input);

    // 点击模式：点击外部时隐藏面板
    setTimeout(() => {
      const handleClickOutside = (e) => {
        if (isPanelVisible && !panel.contains(e.target) && e.target !== input) {
          hidePanel();
          document.removeEventListener('mousedown', handleClickOutside);
        }
      };
      document.addEventListener('mousedown', handleClickOutside, true);
    }, 0);
  }

  /**
   * 设置全局事件监听
   */
  function setupGlobalListeners() {
    document.addEventListener('keydown', handleKeydown, true);

    document.addEventListener('mousedown', handleOutsideClick, true);

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        filterPresets(e.target.value);
      });

      searchInput.addEventListener('mousedown', (e) => {
        e.stopPropagation();
      });

      searchInput.addEventListener('click', (e) => {
        e.stopPropagation();
      });
    }

    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace === 'local') {
        if (changes.lightTheme) {
          isLightTheme = changes.lightTheme.newValue;
          applyTheme();
        }
        if (changes.triggerMode) {
          triggerMode = changes.triggerMode.newValue || 'hover';
        }
        if (changes.lovartPresets) {
          presets = changes.lovartPresets.newValue || DEFAULT_PRESETS;
          filteredPresets = [...presets];
          renderPresetList();
        }
      }
    });
  }

  /**
   * 处理键盘事件
   */
  function handleKeydown(e) {
    if (!isPanelVisible) return;

    if (e.key === 'Escape') {
      e.stopPropagation();
      hidePanel();
      return;
    }

    const keyNum = parseInt(e.key);
    if (keyNum >= 1 && keyNum <= 9) {
      const items = presetList.querySelectorAll('.lovart-preset-item');
      if (items.length >= keyNum) {
        e.stopPropagation();
        e.preventDefault();
        const selectedPreset = items[keyNum - 1].dataset.text;
        insertText(selectedPreset);
        hidePanel();
      }
    }

    if (document.activeElement === searchInput) {
      return;
    }
  }

  /**
   * 处理点击外部
   */
  function handleOutsideClick(e) {
    if (isPanelVisible && !panel.contains(e.target)) {
      hidePanel();
    }
  }

  /**
   * 处理来自 popup 的消息
   */
  function setupMessageListener() {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.action === 'setTheme') {
        isLightTheme = message.isLightTheme;
        applyTheme();
      }
      if (message.action === 'setTriggerMode') {
        triggerMode = message.triggerMode || 'hover';
        // 重新绑定事件（因为触发模式改变了）
        // 简单做法：刷新页面或重新初始化
      }
      sendResponse({ success: true });
    });
  }

  /**
   * 显示面板
   */
  function showPanel(input) {
    if (!panel || !input) return;

    if (searchInput) {
      searchInput.value = '';
      filteredPresets = [...presets];
      renderPresetList();
    }

    panel.classList.add('visible');
    isPanelVisible = true;

    const rect = input.getBoundingClientRect();
    const panelHeight = panel.offsetHeight;
    const panelWidth = panel.offsetWidth;

    let top = rect.top - panelHeight - 6;
    let left = rect.left;

    if (top < 10) {
      top = rect.bottom + 6;
    }

    if (left + panelWidth > window.innerWidth - 12) {
      left = window.innerWidth - panelWidth - 12;
    }
    if (left < 12) {
      left = 12;
    }

    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  }

  /**
   * 隐藏面板
   */
  function hidePanel() {
    if (panel) {
      panel.classList.remove('visible');
      isPanelVisible = false;
    }
  }

  /**
   * 插入文本
   */
  function insertText(text) {
    if (!currentInput) return;

    if (currentInput.tagName === 'TEXTAREA' || currentInput.tagName === 'INPUT') {
      const start = currentInput.selectionStart || 0;
      const end = currentInput.selectionEnd || 0;
      const currentValue = currentInput.value || '';

      if (start !== end) {
        currentInput.value = currentValue.substring(0, start) + text + currentValue.substring(end);
        currentInput.selectionStart = start + text.length;
        currentInput.selectionEnd = start + text.length;
      } else {
        currentInput.value = currentValue.substring(0, start) + text + currentValue.substring(start);
        currentInput.selectionStart = start + text.length;
        currentInput.selectionEnd = start + text.length;
      }

      currentInput.dispatchEvent(new Event('input', { bubbles: true }));
      currentInput.dispatchEvent(new Event('change', { bubbles: true }));
      currentInput.focus();
    } else {
      currentInput.focus();
      const success = document.execCommand('insertText', false, text);

      if (!success) {
        const selection = window.getSelection();
        if (selection.rangeCount > 0) {
          const range = selection.getRangeAt(0);
          range.deleteContents();
          range.insertNode(document.createTextNode(text));
          range.collapse(false);
          selection.removeAllRanges();
          selection.addRange(range);
        } else {
          currentInput.textContent += text;
        }
      }

      currentInput.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    }
  }

  // 初始化
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // 监听 SPA 页面切换
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      hidePanel();
    }
  }).observe(document.body, { subtree: true, childList: true });

  console.log('Lovart Quick Presets v1.6.1 - 极简黑白主题 + 双触发模式');
})();
