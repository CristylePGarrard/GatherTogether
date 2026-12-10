
/* =========================================
   GatherTogether — Date & Availability UI
   ========================================= */

// =========================================
// Event data
// =========================================

const EVENT_ID =
  new URLSearchParams(window.location.search).get('event_id')
  || 'birthday-2026';

let eventData = null;
let eventDateOptions = [];

// Private response-edit information from the URL.
const urlParams = new URLSearchParams(window.location.search);
const RESPONSE_ID = urlParams.get('response_id');
const EDIT_TOKEN = urlParams.get('edit_token');

const isEditMode = Boolean(RESPONSE_ID && EDIT_TOKEN);

// Selected dates and their individual time ranges.
const selectedDates = new Set();
const availabilityByOption = new Map();
let expandedDate = null;
let customDateOptions = [];


const MAX_RANGES_PER_DATE = 10;

let nextRangeId = 1;


// =========================================
// Initialize
// =========================================

document.addEventListener('DOMContentLoaded', () => {
  loadEvent();

  const notAvailableCheckbox =
    document.getElementById('not-available');

  notAvailableCheckbox.addEventListener(
    'change',
    handleNotAvailableChange
  );

  const form = document.getElementById('availability-form');

  form.addEventListener('submit', handleAvailabilitySubmit);
});

async function loadEvent() {
  const container = document.getElementById('date-options');

  try {
    container.textContent = 'Loading available dates...';

    eventData = await apiGet('event.get', {
      event_id: EVENT_ID
    });

    // Store the dates returned by Google Sheets.
    eventDateOptions = eventData.options || [];

    // Update the event information on the page.
    const title = document.getElementById('event-title');
    const description = document.getElementById('event-description');

    if (title) {
      title.textContent = eventData.title;
    }

    if (description) {
      description.textContent = eventData.description || '';
    }

    // Render the dates returned by the API.
    renderDateOptions();
    await loadPublicResults();

    // If this is a private edit link, load the saved response.
    if (isEditMode) {
      await loadExistingResponse();
    } else if (RESPONSE_ID || EDIT_TOKEN) {
      throw new Error('This edit link is incomplete. Please use your original link.');
    }

  } catch (error) {
    console.error('Could not load event:', error);

    container.textContent =
      'Oops! We could not load the event dates. Please refresh and try again.';
  }
}


async function loadExistingResponse() {
  try {
    setSubmissionStatus('Loading your saved response...');

    const response = await apiPost('response.get', {
      response_id: RESPONSE_ID,
      edit_token: EDIT_TOKEN
    });

    // Restore the original name.
    const nameInput = document.getElementById('guest-name');
    nameInput.value = response.name || '';
    nameInput.readOnly = true;

    // Restore comments.
    document.getElementById('guest-comments').value =
      response.comments || '';

    // Restore the unavailable checkbox.
    const notAvailableCheckbox =
      document.getElementById('not-available');

    notAvailableCheckbox.checked =
      response.availability.length === 0;

    // Restore all previously selected dates and time ranges.
    const groupedAvailability = new Map();

    response.availability.forEach(item => {
      if (!groupedAvailability.has(item.option_id)) {
        groupedAvailability.set(item.option_id, []);
      }

      groupedAvailability.get(item.option_id).push({
        id: nextRangeId++,
        start: item.available_start,
        end: item.available_end
      });
    });

    groupedAvailability.forEach((ranges, optionId) => {
      selectedDates.add(optionId);
      availabilityByOption.set(optionId, ranges);
    });

    // Expand the first previously selected date.
    expandedDate = groupedAvailability.size
      ? groupedAvailability.keys().next().value
      : null;

    renderDateOptions();

    // Update the page to make it clear this is an edit.
    document.getElementById('availability-heading').textContent =
      'Update your availability';

    document.getElementById('submit-button').textContent =
      'Save my changes';

    setSubmissionStatus('');

  } catch (error) {
    console.error('Could not load saved response:', error);

    setSubmissionStatus(
      'We could not load your saved response. Please check that you are using your original edit link.',
      'error'
    );

    document.getElementById('submit-button').disabled = true;
  }
}

function handleNotAvailableChange() {
  const checkbox = document.getElementById('not-available');

  if (checkbox.checked) {
    // Clear any previously selected dates and times.
    selectedDates.clear();
    availabilityByOption.clear();
    expandedDate = null;
  }

  clearValidationErrors();
  renderDateOptions();
}

// =========================================
// Date formatting
// =========================================

function formatEventDate(dateString) {
  // Use noon UTC to avoid date shifting across time zones.
  const date = new Date(`${dateString}T12:00:00Z`);

  return {
    weekday: new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      timeZone: 'UTC'
    }).format(date),

    month: new Intl.DateTimeFormat('en-US', {
      month: 'short',
      timeZone: 'UTC'
    }).format(date),

    day: new Intl.DateTimeFormat('en-US', {
      day: 'numeric',
      timeZone: 'UTC'
    }).format(date)
  };
}


// =========================================
// Render candidate date buttons
// =========================================


function renderDateOptions() {
  const container = document.getElementById('date-options');
  container.replaceChildren();

  const allDateOptions = [
    ...eventDateOptions,
    ...customDateOptions
  ].sort((a, b) => {
    return a.event_date.localeCompare(b.event_date);
  });

  const isNotAvailable =
    document.getElementById('not-available').checked;

  container.classList.toggle(
    'not-available-selected',
    isNotAvailable
  );

  allDateOptions.forEach(option => {
    const date = formatEventDate(option.event_date);
    const isSelected = selectedDates.has(option.option_id);
    const isExpanded = expandedDate === option.option_id;

    const wrapper = document.createElement('div');
    wrapper.dataset.optionId = option.option_id;
    wrapper.className = `date-option-wrapper${isSelected ? ' selected' : ''}`;

    const button = document.createElement('button');
    button.type = 'button';
    button.disabled = isNotAvailable;
    button.className = `date-option${isSelected ? ' selected' : ''}`;
    button.setAttribute('aria-pressed', String(isSelected));
    button.setAttribute('aria-expanded', String(isExpanded));

    const weekday = document.createElement('span');
    weekday.className = 'date-option-weekday';
    weekday.textContent = date.weekday;

    const day = document.createElement('span');
    day.className = 'date-option-day';
    day.textContent = date.day;

    const month = document.createElement('span');
    month.className = 'date-option-month';
    month.textContent = date.month;

    const check = document.createElement('span');
    check.className = 'date-option-check';
    check.textContent = isSelected ? '✓' : '+';

    button.append(weekday, day, month, check);

    button.addEventListener('click', () => {
      if (!selectedDates.has(option.option_id)) {
        selectedDates.add(option.option_id);
        availabilityByOption.set(option.option_id, [createTimeRange()]);
        expandedDate = option.option_id;
      } else if (expandedDate === option.option_id) {
        expandedDate = null;
      } else {
        expandedDate = option.option_id;
      }

      renderDateOptions();
    });

    wrapper.appendChild(button);

    if (isExpanded) {
      wrapper.appendChild(createInlineAvailabilityPanel(option));
    }

    container.appendChild(wrapper);
  });

  // Add this button once, below all date options.
  const addDateButton = document.createElement('button');
  addDateButton.disabled = isNotAvailable;
  addDateButton.type = 'button';
  addDateButton.className = 'add-date-button';
  addDateButton.textContent = '＋ Add another date';

  addDateButton.addEventListener('click', addCustomDate);

  container.appendChild(addDateButton);
}

function addCustomDate() {
  const dateInput = document.createElement('input');
  dateInput.type = 'date';
  dateInput.min = new Date().toISOString().split('T')[0];

  dateInput.addEventListener('change', () => {
    const selectedDate = dateInput.value;

    if (!selectedDate) return;

    const allDateOptions = [
      ...eventDateOptions,
      ...customDateOptions
    ];

    const alreadyExists = allDateOptions.some(
      option => option.event_date === selectedDate
    );

    if (alreadyExists) {
      alert('That date is already on the list!');
      return;
    }

    const newOption = {
      option_id: `custom-${Date.now()}`,
      event_date: selectedDate,
      is_custom: true
    };

    customDateOptions.push(newOption);
    selectedDates.add(newOption.option_id);
    availabilityByOption.set(newOption.option_id, [createTimeRange()]);
    expandedDate = newOption.option_id;

    renderDateOptions();
  });

  dateInput.click();
}

function createInlineAvailabilityPanel(option) {
  const date = formatEventDate(option.event_date);
  const ranges = availabilityByOption.get(option.option_id) || [];

  const panel = document.createElement('div');
  panel.className = 'inline-availability-panel';

  const header = document.createElement('div');
  header.className = 'inline-panel-header';

  const title = document.createElement('div');
  title.innerHTML = `
    <strong>When are you free?</strong>
    <span>${date.weekday}, ${date.month} ${date.day}</span>
  `;

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'inline-panel-close';
  closeButton.textContent = '×';
  closeButton.setAttribute('aria-label', 'Close time selection');

  closeButton.addEventListener('click', () => {
    expandedDate = null;
    renderDateOptions();
  });

  header.append(title, closeButton);

  const rangeList = document.createElement('div');
  rangeList.className = 'time-range-list';

  ranges.forEach((range, index) => {
    rangeList.appendChild(
      createTimeRangeRow(option.option_id, range, index)
    );
  });

  const addButton = document.createElement('button');
  addButton.type = 'button';
  addButton.className = 'add-time-button';
  addButton.textContent = '+ Add another time window';
  addButton.disabled = ranges.length >= MAX_RANGES_PER_DATE;

  addButton.addEventListener('click', () => {
    addTimeRange(option.option_id);
    renderDateOptions();
  });

  const removeDate = document.createElement('button');
  removeDate.type = 'button';
  removeDate.className = 'remove-date-button';
  removeDate.textContent = 'Remove this date';

  removeDate.addEventListener('click', () => {
    selectedDates.delete(option.option_id);
    availabilityByOption.delete(option.option_id);
    expandedDate = null;
    renderDateOptions();
  });

  panel.append(header, rangeList, addButton, removeDate);

  return panel;
}


// =========================================
// Select or deselect a date
// =========================================


function toggleDate(optionId) {
  if (selectedDates.has(optionId)) {
    // Already selected: collapse or remove it.
    if (expandedDate === optionId) {
      expandedDate = null;
    } else {
      // Selecting the checkmark on a collapsed date removes it.
      selectedDates.delete(optionId);
      availabilityByOption.delete(optionId);
    }
  } else {
    // Select the date and create its first empty time window.
    selectedDates.add(optionId);

    availabilityByOption.set(optionId, [
      createTimeRange()
    ]);

    expandedDate = optionId;
  }

  renderDateOptions();
}


function createTimeRange() {
  return {
    id: nextRangeId++,
    start: '',
    end: ''
  };
}

function createAvailabilityCard(option) {
  const date = formatEventDate(option.event_date);
  const ranges = availabilityByOption.get(option.option_id) || [];

  const card = document.createElement('section');
  card.className = 'availability-date-card';

  const header = document.createElement('div');
  header.className = 'availability-date-header';

  const headingGroup = document.createElement('div');

  const heading = document.createElement('h3');
  heading.textContent = `${date.weekday}, ${date.month} ${date.day}`;

  const subtitle = document.createElement('p');
  subtitle.textContent = 'When are you available?';

  headingGroup.append(heading, subtitle);

  const count = document.createElement('span');
  count.className = 'range-count';
  count.textContent = `${ranges.length} ${ranges.length === 1 ? 'window' : 'windows'}`;

  header.append(headingGroup, count);

  const rangeList = document.createElement('div');
  rangeList.className = 'time-range-list';

  ranges.forEach((range, index) => {
    rangeList.appendChild(
      createTimeRangeRow(option.option_id, range, index)
    );
  });

  const addButton = document.createElement('button');
  addButton.type = 'button';
  addButton.className = 'add-time-button';

  const addIcon = document.createElement('span');
  addIcon.textContent = '+';

  const addText = document.createElement('span');
  addText.textContent = 'Add another time window';

  addButton.append(addIcon, addText);

  addButton.disabled = ranges.length >= MAX_RANGES_PER_DATE;

  addButton.addEventListener('click', () => {
    addTimeRange(option.option_id);
  });

  const footer = document.createElement('p');
  footer.className = 'availability-card-hint';
  footer.textContent = 'You can add up to 10 time windows for this date.';

  card.append(header, rangeList, addButton, footer);

  return card;
}


// =========================================
// Individual time range controls
// =========================================


function createTimeRangeRow(optionId, range, index) {
  const row = document.createElement('div');
  row.className = 'time-range-row';
  row.dataset.rangeId = range.id;

  const number = document.createElement('span');
  number.className = 'time-range-number';
  number.textContent = String(index + 1);

  const startGroup = createTimeInput('From', range.start, 'start');

  const separator = document.createElement('span');
  separator.className = 'time-range-separator';
  separator.textContent = 'to';

  const endGroup = createTimeInput('Until', range.end, 'end');

  const removeButton = document.createElement('button');
  removeButton.type = 'button';
  removeButton.className = 'remove-time-button';
  removeButton.textContent = '×';
  removeButton.setAttribute(
    'aria-label',
    `Remove time window ${index + 1}`
  );

  removeButton.addEventListener('click', () => {
    removeTimeRange(optionId, range.id);
    renderDateOptions();
  });

  row.append(
    number,
    startGroup,
    separator,
    endGroup,
    removeButton
  );

  return row;

  function createTimeInput(labelText, value, field) {
    const group = document.createElement('div');
    group.className = 'time-input-group';

    const label = document.createElement('span');
    label.textContent = labelText;

    const select = document.createElement('select');
    select.setAttribute('aria-label', labelText);
    select.required = true;

    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Select a time';
    select.appendChild(placeholder);

    // Regular times: midnight through 11:30 PM.
    for (let minutes = 0; minutes < 1440; minutes += 30) {
      const hours24 = Math.floor(minutes / 60);
      const mins = minutes % 60;

      const period = hours24 >= 12 ? 'PM' : 'AM';
      const hours12 = hours24 % 12 || 12;

      const storedValue =
        `${String(hours24).padStart(2, '0')}:` +
        `${String(mins).padStart(2, '0')}`;

      const displayValue =
        `${hours12}:${String(mins).padStart(2, '0')} ${period}`;

      const option = document.createElement('option');
      option.value = storedValue;
      option.textContent = displayValue;

      select.appendChild(option);
    }

    // Only the END dropdown gets a next-day midnight option.
    if (field === 'end') {
      const nextDayOption = document.createElement('option');
      nextDayOption.value = '24:00';
      nextDayOption.textContent = '12:00 AM (next day)';
      select.appendChild(nextDayOption);
    }

    if (value) {
      select.value = value;
    }

    select.addEventListener('change', () => {
      updateTimeRange(
        optionId,
        range.id,
        field,
        select.value
      );
    });

    group.append(label, select);

    return group;
  }
}


// =========================================
// Add, remove and update time ranges
// =========================================

function addTimeRange(optionId) {
  const ranges = availabilityByOption.get(optionId);

  if (!ranges || ranges.length >= MAX_RANGES_PER_DATE) {
    return;
  }

  ranges.push(createTimeRange());

}


function removeTimeRange(optionId, rangeId) {
  const ranges = availabilityByOption.get(optionId);

  if (!ranges) return;

  const updatedRanges = ranges.filter(range => range.id !== rangeId);

  availabilityByOption.set(optionId, updatedRanges);

}


function updateTimeRange(optionId, rangeId, field, value) {
  const ranges = availabilityByOption.get(optionId);

  if (!ranges) return;

  const range = ranges.find(item => item.id === rangeId);

  if (!range) return;

  range[field] = value;

  validateDateRanges(optionId);
}


// =========================================
// Validate time windows
// =========================================

function timeToMinutes(time) {
  if (time === '24:00') {
    return 1440;
  }

  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function validateDateRanges(optionId) {
  const ranges = availabilityByOption.get(optionId) || [];

  const completeRanges = ranges.filter(range =>
    range.start && range.end
  );

  const invalidRanges = new Set();

  completeRanges.forEach(range => {
    if (
      timeToMinutes(range.end) <=
      timeToMinutes(range.start)
    ) {
      invalidRanges.add(range.id);
    }
  });

  const sortedRanges = [...completeRanges].sort(
    (a, b) => timeToMinutes(a.start) - timeToMinutes(b.start)
  );

  for (let i = 0; i < sortedRanges.length - 1; i++) {
    const current = sortedRanges[i];
    const next = sortedRanges[i + 1];

    if (
      timeToMinutes(current.end) >
      timeToMinutes(next.start)
    ) {
      invalidRanges.add(current.id);
      invalidRanges.add(next.id);
    }
  }

  return {
    valid: invalidRanges.size === 0,
    invalidRangeIds: invalidRanges
  };
}

function effectiveEndMinutes(start, end) {
  const startMinutes = timeToMinutes(start);
  let endMinutes = timeToMinutes(end);

  if (endMinutes === 0 && startMinutes > 0) {
    endMinutes = 1440;
  }

  return endMinutes;
}

function setSubmissionStatus(message, type = '') {
  const status = document.getElementById('submission-status');

  status.textContent = message;
  status.className = `submission-status ${type}`;
}


function clearValidationErrors() {
  document.querySelectorAll('.has-error').forEach(element => {
    element.classList.remove('has-error');
  });

  document.querySelectorAll('[aria-invalid="true"]').forEach(element => {
    element.removeAttribute('aria-invalid');
  });
}


function highlightValidationErrors(
  nameMissing,
  dateIssues,
  dateChoiceMissing
) {
  const nameInput = document.getElementById('guest-name');
  const datesCard = document.querySelector('.dates-card');

  if (nameMissing) {
    nameInput.closest('.field-group').classList.add('has-error');
    nameInput.setAttribute('aria-invalid', 'true');
  }

  if (dateChoiceMissing || dateIssues.size > 0) {
    datesCard.classList.add('has-error');
  }

  dateIssues.forEach((invalidRangeIds, optionId) => {
    const wrapper = [...document.querySelectorAll('.date-option-wrapper')]
      .find(element => element.dataset.optionId === optionId);

    if (!wrapper) return;

    wrapper.classList.add('has-error');

    wrapper.querySelectorAll('.time-range-row').forEach(row => {
      if (
        invalidRangeIds.size === 0 ||
        invalidRangeIds.has(Number(row.dataset.rangeId))
      ) {
        row.classList.add('has-error');

        row.querySelectorAll('select').forEach(select => {
          select.setAttribute('aria-invalid', 'true');
        });
      }
    });
  });

  const firstProblem = nameMissing ? nameInput : datesCard;

  firstProblem.scrollIntoView({
    behavior: 'smooth',
    block: 'center'
  });

  if (nameMissing) {
    nameInput.focus({ preventScroll: true });
  }
}


async function handleAvailabilitySubmit(event) {
  event.preventDefault();

  const form = document.getElementById('availability-form');
  const submitButton = document.getElementById('submit-button');
  const successMessage = document.getElementById('success-message');
  const successDescription = document.getElementById('success-description');
  const editLinkContainer = document.getElementById('edit-link-container');
  const editLink = document.getElementById('edit-response-link');

  const originalButtonText = submitButton.innerHTML;

  try {
    clearValidationErrors();
    setSubmissionStatus('');

    if (!eventData) {
      throw new Error('The event has not finished loading. Please try again.');
    }

    const name = document.getElementById('guest-name').value.trim();
    const comments = document.getElementById('guest-comments').value.trim();
    const notAvailable =
      document.getElementById('not-available').checked;

    const nameMissing = !name;
    const dateChoiceMissing =
      !notAvailable && selectedDates.size === 0;

    const dateIssues = new Map();
    const errors = [];

    if (nameMissing) {
      errors.push('Please enter your name.');
    }

    if (dateChoiceMissing) {
      errors.push(
        'Please select at least one date or check the not available option.'
      );
    }

    if (notAvailable && selectedDates.size > 0) {
      errors.push(
        'Please clear your date selections or uncheck the not available option.'
      );
    }

    const allDateOptions = [
      ...eventDateOptions,
      ...customDateOptions
    ];

    const availability = [];

    if (!notAvailable) {
      for (const optionId of selectedDates) {
        const option = allDateOptions.find(
          item => item.option_id === optionId
        );

        if (!option) {
          errors.push('One of your selected dates could not be found.');
          continue;
        }

        if (option.is_custom) {
          errors.push(
            'Custom dates are not available for submission yet. ' +
            'Please choose one of the listed event dates.'
          );

          dateIssues.set(optionId, new Set());
          continue;
        }

        const ranges = availabilityByOption.get(optionId) || [];
        const invalidRangeIds = new Set();

        if (ranges.length === 0) {
          errors.push(
            'Please add at least one time window for each selected date.'
          );

          dateIssues.set(optionId, invalidRangeIds);
          continue;
        }

        const validation = validateDateRanges(optionId);

        validation.invalidRangeIds.forEach(id => {
          invalidRangeIds.add(id);
        });

        ranges.forEach(range => {
          if (!range.start || !range.end) {
            invalidRangeIds.add(range.id);
          }
        });

        if (invalidRangeIds.size > 0) {
          errors.push(
            'Please complete or correct the highlighted time windows.'
          );

          dateIssues.set(optionId, invalidRangeIds);
          continue;
        }

        for (const range of ranges) {
          availability.push({
            option_id: optionId,
            available_start: range.start,
            available_end: range.end
          });
        }
      }
    }

    if (errors.length > 0) {
      if (dateIssues.size > 0) {
        expandedDate = dateIssues.keys().next().value;
        renderDateOptions();
      }

      if (nameMissing || dateChoiceMissing || dateIssues.size > 0) {
        highlightValidationErrors(nameMissing, dateIssues);
      }

      setSubmissionStatus([...new Set(errors)].join(' '), 'error');
      return;
    }

    const payload = {
      event_id: EVENT_ID,
      name,
      comments,
      not_available: notAvailable,
      availability
    };

    submitButton.disabled = true;
    submitButton.textContent = 'Sending your availability...';

    let result;

    if (isEditMode) {
      result = await apiPost('response.update', {
        ...payload,
        response_id: RESPONSE_ID,
        edit_token: EDIT_TOKEN
      });
    } else {
      result = await apiPost('response.submit', payload);
    }

    const privateEditUrl = new URL(window.location.href);

    if (!isEditMode) {
      privateEditUrl.searchParams.set('event_id', EVENT_ID);
      privateEditUrl.searchParams.set('response_id', result.response_id);
      privateEditUrl.searchParams.set('edit_token', result.edit_token);
    }

    successDescription.textContent =
      result.message ||
      (isEditMode
        ? 'Your availability was updated successfully!'
        : 'Your availability was submitted successfully!');

    editLink.href = privateEditUrl.toString();
    editLinkContainer.hidden = false;

    form.closest('.form-section').hidden = true;
    successMessage.hidden = false;
    await loadPublicResults();

    successMessage.scrollIntoView({
      behavior: 'smooth',
      block: 'center'
    });

  } catch (error) {
    console.error('Submission failed:', error);
    setSubmissionStatus(error.message, 'error');

  } finally {
    submitButton.disabled = false;
    submitButton.innerHTML = originalButtonText;
  }
}


/**
 * Load anonymous public availability results.
 */
async function loadPublicResults() {
  const section = document.getElementById('public-results-section');
  const loading = document.getElementById('public-results-loading');
  const content = document.getElementById('public-results-content');
  const errorMessage = document.getElementById('public-results-error');

  if (!section || !eventData) return;

  // Public results remain hidden unless the organizer enables sharing.
  if (eventData.public_results_enabled !== true) {
    section.hidden = true;
    return;
  }

  section.hidden = false;
  loading.hidden = false;
  content.hidden = true;
  errorMessage.hidden = true;

  try {
    const results = await apiGet('results.public', {
      event_id: EVENT_ID
    });

    renderPublicResults(results);

    loading.hidden = true;
    content.hidden = false;

  } catch (error) {
    console.error('Could not load public results:', error);

    loading.hidden = true;
    errorMessage.textContent =
      'We could not load the latest availability results. Please refresh the page.';
    errorMessage.hidden = false;
  }
}


/**
 * Render the public results dashboard.
 */
function renderPublicResults(data) {
  const options = data.options || [];
  const responseCount = data.response_count || 0;

  document.getElementById('public-response-count').textContent =
    responseCount;

  document.getElementById('public-date-count').textContent =
    options.length;

  renderDateComparison(options, responseCount);
  renderAvailabilityHeatmap(options, responseCount);
  renderBestTimeWindows(options);
}


/**
 * Render a comparison of available people per date.
 */
function renderDateComparison(options, responseCount) {
  const container = document.getElementById('date-comparison-chart');
  container.replaceChildren();

  if (!options.length) {
    container.textContent = 'No availability has been submitted yet.';
    return;
  }

  options.forEach(option => {
    const row = document.createElement('div');
    row.className = 'date-comparison-row';

    const label = document.createElement('span');
    label.className = 'date-comparison-label';
    label.textContent = option.label || option.event_date;

    const barTrack = document.createElement('div');
    barTrack.className = 'date-comparison-track';

    const bar = document.createElement('div');
    bar.className = 'date-comparison-bar';

    const count = option.available_count || 0;
    const percentage = responseCount > 0
      ? (count / responseCount) * 100
      : 0;

    bar.style.width = `${percentage}%`;

    barTrack.appendChild(bar);

    const value = document.createElement('span');
    value.className = 'date-comparison-value';
    value.textContent = `${count} / ${responseCount}`;

    row.append(label, barTrack, value);
    container.appendChild(row);
  });
}

/**
 * Render a 30-minute availability heatmap.
 * Dates are columns; times are rows.
 */
function renderAvailabilityHeatmap(options, responseCount) {
  const container = document.getElementById('availability-heatmap');
  container.replaceChildren();

  if (!options.length) {
    container.textContent = 'Availability will appear here as people respond.';
    return;
  }

  const maxAvailability = Math.max(
    1,
    ...options.flatMap(option =>
      (option.slots || []).map(slot =>
        Number(slot.available_count) || 0
      )
    )
  );

  const wrapper = document.createElement('div');
  wrapper.className = 'heatmap-scroll';

  const table = document.createElement('table');
  table.className = 'availability-heatmap-table';

  // Header: dates across the top.
  const header = document.createElement('thead');
  const headerRow = document.createElement('tr');

  const timeHeading = document.createElement('th');
  timeHeading.textContent = 'Time';
  headerRow.appendChild(timeHeading);

  options.forEach(option => {
    const heading = document.createElement('th');
    heading.textContent = option.label || option.event_date;
    headerRow.appendChild(heading);
  });

  header.appendChild(headerRow);
  table.appendChild(header);

  // Body: one row for each 30-minute time slot.
  const body = document.createElement('tbody');

  const colors = {
    0: '#f1edf5',
    1: '#fbcfe8',
    2: '#f472b6',
    3: '#d8b4fe',
    4: '#a855f7',
    5: '#6b21a8'
  };

  for (let slotIndex = 0; slotIndex < 48; slotIndex++) {
    const row = document.createElement('tr');

    const hour = Math.floor(slotIndex / 2);
    const minute = slotIndex % 2 === 0 ? '00' : '30';
    const time = `${String(hour).padStart(2, '0')}:${minute}`;

    const timeCell = document.createElement('th');
    timeCell.scope = 'row';
    timeCell.textContent = formatPublicTime(time);
    row.appendChild(timeCell);

    options.forEach(option => {
      const slot = (option.slots || [])[slotIndex];
      const count = slot ? Number(slot.available_count) || 0 : 0;

      // Assign colors using actual participant counts.
      let colorLevel = 0;

      if (count === 1) {
        colorLevel = 1;
      } else if (count > 1) {
        const intensity = count / maxAvailability;

        if (intensity <= 0.25) colorLevel = 2;
        else if (intensity <= 0.50) colorLevel = 3;
        else if (intensity <= 0.75) colorLevel = 4;
        else colorLevel = 5;
      }

      const cell = document.createElement('td');
      cell.className = `heatmap-cell heatmap-level-${colorLevel}`;
      cell.style.backgroundColor = colors[colorLevel];

      cell.title = `${option.label || option.event_date}, ${formatPublicTime(time)}: ${count} available`;

      cell.setAttribute(
        'aria-label',
        `${option.label || option.event_date}, ${formatPublicTime(time)}: ${count} available`
      );

      row.appendChild(cell);
    });

    body.appendChild(row);
  }

  table.appendChild(body);
  wrapper.appendChild(table);
  container.appendChild(wrapper);
}

/**
 * Render the strongest overlapping time windows.
 */
function renderBestTimeWindows(options) {
  const container = document.getElementById('best-time-windows');
  container.replaceChildren();

  const windows = [];

  options.forEach(option => {
    (option.best_windows || []).forEach(window => {
      windows.push({
        date: option.label || option.event_date,
        start: window.start,
        end: window.end,
        count: window.available_count || 0
      });
    });
  });

  windows.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.date.localeCompare(b.date);
  });

  if (!windows.length) {
    container.textContent =
      'The best times will appear here as availability comes in.';
    return;
  }

  windows.slice(0, 10).forEach(window => {
    const item = document.createElement('div');
    item.className = 'best-time-item';

    const date = document.createElement('strong');
    date.textContent = window.date;

    const time = document.createElement('span');
    time.textContent =
      `${formatPublicTime(window.start)} – ${formatPublicTime(window.end)}`;

    const count = document.createElement('span');
    count.textContent = `${window.count} available`;

    item.append(date, time, count);
    container.appendChild(item);
  });
}


/**
 * Format a 24-hour time for display.
 */
function formatPublicTime(time) {
  if (!time) return '';

  const [hours, minutes] = time.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHour = hours % 12 || 12;

  return `${displayHour}:${String(minutes).padStart(2, '0')} ${period}`;
}
