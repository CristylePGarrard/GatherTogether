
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

      default:
        return createApiOutput_({
          success: false,
          error: {
            code: 'UNKNOWN_ACTION',
            message: 'The requested API action does not exist.'
          }
        }, params.callback);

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

      default:
        return createApiOutput_({
          success: false,
          error: {
            code: 'UNKNOWN_ACTION',
            message: 'The requested API action does not exist.'
          }
        }, null, params.callback);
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
