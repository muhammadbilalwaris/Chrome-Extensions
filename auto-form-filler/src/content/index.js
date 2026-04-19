/**
 * Content Script Entry Point
 * Main controller for form detection and filling in the page context
 */

import { extractFormFields, matchFieldsToSchema, detectDateComponents } from './fieldDetector.js';
import { fillAllFields, getFieldsForReview, fillField } from './formFiller.js';

// State management
let currentState = {
  profileData: null,
  matchedFields: [],
  debugMode: false,
  autoFillEnabled: true,
  reviewMode: true
};

// MutationObserver for dynamic forms
let mutationObserver = null;
let lastScanTime = 0;
const SCAN_DEBOUNCE_MS = 1000;

/**
 * Initialize the content script
 */
function init() {
  console.log('[AutoFormFiller] Content script initialized');
  
  // Load settings from storage
  loadSettings();
  
  // Set up message listener
  setupMessageListener();
  
  // Set up mutation observer for dynamic forms
  setupMutationObserver();
  
  // Initial scan after a short delay
  setTimeout(scanPage, 500);
}

/**
 * Load settings from Chrome storage
 */
async function loadSettings() {
  try {
    const result = await chrome.storage.sync.get([
      'debugMode',
      'autoFillEnabled',
      'reviewMode'
    ]);
    
    currentState.debugMode = result.debugMode ?? false;
    currentState.autoFillEnabled = result.autoFillEnabled ?? true;
    currentState.reviewMode = result.reviewMode ?? true;
    
    log('Settings loaded:', currentState);
  } catch (error) {
    console.error('[AutoFormFiller] Error loading settings:', error);
  }
}

/**
 * Set up message listener for communication with popup/background
 */
function setupMessageListener() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    log('Received message:', message);
    
    switch (message.action) {
      case 'SCAN_PAGE':
        const scanResult = scanPage();
        sendResponse(scanResult);
        break;
        
      case 'FILL_FORM':
        currentState.profileData = message.profileData;
        const fillResult = fillForm(message.profileData, message.options);
        sendResponse(fillResult);
        break;
        
      case 'GET_MATCHED_FIELDS':
        sendResponse({ 
          fields: serializeFields(currentState.matchedFields),
          profileData: currentState.profileData
        });
        break;
        
      case 'SET_PROFILE':
        currentState.profileData = message.profileData;
        sendResponse({ success: true });
        break;
        
      case 'UPDATE_SETTINGS':
        if (message.settings.debugMode !== undefined) {
          currentState.debugMode = message.settings.debugMode;
        }
        if (message.settings.autoFillEnabled !== undefined) {
          currentState.autoFillEnabled = message.settings.autoFillEnabled;
        }
        if (message.settings.reviewMode !== undefined) {
          currentState.reviewMode = message.settings.reviewMode;
        }
        sendResponse({ success: true });
        break;
        
      case 'FILL_SINGLE_FIELD':
        const fieldIndex = message.fieldIndex;
        const value = message.value;
        if (currentState.matchedFields[fieldIndex]) {
          const result = fillField(currentState.matchedFields[fieldIndex], value);
          sendResponse(result);
        } else {
          sendResponse({ success: false, error: 'Field not found' });
        }
        break;
        
      default:
        sendResponse({ error: 'Unknown action' });
    }
    
    return true; // Keep channel open for async response
  });
}

/**
 * Set up MutationObserver to detect dynamic form changes
 */
function setupMutationObserver() {
  mutationObserver = new MutationObserver((mutations) => {
    const now = Date.now();
    
    // Debounce scans
    if (now - lastScanTime < SCAN_DEBOUNCE_MS) {
      return;
    }
    
    // Check if mutations are relevant (new form elements added)
    let shouldScan = false;
    for (const mutation of mutations) {
      if (mutation.addedNodes.length > 0) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            if (node.matches('input, textarea, select') ||
                node.querySelector('input, textarea, select')) {
              shouldScan = true;
              break;
            }
          }
        }
      }
      if (shouldScan) break;
    }
    
    if (shouldScan) {
      log('DOM change detected, rescanning...');
      lastScanTime = now;
      scanPage();
    }
  });
  
  mutationObserver.observe(document.body, {
    childList: true,
    subtree: true
  });
}

/**
 * Scan the page for form fields
 * @returns {Object} Scan results
 */
function scanPage() {
  log('Scanning page for forms...');
  
  try {
    // Extract all form fields
    const fields = extractFormFields();
    log(`Found ${fields.length} form fields`);
    
    // Match fields to schema
    let matchedFields = matchFieldsToSchema(fields);
    
    // Detect date component groups
    matchedFields = detectDateComponents(matchedFields);
    
    // Store state
    currentState.matchedFields = matchedFields;
    
    // Log results in debug mode
    if (currentState.debugMode) {
      logMatchResults(matchedFields);
    }
    
    // Auto-fill if enabled and we have profile data
    if (currentState.autoFillEnabled && currentState.profileData) {
      setTimeout(() => {
        fillForm(currentState.profileData, { autoFillOnly: true });
      }, 300);
    }
    
    return {
      success: true,
      fieldCount: fields.length,
      matchedCount: matchedFields.filter(f => f.matchedKey).length,
      fields: serializeFields(matchedFields)
    };
  } catch (error) {
    console.error('[AutoFormFiller] Error scanning page:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Fill the form with profile data
 * @param {Object} profileData 
 * @param {Object} options 
 * @returns {Object} Fill results
 */
function fillForm(profileData, options = {}) {
  if (!profileData) {
    return { success: false, error: 'No profile data' };
  }
  
  log('Filling form with profile data...', options);
  
  try {
    const results = fillAllFields(currentState.matchedFields, profileData, {
      autoFillOnly: options.autoFillOnly ?? !currentState.reviewMode,
      forceFill: options.forceFill ?? false
    });
    
    log('Fill results:', results);
    
    // Notify popup of completion
    chrome.runtime.sendMessage({
      action: 'FILL_COMPLETED',
      results: results
    }).catch(() => {}); // Ignore if popup is closed
    
    return {
      success: true,
      filled: results.filled.length,
      skipped: results.skipped.length,
      errors: results.errors.length,
      details: results
    };
  } catch (error) {
    console.error('[AutoFormFiller] Error filling form:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Serialize fields for messaging (remove DOM elements)
 * @param {Array} fields 
 * @returns {Array} Serialized fields
 */
function serializeFields(fields) {
  return fields.map(field => ({
    index: field.index,
    tagName: field.tagName,
    type: field.type,
    id: field.id,
    name: field.name,
    placeholder: field.placeholder,
    label: field.label,
    matchedKey: field.matchedKey,
    matchScore: field.matchScore,
    matchedSynonym: field.matchedSynonym,
    confidence: field.confidence,
    searchBundle: field.searchBundle
  }));
}

/**
 * Log match results for debugging
 * @param {Array} matchedFields 
 */
function logMatchResults(matchedFields) {
  console.group('[AutoFormFiller] Match Results');
  
  const highConfidence = matchedFields.filter(f => f.confidence?.level === 'HIGH');
  const mediumConfidence = matchedFields.filter(f => f.confidence?.level === 'MEDIUM');
  const lowConfidence = matchedFields.filter(f => f.confidence?.level === 'LOW');
  const veryLow = matchedFields.filter(f => f.confidence?.level === 'VERY_LOW');
  
  console.log(`HIGH confidence: ${highConfidence.length}`);
  console.log(`MEDIUM confidence: ${mediumConfidence.length}`);
  console.log(`LOW confidence: ${lowConfidence.length}`);
  console.log(`VERY LOW confidence: ${veryLow.length}`);
  
  if (highConfidence.length > 0) {
    console.log('\nHigh confidence matches:');
    highConfidence.forEach(f => {
      console.log(`  - ${f.matchedKey}: "${f.label || f.name || f.id}" (${f.confidence.score.toFixed(2)})`);
    });
  }
  
  console.groupEnd();
}

/**
 * Generic logging function (respects debug mode)
 * @param  {...any} args 
 */
function log(...args) {
  if (currentState.debugMode) {
    console.log('[AutoFormFiller]', ...args);
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
