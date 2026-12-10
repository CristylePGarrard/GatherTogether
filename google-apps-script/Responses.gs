/**
 * GatherTogether Input Validation and Utilities
 */


/**
 * Validate a required string.
 */
function requireString_(value, fieldName, maxLength) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${fieldName} is required.`);
  }

  const cleaned = value.trim();

  if (maxLength && cleaned.length > maxLength) {
    throw new Error(
      `${fieldName} cannot exceed ${maxLength} characters.`
    );
  }

  return cleaned;
}


/**
 * Validate an optional string.
 */
function optionalString_(value, fieldName, maxLength) {
  if (value === undefined || value === null || value === '') {
    return '';
  }

  return requireString_(value, fieldName, maxLength);
}


/**
 * Validate an event status.
 */
function validateEventStatus_(status) {
  const allowedStatuses = ['open', 'closed', 'draft'];

  if (!allowedStatuses.includes(status)) {
    throw new Error(
      `Invalid event status. Allowed values: ${allowedStatuses.join(', ')}`
    );
  }

  return status;
}


/**
 * Validate an ISO calendar date (YYYY-MM-DD).
 *
 * This avoids JavaScript silently accepting invalid dates.
 */
function validateDate_(value) {
  const dateString = requireString_(
    value,
    'Event date',
    10
  );

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    throw new Error('Event date must use YYYY-MM-DD format.');
  }

  const parts = dateString.split('-').map(Number);

  const year = parts[0];
  const month = parts[1];
  const day = parts[2];

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error('Please provide a valid calendar date.');
  }

  return dateString;
}


/**
 * Validate a time in 24-hour HH:mm format.
 */
function validateTime_(value, fieldName) {
  const time = requireString_(value, fieldName, 5);

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new Error(`${fieldName} must use HH:mm format.`);
  }

  return time;
}


/**
 * Generate a unique ID.
 */
function generateId_(prefix) {
  return `${prefix}_${Utilities.getUuid().replace(/-/g, '')}`;
}


/**
 * Normalize a time range.
 */
function validateTimeRange_(start, end) {
  const startTime = validateTime_(start, 'Start time');

  // 24:00 is allowed only as an end time.
  const endTime = end === '24:00'
    ? '24:00'
    : validateTime_(end, 'End time');

  const startMinutes = timeToMinutes_(startTime);
  const endMinutes = timeToMinutes_(endTime);

  if (endMinutes <= startMinutes) {
    throw new Error(
      'End time must be later than start time.'
    );
  }

  return {
    start: startTime,
    end: endTime
  };
}

function timeToMinutes_(time) {
  if (time === '24:00') {
    return 1440;
  }

  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/**
 * Convert a sheet row into an object using headers.
 */
function rowToObject_(headers, row) {
  const result = {};

  headers.forEach((header, index) => {
    let value = row[index];

    // Convert Google Sheets time values into HH:mm strings.
    if (
      (header === 'available_start' || header === 'available_end') &&
      value instanceof Date
    ) {
      value = Utilities.formatDate(
        value,
        Session.getScriptTimeZone(),
        'HH:mm'
      );
    }

    result[header] = value;
  });

  return result;
}


/**
 * Retrieve all records from a sheet as objects.
 */
function getSheetRecords_(sheetKey) {
  const sheet = getSheet_(sheetKey);
  const values = sheet.getDataRange().getValues();

  if (values.length < 2) {
    return [];
  }

  const headers = values[0].map(String);

  return values.slice(1)
    .filter(row => row.some(value => value !== ''))
    .map(row => rowToObject_(headers, row));
}

function timeToMinutes_(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function effectiveEndMinutes_(start, end) {
  const startMinutes = timeToMinutes_(start);
  let endMinutes = timeToMinutes_(end);

  // Midnight as an end time means the end of this calendar day.
  if (endMinutes === 0 && startMinutes > 0) {
    endMinutes = 1440;
  }

  return endMinutes;
}
