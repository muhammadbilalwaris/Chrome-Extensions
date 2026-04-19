# Auto Form Filler - Chrome Extension

A production-ready Chrome extension for intelligent auto form filling with API integration and smart field detection.

## Features

- **Smart Field Detection**: Uses multiple signals (labels, names, IDs, placeholders, aria-labels, context) to detect form fields
- **Synonym/Alias Engine**: Comprehensive synonym dictionary handles variations like "DOB", "Date of Birth", "Birth Date"
- **Confidence Scoring**: Each match gets a confidence score (HIGH/MEDIUM/LOW) with appropriate actions
- **Human Review Mode**: Preview and approve fields before filling
- **Multi-Step Form Support**: MutationObserver detects dynamic form changes
- **API Integration**: Fetch user profile data from external API
- **Site-Specific Rules**: Custom selectors and mappings for specific websites
- **Secure Storage**: API tokens stored in Chrome's secure storage

## Installation

### Development Mode

1. Clone or download this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode" (toggle in top right)
4. Click "Load unpacked"
5. Select the `auto-form-filler` folder
6. The extension icon should appear in your toolbar

### Loading Profile Data

1. Click the extension icon to open the popup
2. Click "⚙️ Settings" to open the options page
3. Configure your API Base URL and API Key (optional)
4. Click "Test Connection" to verify
5. Back in popup, click "🔄 Fetch from API" to load your profile

## Project Structure

```
auto-form-filler/
├── manifest.json              # Extension manifest (MV3)
├── assets/
│   └── icons/                 # Extension icons (16, 48, 128 px)
├── src/
│   ├── background/
│   │   └── index.js           # Service worker, API calls, storage
│   ├── content/
│   │   ├── index.js           # Content script entry point
│   │   ├── fieldDetector.js   # Field extraction and matching
│   │   └── formFiller.js      # Form filling logic
│   ├── popup/
│   │   ├── index.html         # Popup UI
│   │   ├── styles.css         # Popup styles
│   │   └── popup.js           # Popup logic
│   ├── options/
│   │   ├── index.html         # Options page UI
│   │   ├── options.css        # Options styles
│   │   └── options.js         # Options logic
│   ├── lib/
│   │   ├── fieldSynonyms.js   # Synonym dictionary
│   │   ├── fuzzyMatcher.js    # Text matching algorithms
│   │   └── confidenceScorer.js # Confidence scoring
│   └── utils/
│       └── (utility functions)
└── docs/
    └── SITE_RULES.md          # Site-specific rules documentation
```

## Configuration

### API Configuration

The extension expects an API endpoint that returns user profile data.

**Example API Response:**
```json
{
  "firstName": "John",
  "lastName": "Doe",
  "email": "john.doe@example.com",
  "dateOfBirth": "1990-05-15",
  "phone": "+1234567890",
  "streetAddress": "123 Main St",
  "city": "New York",
  "postalCode": "10001",
  "country": "United States",
  "nationality": "American"
}
```

The extension automatically normalizes common API field names to internal keys.

### Supported Internal Field Keys

| Category | Keys |
|----------|------|
| Personal | `first_name`, `last_name`, `full_name`, `gender` |
| DOB | `dob_full`, `birth_day`, `birth_month`, `birth_year` |
| Contact | `email`, `phone`, `mobile_phone` |
| Address | `street_address`, `address_line_1`, `address_line_2`, `postcode`, `city`, `country` |
| Identity | `nationality`, `second_nationality`, `place_of_birth`, `country_of_birth`, `passport_number` |

## How It Works

### Field Detection Pipeline

1. **Extract Fields**: Scan DOM for all input, textarea, select elements
2. **Gather Metadata**: For each field, collect:
   - Label text (explicit, wrapping, sibling, aria-labelledby)
   - Input name and ID attributes
   - Placeholder text
   - Aria-label
   - Nearby text context
   - Section headers
   - Form context
3. **Build Search Bundle**: Combine all text signals
4. **Match Against Schema**: Compare against synonym dictionary using:
   - Exact matching
   - Partial matching
   - Fuzzy matching (Levenshtein distance)
   - Token matching
5. **Calculate Confidence**: Weighted score based on:
   - Text similarity (35%)
   - Attribute matching (25%)
   - Field type compatibility (15%)
   - Context bonus (15%)
   - Autocomplete attribute (10%)
6. **Apply Thresholds**:
   - HIGH (≥0.85): Auto-fill
   - MEDIUM (≥0.60): Show for review
   - LOW (<0.60): Skip or manual approval

### Handling Different Field Types

- **Text inputs**: Direct value assignment
- **Select dropdowns**: Match option text/value
- **Radio buttons**: Find matching radio in group
- **Checkboxes**: Boolean conversion
- **Date inputs**: Parse various date formats

### Multi-Step Forms

The MutationObserver watches for DOM changes and automatically rescans when new form fields appear (e.g., moving to next step in a wizard).

## Site-Specific Rules

For websites where generic detection fails, you can add custom rules.

### Example Rule Format

```json
{
  "selectors": {
    "first_name": "#personalInfo input[name='givenName']",
    "last_name": "#personalInfo input[name='familyName']",
    "email": "#contactInfo #email-address",
    "dob_full": "#birthdate-picker"
  },
  "ignoredFields": ["newsletter-subscribe", "marketing-opt-in"],
  "fieldOverrides": {
    "custom_field_name": "first_name"
  }
}
```

### Adding a Site Rule

1. Open Options page
2. Go to "Site-Specific Rules" section
3. Enter domain (e.g., `example.com`)
4. Enter rules as JSON
5. Click "Add Rule"

## Testing

### Manual Testing

1. Navigate to any website with forms
2. Click extension icon → "Scan Page"
3. Review detected fields in console (if debug mode enabled)
4. Click "Auto-Fill" to fill the form
5. Verify fields are filled correctly

### Test Cases

Try these form variations:

1. **Standard labels**: `<label for="email">Email</label>`
2. **Wrapped labels**: `<label>Email <input name="email"></label>`
3. **Placeholder only**: `<input placeholder="Enter your email">`
4. **Split DOB**: Three separate fields for day/month/year
5. **Dropdowns**: Country/nationality selects
6. **Radio groups**: Gender selection

## Debugging

1. Enable "Debug Mode" in popup or options
2. Open browser DevTools console
3. Look for `[AutoFormFiller]` prefixed logs
4. Logs show:
   - Fields detected
   - Match results with scores
   - Fill operations

## Security Notes

- API tokens stored in Chrome's encrypted storage
- Profile data cached locally only
- No form data sent to external servers
- Minimum required permissions requested
- Content scripts run in page context (isolated)

## Extending the Synonym Dictionary

Edit `src/lib/fieldSynonyms.js` to add new synonyms:

```javascript
export const FIELD_SYNONYMS = {
  first_name: [
    'first name',
    'your new synonym here',
    // ...
  ],
  // ...
};
```

## Troubleshooting

### Forms not detected
- Refresh the page after loading the extension
- Check if fields are inside iframes (limited support)
- Enable debug mode and check console

### Fields filled incorrectly
- Review the matched fields before filling
- Add site-specific rules for problematic sites
- Check confidence scores in debug mode

### API connection fails
- Verify CORS is enabled on your API
- Check API base URL format (include https://)
- Test with curl/Postman first

## Browser Compatibility

- Chrome 88+ (Manifest V3)
- Edge 88+ (Chromium-based)
- Other Chromium browsers with MV3 support

## License

MIT License

## Contributing

Contributions welcome! Please ensure:
- Code follows existing style
- Comments added for complex logic
- Tested on multiple websites
