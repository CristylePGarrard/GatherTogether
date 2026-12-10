
/**
 * GatherTogether Response Management
 *
 * Handles participant submissions, private editing,
 * and organizer availability summaries.
 */


/**
 * Hash a private token using SHA-256.
 */
function hashToken_(token) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    token,
    Utilities.Charset.UTF_8
  );

  return digest.map(byte =>
    ('0' + ((byte + 256) % 256).toString(16)).slice(-2)
  ).join('');
}

/**
 * Generate a private edit token.
 */
function generateEditToken_() {
  return Utilities.getUuid().replace(/-/g, '') +
    Utilities.getUuid().replace(/-/g, '');
}

/**
 * Validate and normalize submitted availability.
 *
 * Expected:
 * [
 *   {
 *     option_id: "opt_123",
 *     available_start: "13:00",
 *     available_end: "17:00"
 *   }
 * ]
 */

function validateAvailability_(eventId, availability, notAvailable) {
  if (!Array.isArray(availability)) {
    throw new Error('Invalid availability information.');
  }

  if (notAvailable === true) {
    if (availability.length > 0) {
      throw new Error(
        'A response cannot include dates and also say unavailable for all dates.'
      );
    }

    return [];
  }

  if (availability.length === 0) {
    throw new Error(
      'Please select at least one date or choose the not available option.'
    );
  }

  // Keep the rest of your existing function below this point.

  const options = getSheetRecords_('TIME_OPTIONS')
    .filter(option => option.event_id === eventId);

  const optionMap = {};

  options.forEach(option => {
    optionMap[option.option_id] = option;
  });

  const normalized = availability.map(item => {
    if (!item || typeof item !== 'object') {
      throw new Error('Invalid availability entry.');
    }

    const optionId = requireString_(
      item.option_id,
      'Date option',
      100
    );

    if (!optionMap[optionId]) {
      throw new Error('One of the selected dates is invalid.');
    }

    const range = validateTimeRange_(
      item.available_start,
      item.available_end
    );

    return {
      option_id: optionId,
      available_start: range.start,
      available_end: range.end
    };
  });

  // Group ranges by candidate date.
  const grouped = {};

  normalized.forEach(item => {
    if (!grouped[item.option_id]) {
      grouped[item.option_id] = [];
    }

    grouped[item.option_id].push(item);
  });

  Object.keys(grouped).forEach(optionId => {
    const ranges = grouped[optionId];

    if (ranges.length > APP_CONFIG.LIMITS.MAX_TIME_RANGES_PER_DATE) {
      throw new Error(
        'Too many time ranges selected for one date.'
      );
    }

    ranges.sort((a, b) =>
      timeToMinutes_(a.available_start) -
      timeToMinutes_(b.available_start)
    );

    // Reject overlapping ranges for the same date.
    for (let i = 1; i < ranges.length; i++) {
      const previous = ranges[i - 1];
      const current = ranges[i];

      const previousEnd = effectiveEndMinutes_(
        previous.available_start,
        previous.available_end
      );

      const currentStart = timeToMinutes_(
        current.available_start
      );

      if (currentStart < previousEnd) {
        throw new Error(
          'Your availability periods cannot overlap.'
        );
      }
    }
  });

  return normalized;
}

/**
 * Check that an event exists and accepts responses.
 */
function requireOpenEvent_(eventId) {
  const events = getSheetRecords_('EVENTS');

  const event = events.find(
    item => item.event_id === eventId
  );

  if (!event) {
    throw new Error('Event not found.');
  }

  if (event.status !== 'open') {
    throw new Error('This event is not accepting responses.');
  }

  return event;
}


/**
 * Append multiple rows to a sheet.
 */
function appendRows_(sheetKey, rows) {
  if (!rows.length) return;

  const sheet = getSheet_(sheetKey);
  const startRow = sheet.getLastRow() + 1;

  sheet.getRange(
    startRow,
    1,
    rows.length,
    rows[0].length
  ).setValues(rows);
}


/**
 * Submit a new participant response.
 *
 * Expected:
 * {
 *   event_id: "birthday-2026",
 *   name: "Alex",
 *   comments: "Excited to celebrate!",
 *   availability: [...]
 * }
 */
function submitResponse_(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Response data is required.');
  }

  const eventId = requireString_(
    data.event_id,
    'Event ID',
    100
  );

  const name = requireString_(
    data.name,
    'Name',
    APP_CONFIG.LIMITS.MAX_NAME_LENGTH
  );

  const comments = optionalString_(
    data.comments,
    'Comments',
    APP_CONFIG.LIMITS.MAX_COMMENT_LENGTH
  );

  const availability = validateAvailability_(
    eventId,
    data.availability,
    data.not_available === true
  );

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    requireOpenEvent_(eventId);

    const responseId = generateId_('resp');
    const editToken = generateEditToken_();
    const tokenHash = hashToken_(editToken);
    const now = new Date();

    appendRows_('RESPONSES', [[
      responseId,
      eventId,
      name,
      comments,
      tokenHash,
      now,
      now
    ]]);

    const availabilityRows = availability.map(item => [
      generateId_('av'),
      responseId,
      item.option_id,
      item.available_start,
      item.available_end
    ]);

    appendRows_('AVAILABILITY', availabilityRows);

    return {
      success: true,
      data: {
        response_id: responseId,
        edit_token: editToken,
        message: 'Your availability was submitted successfully.'
      }
    };

  } finally {
    lock.releaseLock();
  }
}

/**
 * Authenticate a participant's private edit token.
 */
function authenticateResponse_(responseId, editToken) {
  const id = requireString_(
    responseId,
    'Response ID',
    100
  );

  const token = requireString_(
    editToken,
    'Edit token',
    256
  );

  const responses = getSheetRecords_('RESPONSES');

  const response = responses.find(
    item => item.response_id === id
  );

  if (!response || hashToken_(token) !== response.edit_token_hash) {
    throw new Error('Invalid response or edit link.');
  }

  return response;
}


/**
 * Retrieve a response for editing.
 *
 * The raw edit token is never returned.
 */
function getResponseForEditing_(data) {
  const response = authenticateResponse_(
    data.response_id,
    data.edit_token
  );

  const availability = getSheetRecords_('AVAILABILITY')
    .filter(item => item.response_id === response.response_id)
    .map(item => ({
      option_id: item.option_id,
      available_start: item.available_start,
      available_end: item.available_end
    }));

  return {
    success: true,
    data: {
      response_id: response.response_id,
      event_id: response.event_id,
      name: response.name,
      comments: response.comments,
      availability: availability
    }
  };
}


/**
 * Replace all availability records for one response.
 */
function replaceResponseAvailability_(responseId, availability) {
  const sheet = getSheet_('AVAILABILITY');
  const values = sheet.getDataRange().getValues();

  const headers = values[0];

  const remainingRows = values.slice(1).filter(
    row => row[1] !== responseId && row.some(value => value !== '')
  );

  const newRows = availability.map(item => [
    generateId_('av'),
    responseId,
    item.option_id,
    item.available_start,
    item.available_end
  ]);

  const allRows = [headers, ...remainingRows, ...newRows];

  sheet.clearContents();

  sheet.getRange(
    1,
    1,
    allRows.length,
    headers.length
  ).setValues(allRows);
}


/**
 * Update an existing participant response.
 *
 * The response ID and edit token must match.
 */
function updateResponse_(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Response data is required.');
  }

  const comments = optionalString_(
    data.comments,
    'Comments',
    APP_CONFIG.LIMITS.MAX_COMMENT_LENGTH
  );

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const response = authenticateResponse_(
      data.response_id,
      data.edit_token
    );

    const event = requireOpenEvent_(response.event_id);

    const availability = validateAvailability_(
      event.event_id,
      data.availability,
      data.not_available === true
    );

    const sheet = getSheet_('RESPONSES');
    const values = sheet.getDataRange().getValues();

    const responseIndex = values.findIndex(
      (row, index) =>
        index > 0 && row[0] === response.response_id
    );

    if (responseIndex === -1) {
      throw new Error('Response not found.');
    }

    const now = new Date();

    // Preserve the original name; update comments only.
    sheet.getRange(responseIndex + 1, 4)
      .setValue(comments);

    sheet.getRange(responseIndex + 1, 7)
      .setValue(now);

    replaceResponseAvailability_(
      response.response_id,
      availability
    );

    return {
      success: true,
      data: {
        response_id: response.response_id,
        message: 'Your availability was updated successfully.'
      }
    };

  } finally {
    lock.releaseLock();
  }
}


/**
 * Verify the organizer's secret.
 *
 * ADMIN_TOKEN must be configured in Script Properties.
 */
function authenticateAdmin_(token) {
  const suppliedToken = requireString_(
    token,
    'Admin token',
    256
  );

  const configuredToken = getProperty_('ADMIN_TOKEN');

  if (
    hashToken_(suppliedToken) !== hashToken_(configuredToken)
  ) {
    throw new Error('Organizer authentication failed.');
  }

  return true;
}


function calculateOverlapSegments_(participants, totalResponseCount) {
  const boundaries = new Set();

  participants.forEach(person => {
    person.ranges.forEach(range => {
      boundaries.add(range.start);
      boundaries.add(range.end);
    });
  });

  const sortedTimes = [...boundaries].sort();

  const segments = [];

  for (let i = 0; i < sortedTimes.length - 1; i++) {
    const start = sortedTimes[i];
    const end = sortedTimes[i + 1];

    const availablePeople = participants.filter(person =>
      person.ranges.some(range =>
        range.start <= start && range.end >= end
      )
    );

    if (!availablePeople.length) continue;

    const participantIds = availablePeople
      .map(person => person.response_id)
      .sort();

    const previous = segments[segments.length - 1];

    // Merge adjacent intervals when the same people are available.
    if (
      previous &&
      previous.end === start &&
      JSON.stringify(previous.participant_ids) ===
        JSON.stringify(participantIds)
    ) {
      previous.end = end;
      continue;
    }

    segments.push({
      start,
      end,
      available_count: availablePeople.length,
      participant_ids: participantIds,
      participants: availablePeople.map(person => ({
        response_id: person.response_id,
        name: person.name
      })),
      everyone_available:
        totalResponseCount > 0 &&
        availablePeople.length === totalResponseCount
    });
  }

  return segments;
}

/**
 * Build the organizer availability summary.
 */

function getAdminSummary_(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Organizer request data is required.');
  }

  authenticateAdmin_(data.admin_token);

  const eventId = requireString_(
    data.event_id,
    'Event ID',
    100
  );

  const events = getSheetRecords_('EVENTS');

  const event = events.find(
    item => item.event_id === eventId
  );

  if (!event) {
    throw new Error('Event not found.');
  }

  const options = getSheetRecords_('TIME_OPTIONS')
    .filter(option => option.event_id === eventId);

  const responses = getSheetRecords_('RESPONSES')
    .filter(response => response.event_id === eventId);

  const responseMap = {};

  responses.forEach(response => {
    responseMap[response.response_id] = response;
  });

  const availability = getSheetRecords_('AVAILABILITY');

  const summary = options.map(option => {
    const participants = {};

    availability
      .filter(item => item.option_id === option.option_id)
      .forEach(item => {
        const response = responseMap[item.response_id];

        if (!response) return;

        if (!participants[response.response_id]) {
          participants[response.response_id] = {
            response_id: response.response_id,
            name: response.name,
            ranges: []
          };
        }

        participants[response.response_id].ranges.push({
          start: item.available_start,
          end: item.available_end
        });
      });

    const participantList = Object.values(participants);

    const overlapSegments = calculateOverlapSegments_(
      participantList,
      responses.length
    );

    const maxAvailableCount = overlapSegments.length
      ? Math.max(
          ...overlapSegments.map(segment => segment.available_count)
        )
      : 0;

    const bestWindows = overlapSegments.filter(
      segment => segment.available_count === maxAvailableCount
    );

    return {
      option_id: option.option_id,
      event_date: formatEventDate_(option.event_date),
      label: option.label || '',

      available_count: participantList.length,
      response_count: responses.length,

      max_available_count: maxAvailableCount,

      everyone_available:
        responses.length > 0 &&
        maxAvailableCount === responses.length,

      best_windows: bestWindows,
      overlap_segments: overlapSegments,

      participants: participantList
    };
  });

  summary.sort((a, b) => {
    const dateComparison = a.event_date.localeCompare(b.event_date);

    if (dateComparison !== 0) return dateComparison;

    return b.max_available_count - a.max_available_count;
  });

  return {
    success: true,
    data: {
      event: {
        event_id: event.event_id,
        title: event.title,
        status: event.status,
        timezone: event.timezone
      },

      response_count: responses.length,

      options: summary
    }
  };
}


function testAvailabilityValidation() {
  const options = getSheetRecords_('TIME_OPTIONS');

  if (options.length === 0) {
    throw new Error('Add a candidate date before testing.');
  }

  const result = validateAvailability_(
    'birthday-2026',
    [
      {
        option_id: options[0].option_id,
        available_start: '13:00',
        available_end: '17:00'
      },
      {
        option_id: options[0].option_id,
        available_start: '18:00',
        available_end: '21:00'
      }
    ]
  );

  Logger.log(JSON.stringify(result));

  return result;
}

function testSubmitResponse() {
  const options = getSheetRecords_('TIME_OPTIONS');
  if (!options.length) {
    throw new Error('Add a candidate date before testing.');
  }

  const optionId = options[0].option_id;

  const result = submitResponse_({
    event_id: 'birthday-2026',
    name: 'Test Participant',
    comments: 'Testing the submission flow!',
    availability: [
      {
        option_id: optionId,
        available_start: '13:00',
        available_end: '17:00'
      },
      {
        option_id: optionId,
        available_start: '18:00',
        available_end: '21:00'
      }
    ]
  });

  Logger.log(JSON.stringify(result));
}

function testGetResponseForEditing() {
  const result = getResponseForEditing_({
    response_id: 'resp_052eb9c2691c47688ddd6bec34aa023c',
    edit_token: '555fa947c2cf4f38a45c9939c8a8be8368fad1cbb498489f8d5e4ce1d7c239d8'
  });

  Logger.log(JSON.stringify(result));
}

function testUpdateResponse() {
  const result = updateResponse_({
    response_id: 'resp_052eb9c2691c47688ddd6bec34aa023c',
    edit_token: '555fa947c2cf4f38a45c9939c8a8be8368fad1cbb498489f8d5e4ce1d7c239d8',
    name: 'Test Participant Updated',
    comments: 'Updated my availability!',
    availability: [
      {
        option_id: 'opt_efadb6639c6c43868554f715b3ddb9d8',
        available_start: '14:00',
        available_end: '18:00'
      }
    ]
  });

  Logger.log(JSON.stringify(result));
}

function testAdminSummary() {
  const result = getAdminSummary_({
    event_id: 'birthday-2026',
    admin_token: getProperty_('ADMIN_TOKEN')
  });

  Logger.log(JSON.stringify(result));
}

function clearBirthdayTestData() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const responseSheet = getSheet_('RESPONSES');
    const availabilitySheet = getSheet_('AVAILABILITY');
    const optionsSheet = getSheet_('TIME_OPTIONS');

    // Clear test availability.
    if (availabilitySheet.getLastRow() > 1) {
      availabilitySheet
        .getRange(2, 1, availabilitySheet.getLastRow() - 1,
          availabilitySheet.getLastColumn())
        .clearContent();
    }

    // Clear test responses.
    if (responseSheet.getLastRow() > 1) {
      responseSheet
        .getRange(2, 1, responseSheet.getLastRow() - 1,
          responseSheet.getLastColumn())
        .clearContent();
    }

    // Clear the temporary candidate date.
    if (optionsSheet.getLastRow() > 1) {
      optionsSheet
        .getRange(2, 1, optionsSheet.getLastRow() - 1,
          optionsSheet.getLastColumn())
        .clearContent();
    }

    Logger.log('Test responses, availability, and dates cleared.');
  } finally {
    lock.releaseLock();
  }
}
