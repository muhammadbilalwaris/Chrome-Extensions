/**
 * Field Synonym Dictionary
 * Maps normalized field keys to all possible aliases/variations
 */

export const FIELD_SYNONYMS = {
  // Personal Names
  first_name: [
    'first name', 'firstname', 'given name', 'forename', 'personal name',
    'fname', 'name first', 'your first name', 'first', 'christian name'
  ],
  last_name: [
    'last name', 'lastname', 'surname', 'family name', 'second name',
    'lname', 'name last', 'your last name', 'last', 'family'
  ],
  full_name: [
    'full name', 'fullname', 'complete name', 'entire name',
    'name', 'your name', 'legal name', 'full legal name'
  ],
  
  // Gender
  gender: [
    'gender', 'sex', 'i am', 'identify as', 'your gender',
    'title', 'salutation', 'mr/mrs/ms'
  ],
  
  // Date of Birth - Full
  dob_full: [
    'date of birth', 'dob', 'birth date', 'birthdate', 'date born',
    'birthday', 'when were you born', 'your birthday', 'birth',
    'day of birth', 'full date of birth'
  ],
  
  // Date of Birth - Components
  birth_day: [
    'birth day', 'day of birth', 'day', 'dd', 'birth dd',
    'day (of birth)', 'birth day (1-31)'
  ],
  birth_month: [
    'birth month', 'month of birth', 'month', 'mm', 'birth mm',
    'month (of birth)', 'birth month (1-12)'
  ],
  birth_year: [
    'birth year', 'year of birth', 'year', 'yyyy', 'birth yyyy',
    'year (of birth)', 'birth year (4 digits)', 'born year'
  ],
  
  // Place of Birth
  place_of_birth: [
    'place of birth', 'birth city', 'birth location', 'city of birth',
    'town of birth', 'where born', 'born in', 'birth place'
  ],
  
  // Country of Birth
  country_of_birth: [
    'country of birth', 'birth country', 'country born', 'nationality at birth',
    'country where born'
  ],
  
  // Nationality
  nationality: [
    'nationality', 'citizenship', 'citizen of', 'national status',
    'country of citizenship', 'passport nationality', 'national identity'
  ],
  second_nationality: [
    'second nationality', 'dual citizenship', 'other nationality',
    'additional citizenship', 'another nationality'
  ],
  
  // Contact Information
  email: [
    'email', 'e-mail', 'email address', 'e-mail address', 'mail',
    'your email', 'contact email', 'primary email', 'electronic mail'
  ],
  phone: [
    'phone', 'telephone', 'phone number', 'telephone number', 'tel',
    'contact number', 'landline', 'home phone', 'work phone'
  ],
  mobile_phone: [
    'mobile', 'cell', 'cell phone', 'mobile phone', 'mobile number',
    'cell number', 'smartphone', 'handy', 'wireless'
  ],
  
  // Address Fields
  street_address: [
    'street address', 'address', 'street', 'address line 1', 'address1',
    'house number and street', 'street and number', 'house address',
    'residential address', 'full address', 'line 1'
  ],
  address_line_1: [
    'address line 1', 'address1', 'line 1', 'street address line 1',
    'primary address', 'main address'
  ],
  address_line_2: [
    'address line 2', 'address2', 'line 2', 'apartment', 'apt',
    'suite', 'unit', 'floor', 'building', 'secondary address'
  ],
  postcode: [
    'postcode', 'postal code', 'zip', 'zip code', 'pin code',
    'post code', 'zipcode', 'plz', 'cp', 'cep'
  ],
  city: [
    'city', 'town', 'locality', 'municipality', 'urban area',
    'city/town', 'village', 'borough'
  ],
  country: [
    'country', 'nation', 'country of residence', 'resident country',
    'current country', 'living in'
  ],
  
  // Passport/Document
  passport_number: [
    'passport number', 'passport no', 'passport #', 'travel document number',
    'document number', 'passport id', 'passport identifier', 'passport code'
  ]
};

/**
 * Get all aliases for a normalized field key
 * @param {string} normalizedKey 
 * @returns {string[]} Array of alias strings
 */
export function getAliases(normalizedKey) {
  return FIELD_SYNONYMS[normalizedKey] || [];
}

/**
 * Get the normalized key from an alias (reverse lookup)
 * @param {string} alias 
 * @returns {string|null} Normalized key or null if not found
 */
export function getNormalizedKey(alias) {
  const normalizedAlias = normalizeText(alias);
  
  for (const [normalizedKey, aliases] of Object.entries(FIELD_SYNONYMS)) {
    for (const synonym of aliases) {
      if (normalizeText(synonym) === normalizedAlias) {
        return normalizedKey;
      }
    }
  }
  return null;
}

/**
 * Normalize text for comparison
 * @param {string} text 
 * @returns {string} Normalized text
 */
export function normalizeText(text) {
  if (!text) return '';
  return text
    .toLowerCase()
    .trim()
    .replace(/[_\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[^\w\s]/g, '')
    .trim();
}

/**
 * Get all normalized keys
 * @returns {string[]} Array of all normalized field keys
 */
export function getAllNormalizedKeys() {
  return Object.keys(FIELD_SYNONYMS);
}
