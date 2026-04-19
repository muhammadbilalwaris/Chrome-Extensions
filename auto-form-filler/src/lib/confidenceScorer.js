/**
 * Confidence Scoring Engine
 * Calculates confidence scores for field matches based on multiple signals
 */

import { normalizeText } from './fieldSynonyms.js';
import { similarityRatio, partialMatch, tokenMatch, bestMatch } from './fuzzyMatcher.js';
import { getAliases } from './fieldSynonyms.js';

// Confidence thresholds
export const CONFIDENCE_THRESHOLDS = {
  HIGH: 0.85,    // Auto-fill without confirmation
  MEDIUM: 0.60,  // Show for review/approval
  LOW: 0.40      // Skip or require manual confirmation
};

/**
 * Calculate composite confidence score for a field match
 * @param {Object} fieldData - Extracted field metadata
 * @param {string} normalizedKey - The normalized field key being matched
 * @param {Object} matchResult - Result from fuzzy matcher
 * @returns {Object} Confidence score with breakdown
 */
export function calculateConfidence(fieldData, normalizedKey, matchResult) {
  const scores = {
    textSimilarity: 0,
    attributeMatch: 0,
    fieldType: 0,
    contextBonus: 0,
    autocompleteBonus: 0,
    final: 0
  };
  
  // 1. Text similarity score (from fuzzy matcher)
  scores.textSimilarity = matchResult.score || 0;
  
  // 2. Attribute matching score
  scores.attributeMatch = calculateAttributeScore(fieldData, normalizedKey);
  
  // 3. Field type compatibility
  scores.fieldType = calculateFieldTypeScore(fieldData, normalizedKey);
  
  // 4. Context bonus (nearby labels, section headers)
  scores.contextBonus = calculateContextBonus(fieldData, normalizedKey);
  
  // 5. Autocomplete attribute bonus
  scores.autocompleteBonus = calculateAutocompleteBonus(fieldData, normalizedKey);
  
  // Calculate weighted final score
  scores.final = (
    scores.textSimilarity * 0.35 +
    scores.attributeMatch * 0.25 +
    scores.fieldType * 0.15 +
    scores.contextBonus * 0.15 +
    scores.autocompleteBonus * 0.10
  );
  
  // Cap at 1.0
  scores.final = Math.min(scores.final, 1.0);
  
  return {
    score: scores.final,
    breakdown: scores,
    level: getConfidenceLevel(scores.final),
    shouldAutoFill: scores.final >= CONFIDENCE_THRESHOLDS.HIGH,
    shouldReview: scores.final >= CONFIDENCE_THRESHOLDS.MEDIUM && scores.final < CONFIDENCE_THRESHOLDS.HIGH,
    shouldSkip: scores.final < CONFIDENCE_THRESHOLDS.LOW
  };
}

/**
 * Calculate attribute matching score based on name, id, placeholder
 * @param {Object} fieldData 
 * @param {string} normalizedKey 
 * @returns {number} Score 0-1
 */
function calculateAttributeScore(fieldData, normalizedKey) {
  const aliases = getAliases(normalizedKey);
  
  let maxScore = 0;
  
  // Check input name attribute
  if (fieldData.name) {
    const nameMatch = bestMatch(fieldData.name, aliases);
    maxScore = Math.max(maxScore, nameMatch.score);
  }
  
  // Check input id attribute
  if (fieldData.id) {
    const idMatch = bestMatch(fieldData.id, aliases);
    maxScore = Math.max(maxScore, idMatch.score);
  }
  
  // Check placeholder
  if (fieldData.placeholder) {
    const placeholderMatch = bestMatch(fieldData.placeholder, aliases);
    maxScore = Math.max(maxScore, placeholderMatch.score);
  }
  
  // Check aria-label
  if (fieldData.ariaLabel) {
    const ariaMatch = bestMatch(fieldData.ariaLabel, aliases);
    maxScore = Math.max(maxScore, ariaMatch.score);
  }
  
  return maxScore;
}

/**
 * Calculate field type compatibility score
 * @param {Object} fieldData 
 * @param {string} normalizedKey 
 * @returns {number} Score 0-1
 */
function calculateFieldTypeScore(fieldData, normalizedKey) {
  const inputType = fieldData.type?.toLowerCase() || 'text';
  const tagName = fieldData.tagName?.toLowerCase() || '';
  
  // Email field
  if (normalizedKey === 'email') {
    if (inputType === 'email') return 1.0;
    if (fieldData.autocomplete === 'email') return 1.0;
  }
  
  // Phone fields
  if (normalizedKey === 'phone' || normalizedKey === 'mobile_phone') {
    if (inputType === 'tel') return 1.0;
    if (fieldData.autocomplete?.includes('tel')) return 0.9;
  }
  
  // Date fields
  if (normalizedKey === 'dob_full' || normalizedKey.includes('birth_')) {
    if (inputType === 'date') return 1.0;
    if (inputType === 'text' && fieldData.placeholder?.match(/\d{2}[/\-]\d{2}[/\-]\d{2,4}/)) return 0.8;
  }
  
  // Numeric fields
  if (normalizedKey === 'birth_year' || normalizedKey === 'postcode') {
    if (inputType === 'number') return 0.9;
    if (inputType === 'text' && fieldData.maxLength <= 10) return 0.7;
  }
  
  // Text areas for address
  if (normalizedKey === 'street_address' || normalizedKey === 'address_line_1') {
    if (tagName === 'textarea') return 0.9;
  }
  
  // Select dropdowns for country/nationality/gender
  if (['country', 'nationality', 'gender'].includes(normalizedKey)) {
    if (tagName === 'select') return 0.95;
  }
  
  // Radio buttons for gender
  if (normalizedKey === 'gender') {
    if (inputType === 'radio') return 0.85;
  }
  
  return 0.5; // Default neutral score
}

/**
 * Calculate context bonus from surrounding elements
 * @param {Object} fieldData 
 * @param {string} normalizedKey 
 * @returns {number} Bonus score 0-1
 */
function calculateContextBonus(fieldData, normalizedKey) {
  let bonus = 0;
  
  // Section header context
  if (fieldData.sectionHeader) {
    const headerMatch = bestMatch(fieldData.sectionHeader, [normalizedKey]);
    if (headerMatch.score > 0.7) {
      bonus += 0.2;
    }
  }
  
  // Nearby label text
  if (fieldData.nearbyText) {
    const nearbyMatch = bestMatch(fieldData.nearbyText, [normalizedKey]);
    if (nearbyMatch.score > 0.7) {
      bonus += 0.15;
    }
  }
  
  // Parent form context
  if (fieldData.formContext) {
    const formMatch = bestMatch(fieldData.formContext, [normalizedKey]);
    if (formMatch.score > 0.6) {
      bonus += 0.1;
    }
  }
  
  return Math.min(bonus, 1.0);
}

/**
 * Calculate autocomplete attribute bonus
 * @param {Object} fieldData 
 * @param {string} normalizedKey 
 * @returns {number} Bonus score 0-1
 */
function calculateAutocompleteBonus(fieldData, normalizedKey) {
  if (!fieldData.autocomplete) return 0;
  
  const autocomplete = fieldData.autocomplete.toLowerCase();
  
  // Map normalized keys to standard autocomplete values
  const autocompleteMap = {
    first_name: ['given-name', 'name-first'],
    last_name: ['family-name', 'name-last'],
    full_name: ['name', 'full-name'],
    email: ['email', 'email-address'],
    phone: ['tel', 'tel-country-code', 'tel-national'],
    mobile_phone: ['tel', 'mobile'],
    street_address: ['street-address', 'address-line1'],
    address_line_1: ['address-line1'],
    address_line_2: ['address-line2'],
    postcode: ['postal-code', 'zip'],
    city: ['address-level2', 'locality'],
    country: ['country', 'country-name'],
    dob_full: ['bday'],
    birth_day: ['bday-day'],
    birth_month: ['bday-month'],
    birth_year: ['bday-year'],
    gender: ['sex'],
    nationality: ['country-of-citizenship']
  };
  
  const expectedValues = autocompleteMap[normalizedKey] || [];
  
  for (const expected of expectedValues) {
    if (autocomplete.includes(expected)) {
      return 1.0;
    }
  }
  
  // Partial match
  for (const expected of expectedValues) {
    if (similarityRatio(autocomplete, expected) > 0.7) {
      return 0.7;
    }
  }
  
  return 0;
}

/**
 * Get confidence level from score
 * @param {number} score 
 * @returns {string} Confidence level
 */
export function getConfidenceLevel(score) {
  if (score >= CONFIDENCE_THRESHOLDS.HIGH) return 'HIGH';
  if (score >= CONFIDENCE_THRESHOLDS.MEDIUM) return 'MEDIUM';
  if (score >= CONFIDENCE_THRESHOLDS.LOW) return 'LOW';
  return 'VERY_LOW';
}

/**
 * Compare two confidence results
 * @param {Object} a 
 * @param {Object} b 
 * @returns {number} Comparison result for sorting
 */
export function compareConfidence(a, b) {
  return b.score - a.score;
}
