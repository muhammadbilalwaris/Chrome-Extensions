/**
 * Options Page Script
 * Handles settings page functionality
 */

// DOM Elements
const elements = {
  // API Configuration
  apiBaseUrl: document.getElementById('api-base-url'),
  apiKey: document.getElementById('api-key'),
  btnTestApi: document.getElementById('btn-test-api'),
  btnSaveApi: document.getElementById('btn-save-api'),
  apiTestResult: document.getElementById('api-test-result'),
  
  // General Settings
  debugMode: document.getElementById('debug-mode'),
  autoFillEnabled: document.getElementById('auto-fill-enabled'),
  reviewMode: document.getElementById('review-mode'),
  btnSaveGeneral: document.getElementById('btn-save-general'),
  
  // Site Rules
  siteDomain: document.getElementById('site-domain'),
  siteRulesJson: document.getElementById('site-rules-json'),
  btnAddRule: document.getElementById('btn-add-rule'),
  siteRulesList: document.getElementById('site-rules-list'),
  
  // Data Management
  btnExport: document.getElementById('btn-export'),
  btnImport: document.getElementById('btn-import'),
  importFile: document.getElementById('import-file'),
  btnClearCache: document.getElementById('btn-clear-cache'),
  btnResetAll: document.getElementById('btn-reset-all')
};

// State
let siteRules = {};

/**
 * Initialize options page
 */
async function init() {
  await loadSettings();
  setupEventListeners();
  renderSiteRules();
}

/**
 * Load settings from background
 */
async function loadSettings() {
  try {
    const result = await sendMessage({ action: 'GET_SETTINGS' });
    
    if (result.settings) {
      elements.apiBaseUrl.value = result.settings.apiBaseUrl || '';
      elements.apiKey.value = result.settings.apiKey || '';
      elements.debugMode.checked = result.settings.debugMode || false;
      elements.autoFillEnabled.checked = result.settings.autoFillEnabled !== false;
      elements.reviewMode.checked = result.settings.reviewMode !== false;
      siteRules = result.settings.siteRules || {};
    }
  } catch (error) {
    console.error('Error loading settings:', error);
    showNotification('Failed to load settings', 'error');
  }
}

/**
 * Set up event listeners
 */
function setupEventListeners() {
  elements.btnTestApi.addEventListener('click', handleTestApi);
  elements.btnSaveApi.addEventListener('click', handleSaveApi);
  elements.btnSaveGeneral.addEventListener('click', handleSaveGeneral);
  elements.btnAddRule.addEventListener('click', handleAddRule);
  elements.btnExport.addEventListener('click', handleExport);
  elements.btnImport.addEventListener('click', () => elements.importFile.click());
  elements.importFile.addEventListener('change', handleImport);
  elements.btnClearCache.addEventListener('click', handleClearCache);
  elements.btnResetAll.addEventListener('click', handleResetAll);
}

/**
 * Handle API test button
 */
async function handleTestApi() {
  const baseUrl = elements.apiBaseUrl.value.trim();
  const apiKey = elements.apiKey.value.trim();
  
  setButtonLoading(elements.btnTestApi, true);
  elements.apiTestResult.className = 'test-result hidden';
  
  try {
    const result = await sendMessage({
      action: 'TEST_API_CONNECTION',
      apiBaseUrl: baseUrl,
      apiKey: apiKey
    });
    
    elements.apiTestResult.textContent = result.message || result.error;
    elements.apiTestResult.className = `test-result ${result.success ? 'success' : 'error'}`;
    elements.apiTestResult.classList.remove('hidden');
  } catch (error) {
    elements.apiTestResult.textContent = error.message;
    elements.apiTestResult.className = 'test-result error';
    elements.apiTestResult.classList.remove('hidden');
  } finally {
    setButtonLoading(elements.btnTestApi, false);
  }
}

/**
 * Handle save API settings
 */
async function handleSaveApi() {
  try {
    await sendMessage({
      action: 'UPDATE_SETTINGS',
      settings: {
        apiBaseUrl: elements.apiBaseUrl.value.trim(),
        apiKey: elements.apiKey.value.trim()
      }
    });
    
    showNotification('API settings saved', 'success');
  } catch (error) {
    showNotification('Failed to save settings', 'error');
  }
}

/**
 * Handle save general settings
 */
async function handleSaveGeneral() {
  try {
    await sendMessage({
      action: 'UPDATE_SETTINGS',
      settings: {
        debugMode: elements.debugMode.checked,
        autoFillEnabled: elements.autoFillEnabled.checked,
        reviewMode: elements.reviewMode.checked
      }
    });
    
    showNotification('General settings saved', 'success');
  } catch (error) {
    showNotification('Failed to save settings', 'error');
  }
}

/**
 * Handle add site rule
 */
function handleAddRule() {
  const domain = elements.siteDomain.value.trim().toLowerCase();
  const rulesText = elements.siteRulesJson.value.trim();
  
  if (!domain) {
    showNotification('Please enter a domain', 'warning');
    return;
  }
  
  let rules;
  try {
    rules = rulesText ? JSON.parse(rulesText) : {};
  } catch (error) {
    showNotification('Invalid JSON format', 'error');
    return;
  }
  
  siteRules[domain] = rules;
  
  // Clear inputs
  elements.siteDomain.value = '';
  elements.siteRulesJson.value = '';
  
  renderSiteRules();
  saveSiteRules();
  
  showNotification('Rule added', 'success');
}

/**
 * Render site rules list
 */
function renderSiteRules() {
  elements.siteRulesList.innerHTML = '';
  
  const domains = Object.keys(siteRules);
  
  if (domains.length === 0) {
    elements.siteRulesList.innerHTML = '<p class="text-muted">No site-specific rules configured</p>';
    return;
  }
  
  domains.forEach(domain => {
    const ruleItem = document.createElement('div');
    ruleItem.className = 'rule-item';
    ruleItem.innerHTML = `
      <span class="rule-item-domain">${escapeHtml(domain)}</span>
      <div class="rule-item-actions">
        <button class="btn btn-small btn-secondary" data-action="edit" data-domain="${escapeHtml(domain)}">Edit</button>
        <button class="btn btn-small btn-danger" data-action="delete" data-domain="${escapeHtml(domain)}">Delete</button>
      </div>
    `;
    
    elements.siteRulesList.appendChild(ruleItem);
  });
  
  // Add event listeners to buttons
  elements.siteRulesList.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const action = e.target.dataset.action;
      const domain = e.target.dataset.domain;
      
      if (action === 'delete') {
        deleteSiteRule(domain);
      } else if (action === 'edit') {
        editSiteRule(domain);
      }
    });
  });
}

/**
 * Delete site rule
 * @param {string} domain 
 */
function deleteSiteRule(domain) {
  delete siteRules[domain];
  renderSiteRules();
  saveSiteRules();
  showNotification('Rule deleted', 'success');
}

/**
 * Edit site rule
 * @param {string} domain 
 */
function editSiteRule(domain) {
  elements.siteDomain.value = domain;
  elements.siteRulesJson.value = JSON.stringify(siteRules[domain], null, 2);
  
  // Remove the old rule
  delete siteRules[domain];
  renderSiteRules();
  
  showNotification('Edit the rule and click Add to save', 'info');
}

/**
 * Save site rules to storage
 */
async function saveSiteRules() {
  try {
    await sendMessage({
      action: 'UPDATE_SETTINGS',
      settings: { siteRules }
    });
  } catch (error) {
    console.error('Error saving site rules:', error);
  }
}

/**
 * Handle export settings
 */
async function handleExport() {
  try {
    const result = await sendMessage({ action: 'EXPORT_SETTINGS' });
    
    const dataStr = JSON.stringify(result.settings, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `auto-form-filler-settings-${Date.now()}.json`;
    a.click();
    
    URL.revokeObjectURL(url);
    
    showNotification('Settings exported', 'success');
  } catch (error) {
    showNotification('Failed to export settings', 'error');
  }
}

/**
 * Handle import settings
 * @param {Event} e 
 */
async function handleImport(e) {
  const file = e.target.files[0];
  if (!file) return;
  
  try {
    const text = await file.text();
    const settings = JSON.parse(text);
    
    await sendMessage({
      action: 'IMPORT_SETTINGS',
      settings: settings
    });
    
    await loadSettings();
    renderSiteRules();
    
    showNotification('Settings imported', 'success');
  } catch (error) {
    showNotification('Failed to import settings: ' + error.message, 'error');
  }
  
  // Reset file input
  e.target.value = '';
}

/**
 * Handle clear cache
 */
async function handleClearCache() {
  if (!confirm('Are you sure you want to clear the cached profile data?')) {
    return;
  }
  
  try {
    await sendMessage({ action: 'CLEAR_CACHE' });
    showNotification('Cache cleared', 'success');
  } catch (error) {
    showNotification('Failed to clear cache', 'error');
  }
}

/**
 * Handle reset all settings
 */
async function handleResetAll() {
  if (!confirm('Are you sure you want to reset ALL settings to defaults? This cannot be undone.')) {
    return;
  }
  
  try {
    await chrome.storage.sync.clear();
    await loadSettings();
    renderSiteRules();
    showNotification('All settings reset', 'success');
  } catch (error) {
    showNotification('Failed to reset settings', 'error');
  }
}

/**
 * Send message to background script
 * @param {Object} message 
 * @returns {Promise<Object>}
 */
function sendMessage(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else if (response?.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
}

/**
 * Show notification
 * @param {string} text 
 * @param {string} type 
 */
function showNotification(text, type = 'info') {
  const existing = document.querySelector('.notification');
  if (existing) existing.remove();
  
  const notification = document.createElement('div');
  notification.className = `notification ${type}`;
  notification.textContent = text;
  
  document.body.appendChild(notification);
  
  setTimeout(() => notification.remove(), 3000);
}

/**
 * Set button loading state
 * @param {HTMLElement} button 
 * @param {boolean} loading 
 */
function setButtonLoading(button, loading) {
  if (loading) {
    button.disabled = true;
    button.dataset.originalText = button.textContent;
    button.textContent = 'Loading...';
  } else {
    button.disabled = false;
    button.textContent = button.dataset.originalText || button.textContent;
    delete button.dataset.originalText;
  }
}

/**
 * Escape HTML
 * @param {string} str 
 * @returns {string}
 */
function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// Initialize
init();
