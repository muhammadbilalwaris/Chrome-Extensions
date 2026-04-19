# Site-Specific Rules Guide

## Overview

Site-specific rules allow you to override the automatic field detection for websites where the generic matching doesn't work well.

## Rule Structure

Rules are stored per domain in the following JSON format:

```json
{
  "selectors": {
    "field_key": "CSS selector"
  },
  "ignoredFields": ["selector1", "selector2"],
  "fieldOverrides": {
    "site_field_name": "normalized_key"
  }
}
```

## Configuration Options

### 1. Selectors

Directly map internal field keys to specific CSS selectors.

**Example:**
```json
{
  "selectors": {
    "first_name": "#firstName",
    "last_name": "#lastName", 
    "email": "input[name='email_address']",
    "dob_full": "#date-of-birth input",
    "country": "#country-select"
  }
}
```

### 2. Ignored Fields

Prevent certain fields from being auto-filled.

**Example:**
```json
{
  "ignoredFields": [
    "input[name='newsletter']",
    ".marketing-opt-in",
    "#promo-code"
  ]
}
```

### 3. Field Overrides

Map site-specific field names/IDs to normalized keys.

**Example:**
```json
{
  "fieldOverrides": {
    "cust_fname": "first_name",
    "cust_lname": "last_name",
    "usr_email": "email",
    "bd_date": "dob_full"
  }
}
```

## Complete Example

For a government visa application site:

```json
{
  "selectors": {
    "first_name": "#personalDetails input.givenName",
    "last_name": "#personalDetails input.surname",
    "nationality": "#nationality-dropdown",
    "passport_number": "#passportInfo #passportNum",
    "email": "#contactEmail",
    "phone": "#primaryPhone"
  },
  "ignoredFields": [
    "#newsletterSignup",
    "input[name='saveDetails']"
  ],
  "fieldOverrides": {
    "familyName": "last_name",
    "givenNames": "first_name"
  }
}
```

## Adding Rules via UI

1. Open extension Options page
2. Go to "Site-Specific Rules" section
3. Enter domain (e.g., `visa-application.gov`)
4. Paste your JSON rules
5. Click "Add Rule"

## Tips

- Use browser DevTools to find unique selectors
- Test selectors with `document.querySelector()` in console
- Start with minimal rules and add more as needed
- Domain matching is exact (no wildcards)
