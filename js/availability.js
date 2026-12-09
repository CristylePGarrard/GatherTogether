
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

document.addEventListener('DOMContentLoaded', loadEvent);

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

  } catch (error) {
    console.error('Could not load event:', error);

    container.textContent =
      'Oops! We could not load the event dates. Please refresh and try again.';
  }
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
  ];

  allDateOptions.forEach(option => {
    const date = formatEventDate(option.event_date);
    const isSelected = selectedDates.has(option.option_id);
    const isExpanded = expandedDate === option.option_id;

    const wrapper = document.createElement('div');
    wrapper.className = `date-option-wrapper${isSelected ? ' selected' : ''}`;

    const button = document.createElement('button');
    button.type = 'button';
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

  const number = document.createElement('span');
  number.className = 'time-range-number';
  number.textContent = String(index + 1);

  const startGroup = createTimeInput(
    'From',
    range.start,
    'start'
  );

  const separator = document.createElement('span');
  separator.className = 'time-range-separator';
  separator.textContent = 'to';

  const endGroup = createTimeInput(
    'Until',
    range.end,
    'end'
  );

  const removeButton = document.createElement('button');
  removeButton.type = 'button';
  removeButton.className = 'remove-time-button';
  removeButton.textContent = '×';
  removeButton.setAttribute('aria-label', `Remove time window ${index + 1}`);

  removeButton.addEventListener('click', () => {
    removeTimeRange(optionId, range.id);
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
    const group = document.createElement('label');
    group.className = 'time-input-group';

    const label = document.createElement('span');
    label.textContent = labelText;

    const input = document.createElement('input');
    input.type = 'time';
    input.value = value;
    input.required = true;

    input.addEventListener('input', () => {
      updateTimeRange(optionId, range.id, field, input.value);
    });

    group.append(label, input);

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

function validateDateRanges(optionId) {
  const ranges = availabilityByOption.get(optionId) || [];

  const completeRanges = ranges.filter(range =>
    range.start && range.end
  );

  const invalidRanges = new Set();

  completeRanges.forEach(range => {
    if (range.start >= range.end) {
      invalidRanges.add(range.id);
    }
  });

  const sortedRanges = [...completeRanges]
    .sort((a, b) => a.start.localeCompare(b.start));

  for (let i = 0; i < sortedRanges.length - 1; i++) {
    const current = sortedRanges[i];
    const next = sortedRanges[i + 1];

    if (current.end > next.start) {
      invalidRanges.add(current.id);
      invalidRanges.add(next.id);
    }
  }

  return {
    valid: invalidRanges.size === 0,
    invalidRangeIds: invalidRanges
  };
}
