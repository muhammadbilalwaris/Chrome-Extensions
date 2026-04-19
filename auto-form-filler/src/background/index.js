/**
 * Background Service Worker
 * Handles API communication, storage management, and extension lifecycle
 */

// Default settings
const DEFAULT_SETTINGS = {
  apiBaseUrl: '',
  apiKey: '',
  debugMode: false,
  autoFillEnabled: true,
  reviewMode: true,
  profileCache: null,
  lastProfileSync: null,
  siteRules: {}
};

// Initialize extension
chrome.runtime.onInstalled.addListener((details) => {
  console.log('[AutoFormFiller] Extension installed', details);
  
  // Initialize default settings
  chrome.storage.sync.get(null, (existingSettings) => {
    const settingsToSet = { ...DEFAULT_SETTINGS };
    
    // Merge with existing settings
    for (const [key, value] of Object.entries(existingSettings)) {
      settingsToSet[key] = value;
    }
    
    chrome.storage.sync.set(settingsToSet, () => {
      console.log('[AutoFormFiller] Default settings initialized');
    });
  });
});

// Message handler for communication with content scripts and popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender).then(sendResponse).catch(error => {
    console.error('[AutoFormFiller] Background error:', error);
    sendResponse({ success: false, error: error.message });
  });
  
  return true; // Keep channel open for async response
});

/**
 * Handle incoming messages
 * @param {Object} message 
 * @param {Object} sender 
 * @returns {Promise<Object>} Response
 */
async function handleMessage(message, sender) {
  console.log('[AutoFormFiller] Background received:', message.action);
  
  switch (message.action) {
    case 'FETCH_PROFILE':
      return fetchProfileFromAPI();
      
    case 'SAVE_PROFILE':
      return saveProfileToStorage(message.profileData);
      
    case 'GET_PROFILE':
      return getProfileFromStorage();
      
    case 'GET_SETTINGS':
      return getSettings();
      
    case 'UPDATE_SETTINGS':
      return updateSettings(message.settings);
      
    case 'TEST_API_CONNECTION':
      return testAPIConnection(message.apiBaseUrl, message.apiKey);
      
    case 'CLEAR_CACHE':
      return clearCache();
      
    case 'EXPORT_SETTINGS':
      return exportSettings();
      
    case 'IMPORT_SETTINGS':
      return importSettings(message.settings);
      
    default:
      return { error: 'Unknown action' };
  }
}

/**
 * Fetch user profile from external API
 * @returns {Promise<Object>} Profile data
 */
async function fetchProfileFromAPI() {
  const settings = await getSettings();
  
  if (!settings.apiBaseUrl) {
    throw new Error('API base URL not configured. Please set it in options.');
  }
  
  try {
    const headers = {
      'Content-Type': 'application/json'
    };
    
    // Add authentication if available
    if (settings.apiKey) {
      headers['Authorization'] = `Bearer ${settings.apiKey}`;
      headers['X-API-Key'] = settings.apiKey;
    }
    
    const response = await fetch(`${settings.apiBaseUrl}/profile`, {
      method: 'GET',
      headers
    });
    
    if (!response.ok) {
      throw new Error(`API request failed: ${response.status} ${response.statusText}`);
    }
    
    const data = await response.json();
    
    // Normalize API response to internal schema
    const normalizedProfile = normalizeProfileData(data);
    
    // Cache the profile
    await saveProfileToStorage(normalizedProfile);
    
    return {
      success: true,
      profile: normalizedProfile,
      timestamp: Date.now()
    };
  } catch (error) {
    console.error('[AutoFormFiller] API fetch error:', error);
    return {
      success: false,
      error: error.message,
      profile: null
    };
  }
}

/**
 * Normalize API response to internal field keys
 * @param {Object} rawData 
 * @returns {Object} Normalized profile
 */
function normalizeProfileData(rawData) {
  // Handle different API response structures
  const data = rawData.data || rawData.profile || rawData.user || rawData;
  
  const normalized = {};
  
  // Map common API field names to our internal keys
  const fieldMappings = {
    first_name: ['firstName', 'first_name', 'given_name', 'forename'],
    last_name: ['lastName', 'last_name', 'surname', 'family_name'],
    full_name: ['fullName', 'full_name', 'name'],
    gender: ['gender', 'sex'],
    dob_full: ['dateOfBirth', 'dob', 'birthDate', 'date_of_birth'],
    birth_day: ['birthDay', 'dayOfBirth'],
    birth_month: ['birthMonth', 'monthOfBirth'],
    birth_year: ['birthYear', 'yearOfBirth'],
    place_of_birth: ['placeOfBirth', 'birthCity', 'birth_place'],
    country_of_birth: ['countryOfBirth', 'birthCountry'],
    nationality: ['nationality', 'citizenship'],
    second_nationality: ['secondNationality', 'dualCitizenship'],
    email: ['email', 'emailAddress', 'e_mail'],
    phone: ['phone', 'telephone', 'phoneNumber'],
    mobile_phone: ['mobile', 'cellPhone', 'mobilePhone'],
    street_address: ['streetAddress', 'address', 'address1'],
    address_line_1: ['addressLine1', 'address1'],
    address_line_2: ['addressLine2', 'address2', 'apartment'],
    postcode: ['postcode', 'postalCode', 'zipCode', 'zip'],
    city: ['city', 'town', 'locality'],
    country: ['country', 'countryOfResidence'],
    passport_number: ['passportNumber', 'passportNo', 'travelDocumentNumber']
  };
  
  for (const [internalKey, possibleKeys] of Object.entries(fieldMappings)) {
    for (const key of possibleKeys) {
      if (data[key] !== undefined && data[key] !== null && data[key] !== '') {
        normalized[internalKey] = data[key];
        break;
      }
    }
  }
  
  return normalized;
}

/**
 * Save profile to Chrome storage
 * @param {Object} profileData 
 * @returns {Promise<Object>}
 */
async function saveProfileToStorage(profileData) {
  await chrome.storage.sync.set({
    profileCache: profileData,
    lastProfileSync: Date.now()
  });
  
  return { success: true, profile: profileData };
}

/**
 * Get profile from storage
 * @returns {Promise<Object>}
 */
async function getProfileFromStorage() {
  const result = await chrome.storage.sync.get(['profileCache', 'lastProfileSync']);
  
  return {
    success: true,
    profile: result.profileCache || null,
    lastSync: result.lastProfileSync || null
  };
}

/**
 * Get all settings
 * @returns {Promise<Object>}
 */
async function getSettings() {
  const result = await chrome.storage.sync.get(Object.keys(DEFAULT_SETTINGS));
  return { ...DEFAULT_SETTINGS, ...result };
}

/**
 * Update settings
 * @param {Object} newSettings 
 * @returns {Promise<Object>}
 */
async function updateSettings(newSettings) {
  const validSettings = {};
  
  for (const [key, value] of Object.entries(newSettings)) {
    if (DEFAULT_SETTINGS.hasOwnProperty(key)) {
      validSettings[key] = value;
    }
  }
  
  await chrome.storage.sync.set(validSettings);
  
  // Notify all tabs of settings change
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    try {
      chrome.tabs.sendMessage(tab.id, {
        action: 'UPDATE_SETTINGS',
        settings: validSettings
      });
    } catch (e) {
      // Tab may not have content script loaded
    }
  }
  
  return { success: true, settings: validSettings };
}

/**
 * Test API connection
 * @param {string} baseUrl 
 * @param {string} apiKey 
 * @returns {Promise<Object>}
 */
async function testAPIConnection(baseUrl, apiKey) {
  if (!baseUrl) {
    return { success: false, error: 'API base URL is required' };
  }
  
  try {
    const headers = {
      'Content-Type': 'application/json'
    };
    
    if (apiKey) {
      headers['Authorization'] = `Bearer ${apiKey}`;
      headers['X-API-Key'] = apiKey;
    }
    
    const response = await fetch(`${baseUrl}/health`, {
      method: 'GET',
      headers,
      mode: 'cors'
    }).catch(() => {
      // If /health doesn't exist, try /profile
      return fetch(`${baseUrl}/profile`, {
        method: 'GET',
        headers,
        mode: 'cors'
      });
    });
    
    if (response.ok) {
      return { success: true, message: 'API connection successful' };
    } else {
      return { 
        success: false, 
        error: `API returned status ${response.status}` 
      };
    }
  } catch (error) {
    return { 
      success: false, 
      error: `Connection failed: ${error.message}. Check CORS settings.` 
    };
  }
}

/**
 * Clear cached data
 * @returns {Promise<Object>}
 */
async function clearCache() {
  await chrome.storage.sync.remove(['profileCache', 'lastProfileSync']);
  return { success: true, message: 'Cache cleared' };
}

/**
 * Export all settings
 * @returns {Promise<Object>}
 */
async function exportSettings() {
  const allSettings = await chrome.storage.sync.get(null);
  return { success: true, settings: allSettings };
}

/**
 * Import settings
 * @param {Object} settings 
 * @returns {Promise<Object>}
 */
async function importSettings(settings) {
  const filteredSettings = {};
  
  for (const [key, value] of Object.entries(settings)) {
    if (DEFAULT_SETTINGS.hasOwnProperty(key)) {
      filteredSettings[key] = value;
    }
  }
  
  await chrome.storage.sync.set(filteredSettings);
  return { success: true, message: 'Settings imported' };
}

// Context menu for quick actions (optional)
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'autofill-scan',
    title: 'Scan Page for Forms',
    contexts: ['all']
  });
  
  chrome.contextMenus.create({
    id: 'autofill-fill',
    title: 'Auto-Fill Form',
    contexts: ['all']
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'autofill-scan') {
    chrome.tabs.sendMessage(tab.id, { action: 'SCAN_PAGE' });
  } else if (info.menuItemId === 'autofill-fill') {
    const profileResult = await getProfileFromStorage();
    if (profileResult.profile) {
      chrome.tabs.sendMessage(tab.id, {
        action: 'FILL_FORM',
        profileData: profileResult.profile
      });
    } else {
      // Open popup to prompt for profile fetch
      chrome.action.openPopup();
    }
  }
});
