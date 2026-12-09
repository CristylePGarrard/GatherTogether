
/**
 * GatherTogether API Configuration
 *
 * Sensitive configuration is stored in Script Properties,
 * not in the public GitHub Pages application.
 */

const APP_CONFIG = Object.freeze({

  APP_NAME: 'GatherTogether',

  API_VERSION: '1.0.0',

  DEFAULT_TIMEZONE: 'America/Denver',

  SHEETS: Object.freeze({
    EVENTS: 'Events',
    TIME_OPTIONS: 'TimeOptions',
    RESPONSES: 'Responses',
    AVAILABILITY: 'Availability'
  }),

  LIMITS: Object.freeze({
    MAX_NAME_LENGTH: 100,
    MAX_COMMENT_LENGTH: 1000,
    MAX_TIME_RANGES_PER_DATE: 10
  })

});

/**
 * Retrieve a value from Google Apps Script
 * project-level Script Properties.
 */
function getProperty_(key) {
  const value = PropertiesService
    .getScriptProperties()
    .getProperty(key);

  if (!value) {
    throw new Error(
      `Missing required Script Property: ${key}`
    );
  }

  return value;
}

/**
 * Open the GatherTogether Google Spreadsheet.
 */
function getSpreadsheet_() {
  const spreadsheetId = getProperty_('SPREADSHEET_ID');

  return SpreadsheetApp.openById(spreadsheetId);
}

/**
 * Retrieve a required sheet by its configured name.
 */
function getSheet_(sheetKey) {
  const sheetName = APP_CONFIG.SHEETS[sheetKey];

  if (!sheetName) {
    throw new Error(`Unknown sheet key: ${sheetKey}`);
  }

  const sheet = getSpreadsheet_().getSheetByName(sheetName);

  if (!sheet) {
    throw new Error(`Required sheet not found: ${sheetName}`);
  }

  return sheet;
}

/**
 * Return the application timezone.
 */
function getDefaultTimezone_() {
  return APP_CONFIG.DEFAULT_TIMEZONE;
}
