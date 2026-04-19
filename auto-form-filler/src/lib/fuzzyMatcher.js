/**
 * Fuzzy Matching Engine
 * Provides text similarity scoring for field detection
 */

import { normalizeText, getAllNormalizedKeys, getAliases } from './fieldSynonyms.js';

/**
 * Calculate Levenshtein distance between two strings
 * @param {string} s1 
 * @param {string} s2 
 * @returns {number} Distance value
 */
function levenshteinDistance(s1, s2) {
  const len1 = s1.length;
  const len2 = s2.length;
  
  if (len1 === 0) return len2;
  if (len2 === 0) return len1;
  
  const matrix = Array(len2 + 1).fill(null).map(() => Array(len1 + 1).fill(0));
  
  for (let i = 0; i <= len1; i++) matrix[0][i] = i;
  for (let j = 0; j <= len2; j++) matrix[j][0] = j;
  
  for (let j = 1; j <= len2; j++) {
    for (let i = 1; i <= len1; i++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      matrix[j][i] = Math.min(
        matrix[j][i - 1] + 1,
        matrix[j - 1][i] + 1,
        matrix[j - 1][i - 1] + cost
      );
      
      if (i > 1 && j > 1 && s1[i - 1] === s2[j - 2] && s1[i - 2] === s2[j - 1]) {
        matrix[j][i] = Math.min(matrix[j][i], matrix[j - 2][i - 2] + cost);
      }
    }
  }
  
  return matrix[len2][len1];
}

/**
 * Calculate similarity ratio between two strings (0-1)
 * @param {string} s1 
 * @param {string} s2 
 * @returns {number} Similarity ratio
 */
export function similarityRatio(s1, s2) {
  const normalized1 = normalizeText(s1);
  const normalized2 = normalizeText(s2);
  
  if (normalized1 === normalized2) return 1.0;
  if (!normalized1 || !normalized2) return 0.0;
  
  const maxLen = Math.max(normalized1.length, normalized2.length);
  if (maxLen === 0) return 1.0;
  
  const distance = levenshteinDistance(normalized1, normalized2);
  return 1 - (distance / maxLen);
}

/**
 * Check if one string contains another (partial match)
 * @param {string} haystack 
 * @param {string} needle 
 * @returns {number} Confidence score (0-1)
 */
export function partialMatch(haystack, needle) {
  const normalizedHaystack = normalizeText(haystack);
  const normalizedNeedle = normalizeText(needle);
  
  if (!normalizedHaystack || !normalizedNeedle) return 0;
  
  if (normalizedHaystack === normalizedNeedle) return 1.0;
  if (normalizedHaystack.includes(normalizedNeedle)) return 0.85;
  if (normalizedNeedle.includes(normalizedHaystack)) return 0.75;
  
  // Check word-level inclusion
  const haystackWords = normalizedHaystack.split(' ');
  const needleWords = normalizedNeedle.split(' ');
  
  const matchingWords = needleWords.filter(word => 
    haystackWords.some(hw => hw.includes(word) || word.includes(hw))
  ).length;
  
  if (matchingWords > 0) {
    return 0.5 + (matchingWords / Math.max(haystackWords.length, needleWords.length)) * 0.3;
  }
  
  return 0;
}

/**
 * Token-based matching - compares individual words
 * @param {string} text1 
 * @param {string} text2 
 * @returns {number} Confidence score (0-1)
 */
export function tokenMatch(text1, text2) {
  const tokens1 = normalizeText(text1).split(' ').filter(t => t.length > 0);
  const tokens2 = normalizeText(text2).split(' ').filter(t => t.length > 0);
  
  if (tokens1.length === 0 || tokens2.length === 0) return 0;
  
  let matches = 0;
  for (const token1 of tokens1) {
    for (const token2 of tokens2) {
      if (token1 === token2 || token1.includes(token2) || token2.includes(token1)) {
        matches++;
        break;
      }
    }
  }
  
  const maxTokens = Math.max(tokens1.length, tokens2.length);
  return matches / maxTokens;
}

/**
 * Best match score using multiple strategies
 * @param {string} candidate 
 * @param {string[]} synonyms 
 * @returns {{score: number, matchedSynonym: string|null}} Best match result
 */
export function bestMatch(candidate, synonyms) {
  let bestScore = 0;
  let bestSynonym = null;
  
  for (const synonym of synonyms) {
    // Try exact match first
    if (normalizeText(candidate) === normalizeText(synonym)) {
      return { score: 1.0, matchedSynonym: synonym };
    }
    
    // Try partial match
    const partial = partialMatch(candidate, synonym);
    if (partial > bestScore) {
      bestScore = partial;
      bestSynonym = synonym;
    }
    
    // Try similarity ratio
    const similarity = similarityRatio(candidate, synonym);
    if (similarity > bestScore) {
      bestScore = similarity;
      bestSynonym = synonym;
    }
    
    // Try token match
    const token = tokenMatch(candidate, synonym);
    if (token > bestScore) {
      bestScore = token;
      bestSynonym = synonym;
    }
  }
  
  return { score: bestScore, matchedSynonym: bestSynonym };
}

/**
 * Match against all fields in the synonym dictionary
 * @param {string} candidate 
 * @returns {{normalizedKey: string|null, score: number, matchedSynonym: string|null}}
 */
export function matchAgainstAllFields(candidate) {
  let bestResult = {
    normalizedKey: null,
    score: 0,
    matchedSynonym: null
  };
  
  const allKeys = getAllNormalizedKeys();
  
  for (const key of allKeys) {
    const aliases = getAliases(key);
    const match = bestMatch(candidate, aliases);
    
    if (match.score > bestResult.score) {
      bestResult = {
        normalizedKey: key,
        score: match.score,
        matchedSynonym: match.matchedSynonym
      };
    }
  }
  
  return bestResult;
}
