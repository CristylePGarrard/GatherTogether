
/**
 * GatherTogether API
 *
 * Main HTTP entry points and request routing.
 *
 * GET  = public read operations
 * POST = submissions, updates, and administrative operations
 */


/**
 * Handle incoming GET requests.
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = params.action || 'health';

    let result;

    switch (action) {

      case 'health':
        result = getHealth_();
        break;

      case 'event.get':
        result = getEventPublic_(params.event_id);
        break;

      case 'results.public':
        result = getPublicResults_({
          event_id: params.event_id
        });
        break;

      default:
        return createApiOutput_({
          success: false,
          error: {
            code: 'UNKNOWN_ACTION',
            message: 'The requested API action does not exist.'
          }
        }, 400, params.callback);

    }

    return createApiOutput_(result, 200, params.callback);

  } catch (error) {
    logApiError_(error);

    return createApiOutput_({
      success: false,
      error: {
        code: 'REQUEST_FAILED',
        message: error.message || 'The request could not be completed.'
      }
    }, 400, e && e.parameter && e.parameter.callback);
  }
}

/**
 * Test the public results GET route while results are disabled.
 */
function testPublicResultsRoute() {
  const eventId = 'birthday-2026';

  const result = doGet({
    parameter: {
      action: 'results.public',
      event_id: eventId
    }
  });

  const response = JSON.parse(result.getContent());

  Logger.log(JSON.stringify(response, null, 2));

  if (response.success !== false) {
    throw new Error('Expected public results to be blocked.');
  }

  if (
    response.error.message !==
    'Public results are not enabled for this event.'
  ) {
    throw new Error('Unexpected error response.');
  }

  Logger.log(
    'PASS: Public results are blocked while disabled.'
  );
}


/**
 * Test the public results GET route while enabled.
 *
 * Temporarily enables public results and restores
 * the original setting after the test.
 */
function testPublicResultsRouteEnabled() {
  const eventId = 'birthday-2026';
  const sheet = getSheet_('EVENTS');
  const rows = sheet.getDataRange().getValues();

  const headers = rows[0];
  const eventIdIndex = headers.indexOf('event_id');
  const enabledIndex = headers.indexOf('public_results_enabled');

  if (eventIdIndex === -1 || enabledIndex === -1) {
    throw new Error('Required Events columns were not found.');
  }

  const eventRowIndex = rows.findIndex(
    (row, index) =>
      index > 0 && row[eventIdIndex] === eventId
  );

  if (eventRowIndex === -1) {
    throw new Error('Event not found.');
  }

  const originalValue = rows[eventRowIndex][enabledIndex];

  try {
    // Temporarily enable public results.
    sheet.getRange(eventRowIndex + 1, enabledIndex + 1)
      .setValue(true);

    const result = doGet({
      parameter: {
        action: 'results.public',
        event_id: eventId
      }
    });

    const response = JSON.parse(result.getContent());

    Logger.log(JSON.stringify(response, null, 2));

    if (!response.success || !response.data) {
      throw new Error('Expected public results to be returned.');
    }

    if (!Array.isArray(response.data.options)) {
      throw new Error('Expected an options array.');
    }

    response.data.options.forEach(option => {
      if (!Array.isArray(option.slots)) {
        throw new Error('An option is missing its slots.');
      }

      if (option.slots.length !== 48) {
        throw new Error('Expected 48 half-hour slots per date.');
      }
    });

    const serialized = JSON.stringify(response.data);

    const forbiddenFields = [
      'response_id',
      'participant_ids',
      'edit_token',
      'comments',
      'participants'
    ];

    forbiddenFields.forEach(field => {
      if (serialized.includes('"' + field + '"')) {
        throw new Error(
          'Privacy check failed: found ' + field
        );
      }
    });

    Logger.log('PASS: Public results returned through GET.');
    Logger.log('PASS: All dates contain 48 half-hour slots.');
    Logger.log('PASS: No private fields were exposed.');

  } finally {
    // Restore the original visibility setting.
    sheet.getRange(eventRowIndex + 1, enabledIndex + 1)
      .setValue(originalValue);
  }
}

/**
 * Handle incoming POST requests.
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error('A request body is required.');
    }

    const request = JSON.parse(e.postData.contents);
    const action = request.action;

    if (!action) {
      throw new Error('A request action is required.');
    }

    let result;

    switch (action) {

      case 'response.submit':
        result = submitResponse_(request);
        break;

      case 'response.get':
        result = getResponseForEditing_(request);
        break;

      case 'response.update':
        result = updateResponse_(request);
        break;

      case 'admin.summary':
        result = getAdminSummary_(request);
        break;

      case 'admin.publicResults.update':
        result = updatePublicResultsSetting_(request);
        break;

      default:
        return createApiOutput_({
          success: false,
          error: {
            code: 'UNKNOWN_ACTION',
            message: 'The requested API action does not exist.'
          }
        }, 400);
    }

    return createApiOutput_(result);

  } catch (error) {
    logApiError_(error);

    return createApiOutput_({
      success: false,
      error: {
        code: 'REQUEST_FAILED',
        message: error.message || 'The request could not be completed.'
      }
    }, 400);
  }
}


/**
 * Check that the API can access its spreadsheet
 * and all required tabs.
 */
function getHealth_() {
  const spreadsheet = getSpreadsheet_();

  const requiredSheets = Object.values(APP_CONFIG.SHEETS);

  const availableSheets = spreadsheet
    .getSheets()
    .map(sheet => sheet.getName());

  const missingSheets = requiredSheets.filter(
    name => !availableSheets.includes(name)
  );

  if (missingSheets.length > 0) {
    throw new Error(
      `Missing spreadsheet tabs: ${missingSheets.join(', ')}`
    );
  }

  return {
    success: true,
    data: {
      application: APP_CONFIG.APP_NAME,
      version: APP_CONFIG.API_VERSION,
      status: 'healthy',
      spreadsheet: 'connected',
      sheets: requiredSheets,
      timestamp: new Date().toISOString()
    }
  };
}


/**
 * Format a consistent API response.
 *
 * JSONP is supported for public GET requests.
 * Never use JSONP for private or authenticated data.
 */
function createApiOutput_(payload, statusCode, callback) {
  const response = Object.assign({
    success: false
  }, payload || {});

  let output;

  if (callback) {
    if (!/^[a-zA-Z_$][0-9a-zA-Z_$\.]*$/.test(callback)) {
      throw new Error('Invalid JSONP callback.');
    }

    output = ContentService.createTextOutput(
      `${callback}(${JSON.stringify(response)});`
    );

    output.setMimeType(ContentService.MimeType.JAVASCRIPT);

  } else {
    output = ContentService.createTextOutput(
      JSON.stringify(response)
    );

    output.setMimeType(ContentService.MimeType.JSON);
  }

  return output;
}


/**
 * Log technical errors for debugging without
 * returning internal stack traces to the client.
 */
function logApiError_(error) {
  Logger.log(
    error && error.stack
      ? error.stack
      : String(error)
  );
}
