/**
 * Field Detector Module
 * Extracts and analyzes form fields from the DOM
 */

import { normalizeText } from '../lib/fieldSynonyms.js';
import { matchAgainstAllFields } from '../lib/fuzzyMatcher.js';
import { calculateConfidence } from '../lib/confidenceScorer.js';

/**
 * Extract all form fields from the document
 * @returns {Array} Array of field metadata objects
 */
export function extractFormFields() {
  const fields = [];
  
  // Select all input elements, textareas, and selects
  const formElements = document.querySelectorAll('input, textarea, select');
  
  formElements.forEach((element, index) => {
    // Skip hidden, submit, button, reset, image types
    const skipTypes = ['hidden', 'submit', 'button', 'reset', 'image'];
    if (element.type && skipTypes.includes(element.type.toLowerCase())) {
      return;
    }
    
    // Skip disabled or readonly fields
    if (element.disabled || element.readOnly) {
      return;
    }
    
    const fieldData = analyzeField(element, index);
    if (fieldData) {
      fields.push(fieldData);
    }
  });
  
  return fields;
}

/**
 * Analyze a single form field and extract metadata
 * @param {HTMLElement} element 
 * @param {number} index 
 * @returns {Object|null} Field metadata
 */
function analyzeField(element, index) {
  const fieldData = {
    element: element,
    index: index,
    tagName: element.tagName?.toLowerCase(),
    type: element.type?.toLowerCase(),
    id: element.id || null,
    name: element.name || null,
    placeholder: element.placeholder || null,
    autocomplete: element.autocomplete || null,
    ariaLabel: element.getAttribute('aria-label') || null,
    value: element.value || null,
    maxLength: element.maxLength || null,
    isRequired: element.required || false,
    label: null,
    nearbyText: null,
    sectionHeader: null,
    formContext: null,
    boundingRect: null
  };
  
  // Get bounding rect for proximity calculations
  try {
    fieldData.boundingRect = element.getBoundingClientRect();
  } catch (e) {
    // Element may not be visible
  }
  
  // Extract label text
  fieldData.label = findLabelText(element);
  
  // Extract nearby text context
  fieldData.nearbyText = findNearbyText(element);
  
  // Extract section header
  fieldData.sectionHeader = findSectionHeader(element);
  
  // Extract form context
  fieldData.formContext = findFormContext(element);
  
  return fieldData;
}

/**
 * Find label text associated with a field
 * @param {HTMLElement} element 
 * @returns {string|null} Label text
 */
function findLabelText(element) {
  // Check for explicit label with for attribute
  if (element.id) {
    const label = document.querySelector(`label[for="${element.id}"]`);
    if (label) {
      return normalizeText(label.textContent);
    }
  }
  
  // Check for wrapping label
  const parentLabel = element.closest('label');
  if (parentLabel) {
    return normalizeText(parentLabel.textContent);
  }
  
  // Check for preceding sibling label
  let prev = element.previousElementSibling;
  while (prev) {
    if (prev.tagName === 'LABEL') {
      return normalizeText(prev.textContent);
    }
    prev = prev.previousElementSibling;
  }
  
  // Check for aria-labelledby
  const labelledBy = element.getAttribute('aria-labelledby');
  if (labelledBy) {
    const labelElement = document.getElementById(labelledBy);
    if (labelElement) {
      return normalizeText(labelElement.textContent);
    }
  }
  
  return null;
}

/**
 * Find nearby text that might provide context
 * @param {HTMLElement} element 
 * @returns {string|null} Nearby text
 */
function findNearbyText(element) {
  const texts = [];
  
  // Get text from parent container (up to 2 levels)
  let parent = element.parentElement;
  let depth = 0;
  while (parent && depth < 2) {
    const childNodes = Array.from(parent.childNodes);
    for (const node of childNodes) {
      if (node.nodeType === Node.TEXT_NODE && node !== element) {
        const text = normalizeText(node.textContent);
        if (text && text.length > 2 && text.length < 100) {
          texts.push(text);
        }
      }
    }
    parent = parent.parentElement;
    depth++;
  }
  
  // Get text from previous siblings
  let prev = element.previousElementSibling;
  let count = 0;
  while (prev && count < 3) {
    const text = normalizeText(prev.textContent);
    if (text && text.length > 2 && text.length < 100) {
      texts.push(text);
    }
    prev = prev.previousElementSibling;
    count++;
  }
  
  return texts.join(' ') || null;
}

/**
 * Find section header above the field
 * @param {HTMLElement} element 
 * @returns {string|null} Section header text
 */
function findSectionHeader(element) {
  const headerTags = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6'];
  
  // Look for headers in parent containers
  let parent = element.parentElement;
  while (parent) {
    // Check if parent has a header as direct child before the field's container
    const headers = parent.querySelectorAll(headerTags.join(', '));
    for (const header of headers) {
      const rect = header.getBoundingClientRect();
      const fieldRect = element.getBoundingClientRect();
      
      // Header should be above the field
      if (rect.bottom <= fieldRect.top + 50) {
        return normalizeText(header.textContent);
      }
    }
    
    // Check for section/class-based headers
    const section = parent.closest('.section, .form-section, .step, .fieldset');
    if (section) {
      const sectionHeader = section.querySelector('h1, h2, h3, .section-title, .step-title');
      if (sectionHeader) {
        return normalizeText(sectionHeader.textContent);
      }
    }
    
    parent = parent.parentElement;
  }
  
  return null;
}

/**
 * Find form-level context
 * @param {HTMLElement} element 
 * @returns {string|null} Form context text
 */
function findFormContext(element) {
  const form = element.closest('form');
  if (!form) return null;
  
  // Get form title or first header
  const formTitle = form.querySelector('h1, h2, .form-title, legend');
  if (formTitle) {
    return normalizeText(formTitle.textContent);
  }
  
  return null;
}

/**
 * Match extracted fields to normalized keys
 * @param {Array} fields - Array of field metadata
 * @returns {Array} Fields with match results
 */
export function matchFieldsToSchema(fields) {
  return fields.map(field => {
    // Build searchable text bundle
    const searchBundle = buildSearchBundle(field);
    
    // Match against all known fields
    const matchResult = matchAgainstAllFields(searchBundle);
    
    // Calculate confidence
    const confidence = calculateConfidence(field, matchResult.normalizedKey, matchResult);
    
    return {
      ...field,
      searchBundle,
      matchedKey: matchResult.normalizedKey,
      matchScore: matchResult.score,
      matchedSynonym: matchResult.matchedSynonym,
      confidence
    };
  });
}

/**
 * Build a searchable text bundle from field metadata
 * @param {Object} field 
 * @returns {string} Combined search text
 */
function buildSearchBundle(field) {
  const parts = [];
  
  if (field.label) parts.push(field.label);
  if (field.name) parts.push(field.name);
  if (field.id) parts.push(field.id);
  if (field.placeholder) parts.push(field.placeholder);
  if (field.ariaLabel) parts.push(field.ariaLabel);
  if (field.nearbyText) parts.push(field.nearbyText);
  
  return parts.join(' ');
}

/**
 * Detect date field splitting (day/month/year separate fields)
 * @param {Array} matchedFields 
 * @returns {Array} Enhanced field mappings
 */
export function detectDateComponents(matchedFields) {
  const dateRelatedKeys = ['birth_day', 'birth_month', 'birth_year', 'dob_full'];
  
  // Group potentially related date fields
  const dateGroups = [];
  let currentGroup = [];
  let lastY = -1000;
  
  // Sort by vertical position
  const sortedFields = [...matchedFields].sort((a, b) => {
    const aY = a.boundingRect?.top || 0;
    const bY = b.boundingRect?.top || 0;
    return aY - bY;
  });
  
  for (const field of sortedFields) {
    const y = field.boundingRect?.top || 0;
    
    // If close to previous field vertically, group together
    if (currentGroup.length > 0 && Math.abs(y - lastY) < 50) {
      currentGroup.push(field);
    } else {
      if (currentGroup.length > 0) {
        dateGroups.push(currentGroup);
      }
      currentGroup = [field];
    }
    lastY = y;
  }
  if (currentGroup.length > 0) {
    dateGroups.push(currentGroup);
  }
  
  // Analyze groups for date patterns
  for (const group of dateGroups) {
    if (group.length >= 2 && group.length <= 4) {
      // Check if this looks like a date group
      const hasDayHint = group.some(f => 
        f.name?.match(/day|dd/i) || 
        f.placeholder?.match(/\b\d{1,2}\b/) ||
        f.label?.match(/day/i)
      );
      
      const hasMonthHint = group.some(f => 
        f.name?.match(/month|mm/i) || 
        f.label?.match(/month/i)
      );
      
      const hasYearHint = group.some(f => 
        f.name?.match(/year|yyyy/i) || 
        f.placeholder?.match(/\b\d{4}\b/) ||
        f.label?.match(/year/i)
      );
      
      if (hasDayHint || hasMonthHint || hasYearHint) {
        // Mark fields appropriately
        for (const field of group) {
          if (hasDayHint && !field.matchedKey) {
            if (field.name?.match(/day|dd/i) || field.label?.match(/day/i)) {
              field.matchedKey = 'birth_day';
              field.confidence.level = 'HIGH';
            }
          }
          if (hasMonthHint && !field.matchedKey) {
            if (field.name?.match(/month|mm/i) || field.label?.match(/month/i)) {
              field.matchedKey = 'birth_month';
              field.confidence.level = 'HIGH';
            }
          }
          if (hasYearHint && !field.matchedKey) {
            if (field.name?.match(/year|yyyy/i) || field.label?.match(/year/i)) {
              field.matchedKey = 'birth_year';
              field.confidence.level = 'HIGH';
            }
          }
        }
      }
    }
  }
  
  return matchedFields;
}
