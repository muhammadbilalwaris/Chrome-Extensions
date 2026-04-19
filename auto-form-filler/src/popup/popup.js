/**
 * Popup Script
 * Handles popup UI interactions and communication with background script
 */

// DOM Elements
const elements = {
  connectionStatus: document.getElementById('connection-status'),
  statusDot: document.querySelector('.status-dot'),
  statusText: document.querySelector('.status-text'),
  profileMessage: document.getElementById('profile-message'),
  lastSync: document.getElementById('last-sync'),
  btnFetchProfile: document.getElementById('btn-fetch-profile'),
  btnClearProfile: document.getElementById('btn-clear-profile'),
  btnScan: document.getElementById('btn-scan'),
  btnAutofill: document.getElementById('btn-autofill'),
  btnReview: document.getElementById('btn-review'),
  btnSettings: document.getElementById('btn-settings'),
  debugToggle: document.getElementById('debug-toggle'),
  resultsSection: document.getElementById('results-section'),
  scanResults: document.getElementById('scan-results'),
  fillResults: document.getElementById('fill-results'),
  reviewModal: document.getElementById('review-modal'),
  reviewFieldsList: document.getElementById('review-fields-list'),
  btnCloseModal: document.getElementById('btn-close-modal'),
  btnFillReviewed: document.getElementById('btn-fill-reviewed'),
  openOptions: document.getElementById('open-options')
};

// State
let currentProfile = null;
let currentFields = [];
let selectedFieldIndices = new Set();

/**
 * Initialize popup
 */
async function init() {
  updateConnectionStatus('checking', 'Checking...');
  
  // Load settings and profile
  await loadInitialState();
  
  // Set up event listeners
  setupEventListeners();
  
  // Listen for messages from background
  chrome.runtime.onMessage.addListener(handleBackgroundMessage);
}

/**
 * Load initial state from background
 */
async function loadInitialState() {
  try {
    // Get settings
    const settingsResult = await sendMessage({ action: 'GET_SETTINGS' });
    if (settingsResult.settings) {
      elements.debugToggle.checked = settingsResult.settings.debugMode || false;
    }
    
    // Get profile
    const profileResult = await sendMessage({ action: 'GET_PROFILE' });
    if (profileResult.profile) {
      currentProfile = profileResult.profile;
      updateProfileUI(true, profileResult.lastSync);
    } else {
      updateProfileUI(false, null);
    }
    
    updateConnectionStatus('connected', 'Connected');
  } catch (error) {
    console.error('Error loading initial state:', error);
    updateConnectionStatus('error', 'Error');
  }
}

/**
 * Set up event listeners
 */
function setupEventListeners() {
  elements.btnFetchProfile.addEventListener('click', handleFetchProfile);
  elements.btnClearProfile.addEventListener('click', handleClearProfile);
  elements.btnScan.addEventListener('click', handleScanPage);
  elements.btnAutofill.addEventListener('click', handleAutofill);
  elements.btnReview.addEventListener('click', handleReview);
  elements.btnSettings.addEventListener('click', handleSettings);
  elements.debugToggle.addEventListener('change', handleDebugToggle);
  elements.btnCloseModal.addEventListener('click', closeModal);
  elements.btnFillReviewed.addEventListener('click', handleFillReviewed);
  elements.openOptions.addEventListener('click', handleOpenOptions);
  
  // Close modal on outside click
  elements.reviewModal.addEventListener('click', (e) => {
    if (e.target === elements.reviewModal) {
      closeModal();
    }
  });
}

/**
 * Handle fetch profile button
 */
async function handleFetchProfile() {
  setButtonLoading(elements.btnFetchProfile, true);
  
  try {
    const result = await sendMessage({ action: 'FETCH_PROFILE' });
    
    if (result.success && result.profile) {
      currentProfile = result.profile;
      updateProfileUI(true, Date.now());
      showNotification('Profile loaded successfully!', 'success');
    } else {
      showNotification(result.error || 'Failed to fetch profile', 'error');
    }
  } catch (error) {
    showNotification(error.message, 'error');
  } finally {
    setButtonLoading(elements.btnFetchProfile, false);
  }
}

/**
 * Handle clear profile button
 */
async function handleClearProfile() {
  try {
    await sendMessage({ action: 'CLEAR_CACHE' });
    currentProfile = null;
    updateProfileUI(false, null);
    showNotification('Cache cleared', 'success');
  } catch (error) {
    showNotification(error.message, 'error');
  }
}

/**
 * Handle scan page button
 */
async function handleScanPage() {
  setButtonLoading(elements.btnScan, true);
  
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const result = await chrome.tabs.sendMessage(tab.id, { action: 'SCAN_PAGE' });
    
    if (result.success) {
      currentFields = result.fields || [];
      displayScanResults(result);
      showNotification(`Found ${result.fieldCount} fields, ${result.matchedCount} matched`, 'success');
    } else {
      showNotification(result.error || 'Scan failed', 'error');
    }
  } catch (error) {
    showNotification('Could not connect to page. Refresh and try again.', 'error');
  } finally {
    setButtonLoading(elements.btnScan, false);
  }
}

/**
 * Handle autofill button
 */
async function handleAutofill() {
  if (!currentProfile) {
    showNotification('Please fetch your profile first', 'warning');
    return;
  }
  
  setButtonLoading(elements.btnAutofill, true);
  
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const result = await chrome.tabs.sendMessage(tab.id, {
      action: 'FILL_FORM',
      profileData: currentProfile,
      options: { autoFillOnly: false }
    });
    
    if (result.success) {
      displayFillResults(result);
      showNotification(`Filled ${result.filled} fields`, 'success');
    } else {
      showNotification(result.error || 'Fill failed', 'error');
    }
  } catch (error) {
    showNotification('Could not connect to page', 'error');
  } finally {
    setButtonLoading(elements.btnAutofill, false);
  }
}

/**
 * Handle review button
 */
async function handleReview() {
  if (!currentProfile) {
    showNotification('Please fetch your profile first', 'warning');
    return;
  }
  
  // If we don't have fields yet, scan first
  if (currentFields.length === 0) {
    await handleScanPage();
  }
  
  showReviewModal();
}

/**
 * Show review modal with matched fields
 */
function showReviewModal() {
  elements.reviewFieldsList.innerHTML = '';
  selectedFieldIndices.clear();
  
  const fieldsToReview = currentFields.filter(f => 
    f.matchedKey && currentProfile?.[f.matchedKey]
  );
  
  if (fieldsToReview.length === 0) {
    elements.reviewFieldsList.innerHTML = '<p>No fields to review</p>';
  } else {
    fieldsToReview.forEach((field, index) => {
      const originalIndex = currentFields.indexOf(field);
      const item = createReviewItem(field, originalIndex);
      elements.reviewFieldsList.appendChild(item);
    });
  }
  
  elements.reviewModal.classList.remove('hidden');
}

/**
 * Create review item element
 * @param {Object} field 
 * @param {number} index 
 * @returns {HTMLElement}
 */
function createReviewItem(field, index) {
  const div = document.createElement('div');
  div.className = 'review-item';
  
  const confidenceClass = `confidence-${field.confidence?.level?.toLowerCase() || 'low'}`;
  const confidenceLabel = field.confidence?.score ? `${(field.confidence.score * 100).toFixed(0)}%` : '?';
  
  div.innerHTML = `
    <input type="checkbox" data-index="${index}" checked>
    <div class="review-item-info">
      <div class="review-item-label">${escapeHtml(field.label || field.name || field.id || field.matchedKey)}</div>
      <div class="review-item-value">${escapeHtml(currentProfile[field.matchedKey] || '')}</div>
      <span class="review-item-confidence ${confidenceClass}">${confidenceLabel} match</span>
    </div>
  `;
  
  const checkbox = div.querySelector('input[type="checkbox"]');
  checkbox.addEventListener('change', (e) => {
    if (e.target.checked) {
      selectedFieldIndices.add(index);
    } else {
      selectedFieldIndices.delete(index);
    }
  });
  
  // Select by default
  selectedFieldIndices.add(index);
  
  return div;
}

/**
 * Handle fill reviewed fields
 */
async function handleFillReviewed() {
  if (selectedFieldIndices.size === 0) {
    showNotification('No fields selected', 'warning');
    return;
  }
  
  closeModal();
  setButtonLoading(elements.btnAutofill, true);
  
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    // Fill selected fields one by one
    let filled = 0;
    for (const index of selectedFieldIndices) {
      const field = currentFields[index];
      if (field && field.matchedKey && currentProfile[field.matchedKey]) {
        await chrome.tabs.sendMessage(tab.id, {
          action: 'FILL_SINGLE_FIELD',
          fieldIndex: index,
          value: currentProfile[field.matchedKey]
        });
        filled++;
      }
    }
    
    showNotification(`Filled ${filled} selected fields`, 'success');
  } catch (error) {
    showNotification('Error filling fields', 'error');
  } finally {
    setButtonLoading(elements.btnAutofill, false);
  }
}

/**
 * Close review modal
 */
function closeModal() {
  elements.reviewModal.classList.add('hidden');
}

/**
 * Handle settings button
 */
function handleSettings() {
  chrome.runtime.openOptionsPage();
}

/**
 * Handle debug toggle
 */
async function handleDebugToggle(e) {
  try {
    await sendMessage({
      action: 'UPDATE_SETTINGS',
      settings: { debugMode: e.target.checked }
    });
    
    // Also notify content script
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    try {
      await chrome.tabs.sendMessage(tab.id, {
        action: 'UPDATE_SETTINGS',
        settings: { debugMode: e.target.checked }
      });
    } catch (err) {
      // Content script may not be loaded
    }
  } catch (error) {
    console.error('Error updating debug setting:', error);
  }
}

/**
 * Handle open options link
 */
function handleOpenOptions(e) {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
}

/**
 * Display scan results
 * @param {Object} result 
 */
function displayScanResults(result) {
  elements.resultsSection.classList.remove('hidden');
  
  const highConf = result.fields?.filter(f => f.confidence?.level === 'HIGH').length || 0;
  const medConf = result.fields?.filter(f => f.confidence?.level === 'MEDIUM').length || 0;
  const lowConf = result.fields?.filter(f => f.confidence?.level === 'LOW').length || 0;
  
  elements.scanResults.innerHTML = `
    <div class="result-item success">
      <strong>Scan Complete</strong><br>
      Total fields: ${result.fieldCount}<br>
      Matched: ${result.matchedCount}<br>
      High confidence: ${highConf} | Medium: ${medConf} | Low: ${lowConf}
    </div>
  `;
}

/**
 * Display fill results
 * @param {Object} result 
 */
function displayFillResults(result) {
  elements.resultsSection.classList.remove('hidden');
  
  let html = `<div class="result-item success"><strong>Fill Complete</strong><br>`;
  html += `Filled: ${result.filled}<br>`;
  html += `Skipped: ${result.skipped}<br>`;
  
  if (result.errors > 0) {
    html += `Errors: ${result.errors}`;
  }
  
  html += '</div>';
  
  // Add details if available
  if (result.details?.filled?.length > 0) {
    result.details.filled.slice(0, 5).forEach(item => {
      html += `<div class="result-item">✓ ${item.field}: ${truncate(item.value, 20)}</div>`;
    });
  }
  
  elements.fillResults.innerHTML = html;
}

/**
 * Update profile UI
 * @param {boolean} hasProfile 
 * @param {number|null} lastSync 
 */
function updateProfileUI(hasProfile, lastSync) {
  if (hasProfile) {
    elements.profileMessage.textContent = '✓ Profile loaded';
    elements.profileMessage.classList.add('has-profile');
    
    if (lastSync) {
      const date = new Date(lastSync);
      elements.lastSync.textContent = `Last sync: ${date.toLocaleString()}`;
    }
  } else {
    elements.profileMessage.textContent = 'No profile loaded';
    elements.profileMessage.classList.remove('has-profile');
    elements.lastSync.textContent = '';
  }
}

/**
 * Update connection status
 * @param {string} status 
 * @param {string} text 
 */
function updateConnectionStatus(status, text) {
  elements.statusDot.className = 'status-dot';
  
  if (status === 'connected') {
    elements.statusDot.classList.add('connected');
  } else if (status === 'error') {
    elements.statusDot.classList.add('error');
  }
  
  elements.statusText.textContent = text;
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
 * Handle messages from background
 * @param {Object} message 
 */
function handleBackgroundMessage(message) {
  if (message.action === 'FILL_COMPLETED') {
    displayFillResults(message.results);
  }
}

/**
 * Show notification
 * @param {string} text 
 * @param {string} type 
 */
function showNotification(text, type = 'info') {
  // Simple inline notification in the popup
  const existing = document.querySelector('.popup-notification');
  if (existing) existing.remove();
  
  const notification = document.createElement('div');
  notification.className = `popup-notification notification-${type}`;
  notification.textContent = text;
  notification.style.cssText = `
    position: fixed;
    top: 10px;
    left: 50%;
    transform: translateX(-50%);
    padding: 10px 16px;
    border-radius: 6px;
    background: ${type === 'success' ? '#28a745' : type === 'error' ? '#dc3545' : type === 'warning' ? '#ffc107' : '#4a90d9'};
    color: white;
    font-size: 13px;
    z-index: 2000;
    box-shadow: 0 2px 8px rgba(0,0,0,0.2);
  `;
  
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
    button.dataset.originalText = button.innerHTML;
    button.innerHTML = '<span class="loading"></span> Loading...';
  } else {
    button.disabled = false;
    button.innerHTML = button.dataset.originalText || button.innerHTML;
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

/**
 * Truncate string
 * @param {string} str 
 * @param {number} len 
 * @returns {string}
 */
function truncate(str, len) {
  if (!str) return '';
  return str.length > len ? str.substring(0, len) + '...' : str;
}

// Initialize
init();
