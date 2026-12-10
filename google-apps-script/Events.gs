/**
 * GatherTogether Event Management
 *
 * Handles event creation, retrieval, and candidate dates.
 */


/**
 * Create a new event.
 *
 * Expected input:
 * {
 *   event_id: "birthday-2026",
 *   title: "Birthday Hangout",
 *   description: "Let's find a time to celebrate!",
 *   public_results_enabled: null,
 *   timezone: "America/Denver",
 *   status: "open"
 * }
 */
function createEvent_(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Event data is required.');
  }

  const eventId = requireString_(
    data.event_id,
    'Event ID',
    100
  );

  const title = requireString_(
    data.title,
    'Event title',
    200
  );

  const description = optionalString_(
    data.description,
    'Event description',
    1000
  );

  const timezone = optionalString_(
    data.timezone,
    'Timezone',
    100
  ) || getDefaultTimezone_();

  const status = validateEventStatus_(
    data.status || 'draft'
  );

  const sheet = getSheet_('EVENTS');
  const lock = LockService.getScriptLock();

  lock.waitLock(10000);

  try {
    const existingEvents = getSheetRecords_('EVENTS');

    const duplicate = existingEvents.some(
      event => event.event_id === eventId
    );

    if (duplicate) {
      throw new Error('An event with this ID already exists.');
    }

    const now = new Date();

    sheet.appendRow([
      eventId,
      title,
      description,
      timezone,
      status,
      now,
      now
    ]);

    return {
      success: true,
      data: {
        event_id: eventId,
        title: title,
        description: description,
        timezone: timezone,
        status: status,
        created_at: now.toISOString()
      }
    };

  } finally {
    lock.releaseLock();
  }
}


/**
 * Retrieve a public event and its candidate dates.
 *
 * No private response or organizer information
 * is returned by this function.
 */

function getEventPublic_(eventId) {
  const id = requireString_(
    eventId,
    'Event ID',
    100
  );

  const events = getSheetRecords_('EVENTS');

  const event = events.find(
    item => item.event_id === id
  );

  if (!event) {
    throw new Error('Event not found.');
  }

  const options = getSheetRecords_('TIME_OPTIONS')
    .filter(option => option.event_id === id)
    .map(option => ({
      option_id: option.option_id,
      event_date: formatEventDate_(option.event_date),
      label: option.label || ''
    }));

  return {
    success: true,
    data: {
      event_id: event.event_id,
      title: event.title,
      description: event.description,
      timezone: event.timezone,
      status: event.status,

      public_results_enabled:
        event.public_results_enabled === true ||
        String(event.public_results_enabled).toLowerCase() === 'true',

      options: options
    }
  };
}


/**
 * Test the public event lookup.
 *
 * Verifies that the event can be found and that
 * public_results_enabled is returned as a boolean.
 */
function testGetEventPublic() {
  const eventId = 'birthday-2026';

  const result = getEventPublic_(eventId);

  Logger.log(
    JSON.stringify(result, null, 2)
  );

  // Verify the response structure.
  if (!result.success || !result.data) {
    throw new Error('Public event lookup failed.');
  }

  if (result.data.event_id !== eventId) {
    throw new Error('The returned event ID does not match.');
  }

  if (typeof result.data.public_results_enabled !== 'boolean') {
    throw new Error('public_results_enabled must be a boolean.');
  }

  Logger.log('PASS: Public event lookup succeeded.');
  Logger.log(
    'PASS: public_results_enabled = ' +
    result.data.public_results_enabled
  );

  return result;
}

/**
 * Add a candidate date to an event.
 *
 * Expected input:
 * {
 *   event_id: "birthday-2026",
 *   event_date: "2026-12-19",
 *   label: "Saturday afternoon"
 * }
 */
function addTimeOption_(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Time option data is required.');
  }

  const eventId = requireString_(
    data.event_id,
    'Event ID',
    100
  );

  const eventDate = validateDate_(data.event_date);

  const label = optionalString_(
    data.label,
    'Option label',
    100
  );

  const events = getSheetRecords_('EVENTS');

  const event = events.find(
    item => item.event_id === eventId
  );

  if (!event) {
    throw new Error('Event not found.');
  }

  if (event.status !== 'open' && event.status !== 'draft') {
    throw new Error('Cannot add dates to a closed event.');
  }

  const sheet = getSheet_('TIME_OPTIONS');
  const lock = LockService.getScriptLock();

  lock.waitLock(10000);

  try {
    const existingOptions = getSheetRecords_('TIME_OPTIONS');

    const duplicate = existingOptions.some(option =>
      option.event_id === eventId &&
      formatEventDate_(option.event_date) === eventDate
    );

    if (duplicate) {
      throw new Error(
        'This date is already an option for the event.'
      );
    }

    const optionId = generateId_('opt');
    const now = new Date();

    sheet.appendRow([
      optionId,
      eventId,
      eventDate,
      label,
      now
    ]);

    return {
      success: true,
      data: {
        option_id: optionId,
        event_id: eventId,
        event_date: eventDate,
        label: label
      }
    };

  } finally {
    lock.releaseLock();
  }
}

/**
 * Format a spreadsheet date consistently as YYYY-MM-DD.
 */
function formatEventDate_(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(
      value,
      'UTC',
      'yyyy-MM-dd'
    );
  }

  return validateDate_(String(value));
}

/**
 * Convenience function for creating the first
 * birthday event from the Apps Script editor.
 *
 * Run manually once after configuring the project.
 */
function seedBirthdayEvent() {
  return createEvent_({
    event_id: 'birthday-2026',
    title: 'Birthday Hangout',
    description: "Let's find a time that works for everyone!",
    timezone: 'America/Denver',
    status: 'open'
  });
}

function testAddBirthdayDate() {
  return addTimeOption_({
    event_id: 'birthday-2026',
    event_date: '2026-12-21',
    label: 'Monday'
  });
}
