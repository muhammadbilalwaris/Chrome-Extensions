/**
 * Form Filler Module
 * Handles filling form fields with user data
 */

import { CONFIDENCE_THRESHOLDS } from '../lib/confidenceScorer.js';

/**
 * Fill a single form field with a value
 * @param {Object} fieldMatch - Matched field with confidence info
 * @param {string} value - Value to fill
 * @returns {Object} Fill result
 */
export function fillField(fieldMatch, value) {
  const element = fieldMatch.element;
  if (!element) {
    return { success: false, error: 'No element' };
  }
  
  // Skip if confidence is too low and not manually approved
  if (fieldMatch.confidence?.level === 'VERY_LOW') {
    return { success: false, error: 'Confidence too low' };
  }
  
  try {
    const tagName = element.tagName?.toLowerCase();
    const type = element.type?.toLowerCase();
    
    let filled = false;
    
    if (tagName === 'select') {
      filled = fillSelect(element, value);
    } else if (type === 'radio') {
      filled = fillRadio(element, value);
    } else if (type === 'checkbox') {
      filled = fillCheckbox(element, value);
    } else if (type === 'date') {
      filled = fillDateInput(element, value);
    } else {
      filled = fillTextInput(element, value);
    }
    
    if (filled) {
      // Trigger events for React/Vue/Angular compatibility
      triggerInputEvents(element);
      
      return {
        success: true,
        field: fieldMatch.matchedKey,
        value: value,
        confidence: fieldMatch.confidence?.score
      };
    }
    
    return { success: false, error: 'Could not fill field' };
  } catch (error) {
    console.error('[AutoFormFiller] Error filling field:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Fill text-based input
 * @param {HTMLElement} element 
 * @param {string} value 
 * @returns {boolean} Success
 */
function fillTextInput(element, value) {
  if (!value) return false;
  
  // Clear and set value
  element.value = '';
  element.value = value.toString();
  
  return true;
}

/**
 * Fill select dropdown
 * @param {HTMLElement} element 
 * @param {string} value 
 * @returns {boolean} Success
 */
function fillSelect(element, value) {
  if (!value) return false;
  
  const normalizedValue = value.toString().toLowerCase().trim();
  
  // Try exact match first
  for (const option of element.options) {
    if (option.value.toLowerCase() === normalizedValue ||
        option.text.toLowerCase() === normalizedValue ||
        option.text.toLowerCase().includes(normalizedValue) ||
        normalizedValue.includes(option.text.toLowerCase())) {
      element.value = option.value;
      return true;
    }
  }
  
  // Try partial match
  for (const option of element.options) {
    const optionText = option.text.toLowerCase();
    if (optionText.includes(normalizedValue) || normalizedValue.includes(optionText)) {
      element.value = option.value;
      return true;
    }
  }
  
  return false;
}

/**
 * Fill radio button group
 * @param {HTMLElement} element 
 * @param {string} value 
 * @returns {boolean} Success
 */
function fillRadio(element, value) {
  if (!value) return false;
  
  const name = element.name;
  if (!name) return false;
  
  const normalizedValue = value.toString().toLowerCase().trim();
  const radioGroup = document.querySelectorAll(`input[type="radio"][name="${name}"]`);
  
  for (const radio of radioGroup) {
    const radioValue = radio.value?.toLowerCase() || '';
    const radioLabel = findRadioLabel(radio)?.toLowerCase() || '';
    
    if (radioValue === normalizedValue ||
        radioLabel === normalizedValue ||
        radioLabel.includes(normalizedValue) ||
        normalizedValue.includes(radioLabel)) {
      radio.checked = true;
      triggerInputEvents(radio);
      return true;
    }
  }
  
  return false;
}

/**
 * Find label for radio button
 * @param {HTMLElement} radio 
 * @returns {string|null} Label text
 */
function findRadioLabel(radio) {
  // Check for wrapping label
  const parentLabel = radio.closest('label');
  if (parentLabel) {
    return parentLabel.textContent.trim();
  }
  
  // Check for adjacent label or span
  let next = radio.nextElementSibling;
  while (next && next.tagName !== 'INPUT') {
    if (['LABEL', 'SPAN'].includes(next.tagName)) {
      return next.textContent.trim();
    }
    next = next.nextElementSibling;
  }
  
  return null;
}

/**
 * Fill checkbox
 * @param {HTMLElement} element 
 * @param {string|boolean} value 
 * @returns {boolean} Success
 */
function fillCheckbox(element, value) {
  if (typeof value === 'boolean') {
    element.checked = value;
    return true;
  }
  
  const strValue = value.toString().toLowerCase();
  element.checked = ['true', 'yes', '1', 'checked'].includes(strValue);
  return true;
}

/**
 * Fill date input
 * @param {HTMLElement} element 
 * @param {string} value 
 * @returns {boolean} Success
 */
function fillDateInput(element, value) {
  if (!value) return false;
  
  // Try to parse various date formats
  const date = parseDate(value);
  if (date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    element.value = `${year}-${month}-${day}`;
    return true;
  }
  
  return false;
}

/**
 * Parse date from various formats
 * @param {string} value 
 * @returns {Date|null}
 */
function parseDate(value) {
  // Try ISO format first
  let date = new Date(value);
  if (!isNaN(date.getTime())) {
    return date;
  }
  
  // Try DD/MM/YYYY or MM/DD/YYYY
  const slashMatch = value.match(/(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})/);
  if (slashMatch) {
    const [, first, second, year] = slashMatch;
    // Assume DD/MM/YYYY if first > 12
    if (parseInt(first) > 12) {
      return new Date(year, parseInt(second) - 1, parseInt(first));
    }
    // Try MM/DD/YYYY
    date = new Date(year, parseInt(first) - 1, parseInt(second));
    if (!isNaN(date.getTime())) {
      return date;
    }
  }
  
  return null;
}

/**
 * Trigger input events for framework compatibility
 * @param {HTMLElement} element 
 */
function triggerInputEvents(element) {
  // Trigger input event
  element.dispatchEvent(new Event('input', { bubbles: true }));
  
  // Trigger change event
  element.dispatchEvent(new Event('change', { bubbles: true }));
  
  // Trigger blur event
  element.dispatchEvent(new Event('blur', { bubbles: true }));
  
  // For React 16+ synthetic events
  const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype, 
    'value'
  )?.set;
  
  if (nativeInputValueSetter) {
    nativeInputValueSetter.call(element, element.value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

/**
 * Fill multiple fields from profile data
 * @param {Array} matchedFields - Array of matched fields
 * @param {Object} profileData - User profile data
 * @param {Object} options - Fill options
 * @returns {Object} Fill results summary
 */
export function fillAllFields(matchedFields, profileData, options = {}) {
  const results = {
    filled: [],
    skipped: [],
    errors: []
  };
  
  const autoFillOnly = options.autoFillOnly || false;
  
  for (const fieldMatch of matchedFields) {
    const key = fieldMatch.matchedKey;
    if (!key || !profileData.hasOwnProperty(key)) {
      continue;
    }
    
    const value = profileData[key];
    if (!value) {
      results.skipped.push({
        field: key,
        reason: 'No value in profile'
      });
      continue;
    }
    
    // Check confidence threshold
    if (autoFillOnly && !fieldMatch.confidence?.shouldAutoFill) {
      results.skipped.push({
        field: key,
        reason: `Low confidence (${fieldMatch.confidence?.level})`,
        confidence: fieldMatch.confidence?.score
      });
      continue;
    }
    
    // Skip very low confidence unless explicitly allowed
    if (fieldMatch.confidence?.level === 'VERY_LOW' && !options.forceFill) {
      results.skipped.push({
        field: key,
        reason: 'Very low confidence',
        confidence: fieldMatch.confidence?.score
      });
      continue;
    }
    
    const result = fillField(fieldMatch, value);
    
    if (result.success) {
      results.filled.push(result);
    } else {
      results.errors.push({
        field: key,
        error: result.error
      });
    }
  }
  
  return results;
}

/**
 * Get fillable fields that need review
 * @param {Array} matchedFields 
 * @param {Object} profileData 
 * @returns {Array} Fields requiring review
 */
export function getFieldsForReview(matchedFields, profileData) {
  return matchedFields
    .filter(field => {
      const key = field.matchedKey;
      return key && 
             profileData.hasOwnProperty(key) && 
             profileData[key] &&
             (field.confidence?.shouldReview || field.confidence?.shouldAutoFill);
    })
    .map(field => ({
      ...field,
      value: profileData[field.matchedKey],
      preview: generatePreview(field, profileData[field.matchedKey])
    }));
}

/**
 * Generate preview text for a field
 * @param {Object} field 
 * @param {string} value 
 * @returns {string} Preview text
 */
function generatePreview(field, value) {
  const key = field.matchedKey;
  const label = field.label || field.name || field.id || key;
  return `${label}: ${truncate(value, 30)}`;
}

/**
 * Truncate string to max length
 * @param {string} str 
 * @param {number} maxLength 
 * @returns {string}
 */
function truncate(str, maxLength) {
  if (!str) return '';
  return str.length > maxLength ? str.substring(0, maxLength) + '...' : str;
}
