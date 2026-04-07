/**
 * Lovart Quick Presets - Popup Script v1.6.1
 * 设置页面逻辑：预设管理 + 主题切换 + 触发模式
 */

(function () {
  'use strict';

  // 默认预设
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

  // 当前预设列表
  let presets = [];

  // 拖拽相关状态
  let draggedItem = null;
  let draggedIndex = null;

  // 主题和触发模式状态
  let isLightTheme = false;
  let triggerMode = 'hover'; // 'hover' or 'click'

  /**
   * 初始化
   */
  async function init() {
    try {
      const result = await chrome.storage.local.get(['lovartPresets', 'lightTheme', 'triggerMode']);
      presets = result.lovartPresets || [...DEFAULT_PRESETS];
      isLightTheme = result.lightTheme || false;
      triggerMode = result.triggerMode || 'hover';
    } catch (e) {
      presets = [...DEFAULT_PRESETS];
      isLightTheme = false;
      triggerMode = 'hover';
    }

    applyTheme();
    applyTriggerMode();
    renderPresetList();
    setupEventListeners();
  }

  /**
   * 应用主题
   */
  function applyTheme() {
    const body = document.body;

    if (isLightTheme) {
      body.classList.add('light-theme');
    } else {
      body.classList.remove('light-theme');
    }
  }

  /**
   * 切换主题
   */
  function toggleTheme() {
    isLightTheme = !isLightTheme;
    applyTheme();

    chrome.storage.local.set({ lightTheme: isLightTheme });

    // 通知 content script 更新主题
    notifyContentScript({
      action: 'setTheme',
      isLightTheme: isLightTheme
    });
  }

  /**
   * 应用触发模式
   */
  function applyTriggerMode() {
    const hoverBtn = document.getElementById('modeHover');
    const clickBtn = document.getElementById('modeClick');

    if (triggerMode === 'hover') {
      hoverBtn.classList.add('active');
      clickBtn.classList.remove('active');
    } else {
      hoverBtn.classList.remove('active');
      clickBtn.classList.add('active');
    }
  }

  /**
   * 切换触发模式
   */
  function setTriggerMode(mode) {
    triggerMode = mode;
    applyTriggerMode();

    chrome.storage.local.set({ triggerMode: triggerMode });

    // 通知 content script 更新触发模式
    notifyContentScript({
      action: 'setTriggerMode',
      triggerMode: triggerMode
    });
  }

  /**
   * 通知 content script
   */
  function notifyContentScript(message) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, message).catch(() => {
          // content script 可能还没加载，忽略错误
        });
      }
    });
  }

  /**
   * 渲染预设列表
   */
  function renderPresetList() {
    const listEl = document.getElementById('presetList');
    listEl.innerHTML = '';

    presets.forEach((preset, index) => {
      const itemEl = createPresetItem(preset, index);
      listEl.appendChild(itemEl);
    });
  }

  /**
   * 创建单个预设项
   */
  function createPresetItem(preset, index) {
    const itemEl = document.createElement('div');
    itemEl.className = 'preset-item';
    itemEl.draggable = true;
    itemEl.dataset.index = index;

    // 拖拽手柄
    const dragHandle = document.createElement('div');
    dragHandle.className = 'drag-handle';
    dragHandle.title = '拖拽排序';
    itemEl.appendChild(dragHandle);

    // 序号
    const numberEl = document.createElement('div');
    numberEl.className = 'preset-number';
    numberEl.textContent = (index + 1).toString();
    itemEl.appendChild(numberEl);

    // 输入框
    const inputEl = document.createElement('input');
    inputEl.type = 'text';
    inputEl.value = preset;
    inputEl.placeholder = '输入指令...';
    inputEl.dataset.index = index;

    inputEl.addEventListener('input', (e) => {
      presets[index] = e.target.value;
    });

    inputEl.addEventListener('mousedown', (e) => {
      e.stopPropagation();
    });

    itemEl.appendChild(inputEl);

    // 删除按钮
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-btn';
    deleteBtn.textContent = '×';
    deleteBtn.title = '删除';

    deleteBtn.addEventListener('click', () => {
      presets.splice(index, 1);
      renderPresetList();
    });

    itemEl.appendChild(deleteBtn);

    // 拖拽事件
    setupDragEvents(itemEl, index);

    return itemEl;
  }

  /**
   * 设置拖拽事件
   */
  function setupDragEvents(itemEl, index) {
    itemEl.addEventListener('dragstart', (e) => {
      draggedItem = itemEl;
      draggedIndex = index;
      itemEl.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/html', itemEl.innerHTML);
    });

    itemEl.addEventListener('dragend', () => {
      itemEl.classList.remove('dragging');
      draggedItem = null;
      draggedIndex = null;

      document.querySelectorAll('.preset-item').forEach(item => {
        item.classList.remove('drag-over', 'drag-over-bottom');
      });
    });

    itemEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';

      if (!draggedItem || draggedItem === itemEl) return;

      document.querySelectorAll('.preset-item').forEach(item => {
        item.classList.remove('drag-over', 'drag-over-bottom');
      });

      const rect = itemEl.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;

      if (e.clientY < midY) {
        itemEl.classList.add('drag-over');
      } else {
        itemEl.classList.add('drag-over-bottom');
      }
    });

    itemEl.addEventListener('dragleave', () => {
      itemEl.classList.remove('drag-over', 'drag-over-bottom');
    });

    itemEl.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (!draggedItem || draggedItem === itemEl) return;

      const targetIndex = parseInt(itemEl.dataset.index);

      const rect = itemEl.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      let insertIndex = targetIndex;

      if (e.clientY >= midY) {
        insertIndex = targetIndex + 1;
      }

      if (draggedIndex < insertIndex) {
        insertIndex--;
      }

      const [removed] = presets.splice(draggedIndex, 1);
      presets.splice(insertIndex, 0, removed);

      renderPresetList();

      return false;
    });
  }

  /**
   * 设置事件监听
   */
  function setupEventListeners() {
    // 主题切换
    document.getElementById('themeToggle').addEventListener('click', toggleTheme);

    // 触发模式切换
    document.getElementById('modeHover').addEventListener('click', () => setTriggerMode('hover'));
    document.getElementById('modeClick').addEventListener('click', () => setTriggerMode('click'));

    // 添加新指令
    document.getElementById('addBtn').addEventListener('click', () => {
      presets.push('');
      renderPresetList();

      const inputs = document.querySelectorAll('.preset-item input');
      if (inputs.length > 0) {
        inputs[inputs.length - 1].focus();
      }
    });

    // 保存设置
    document.getElementById('saveBtn').addEventListener('click', async () => {
      const validPresets = presets.filter(p => p.trim() !== '');

      try {
        await chrome.storage.local.set({ lovartPresets: validPresets });
        showStatus(`已保存 ${validPresets.length} 个预设`, 'success');

        presets = validPresets;
        if (validPresets.length < presets.length) {
          renderPresetList();
        }
      } catch (e) {
        showStatus('保存失败', '');
      }
    });

    // 恢复默认
    document.getElementById('resetBtn').addEventListener('click', async () => {
      if (confirm('确定恢复默认预设吗？')) {
        presets = [...DEFAULT_PRESETS];
        renderPresetList();

        try {
          await chrome.storage.local.set({ lovartPresets: DEFAULT_PRESETS });
          showStatus('已恢复默认', 'success');
        } catch (e) {
          showStatus('恢复失败', '');
        }
      }
    });

    // 导出配置
    document.getElementById('exportBtn').addEventListener('click', exportPresets);

    // 导入配置
    document.getElementById('importBtn').addEventListener('click', () => {
      document.getElementById('fileInput').click();
    });

    // 导入配置 - 文件选择后处理
    document.getElementById('fileInput').addEventListener('change', importPresets);
  }

  /**
   * 导出预设配置
   */
  function exportPresets() {
    try {
      const validPresets = presets.filter(p => p.trim() !== '');

      const exportData = {
        name: 'Lovart Quick Presets',
        version: '1.6.1',
        exportDate: new Date().toISOString(),
        triggerMode: triggerMode,
        presets: validPresets
      };

      const jsonString = JSON.stringify(exportData, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;

      const now = new Date();
      const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
      const timeStr = now.toTimeString().slice(0, 5).replace(':', '');
      a.download = `lovart-presets-${dateStr}-${timeStr}.json`;

      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showStatus(`已导出 ${validPresets.length} 个`, 'success');
    } catch (e) {
      showStatus('导出失败', '');
    }
  }

  /**
   * 导入预设配置
   */
  function importPresets(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (!file.name.endsWith('.json')) {
      showStatus('请选择 JSON 文件', '');
      return;
    }

    const reader = new FileReader();

    reader.onload = function(e) {
      try {
        const importData = JSON.parse(e.target.result);

        if (!importData.presets || !Array.isArray(importData.presets)) {
          showStatus('文件格式不正确', '');
          return;
        }

        const validPresets = importData.presets.filter(p => typeof p === 'string' && p.trim() !== '');

        if (validPresets.length === 0) {
          showStatus('没有有效的预设', '');
          return;
        }

        if (confirm(`导入 ${validPresets.length} 个预设？`)) {
          presets = validPresets;
          renderPresetList();

          chrome.storage.local.set({ lovartPresets: validPresets })
            .then(() => {
              showStatus(`已导入 ${validPresets.length} 个`, 'success');
            })
            .catch(() => {
              showStatus('导入成功', 'success');
            });
        }
      } catch (err) {
        showStatus('文件解析失败', '');
      }
    };

    reader.onerror = function() {
      showStatus('读取失败', '');
    };

    reader.readAsText(file);
    event.target.value = '';
  }

  /**
   * 显示状态消息
   */
  function showStatus(message, type) {
    const statusEl = document.getElementById('status');
    statusEl.textContent = message;
    statusEl.className = 'status ' + type;

    setTimeout(() => {
      statusEl.textContent = '';
      statusEl.className = 'status';
    }, 2000);
  }

  // 初始化
  init();
})();
