/**
 * GatherTogether Organizer Dashboard
 */

const EVENT_ID =
  new URLSearchParams(window.location.search)
    .get('event_id') || 'birthday-2026';

let adminToken = null;
let currentEvent = null;
let currentSummary = null;


// --------------------------------------------------
// DOM helpers
// --------------------------------------------------

function getElement(id) {
  return document.getElementById(id);
}

function showMessage(elementId, message, type = '') {
  const element = getElement(elementId);

  element.textContent = message;
  element.className = `message ${type}`.trim();
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);

  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;

  return element;
}



// --------------------------------------------------
// Welcome and account navigation
// --------------------------------------------------

function showScreen(screenId) {
  const screens = [
    'welcome-section',
    'signup-section',
    'signin-section',
    'dashboard-section'
  ];

  screens.forEach(id => {
    getElement(id).hidden = id !== screenId;
  });
}

getElement('show-signup-button').addEventListener('click', () => {
  showScreen('signup-section');
});

getElement('show-login-button').addEventListener('click', () => {
  showScreen('signin-section');
});

getElement('signup-back-button').addEventListener('click', () => {
  showScreen('welcome-section');
});

getElement('signin-back-button').addEventListener('click', () => {
  showScreen('welcome-section');
});

// --------------------------------------------------
// Existing organizer login
// --------------------------------------------------

// Real account authentication will replace the old
// shared organizer-token login when the new backend
// is ready. The existing dashboard remains preserved.


// --------------------------------------------------
// Dashboard loading
// --------------------------------------------------

async function loadDashboard() {
  // The admin summary requires organizer authentication.
  currentSummary = await apiPost('admin.summary', {
    event_id: EVENT_ID,
    admin_token: adminToken
  });

  // This public event lookup includes the current sharing setting.
  currentEvent = await apiGet('event.get', {
    event_id: EVENT_ID
  });

  renderDashboard();
}


function renderDashboard() {
  const summary = currentSummary;
  const event = currentEvent;

  getElement('event-title').textContent =
    event.title || 'Your event';

  getElement('event-description').textContent =
    event.description || '';

  getElement('response-count').textContent =
    summary.response_count ?? 0;

  getElement('date-count').textContent =
    summary.options?.length ?? 0;

  getElement('event-status').textContent =
    event.status || 'Unknown';

  renderSharingSetting();
  renderDateSummaries();
}


// --------------------------------------------------
// Public results setting
// --------------------------------------------------

function renderSharingSetting() {
  const enabled = currentEvent.public_results_enabled === true;

  getElement('public-results-toggle').checked = enabled;

  updateSharingStatus(enabled);
}


function updateSharingStatus(enabled) {
  const status = getElement('sharing-status');

  status.textContent = enabled ? 'Visible to guests' : 'Private';
  status.className = enabled
    ? 'status-pill enabled'
    : 'status-pill disabled';
}


getElement('public-results-toggle').addEventListener(
  'change',
  async event => {
    const toggle = event.target;
    const enabled = toggle.checked;

    toggle.disabled = true;

    showMessage(
      'sharing-message',
      'Updating sharing settings...'
    );

    try {
      const result = await apiPost(
        'admin.publicResults.update',
        {
          event_id: EVENT_ID,
          admin_token: adminToken,
          enabled
        }
      );

      currentEvent.public_results_enabled =
        result.public_results_enabled;

      updateSharingStatus(result.public_results_enabled);

      showMessage(
        'sharing-message',
        result.message || 'Sharing settings updated.',
        'success'
      );

    } catch (error) {
      // Restore the previous setting if the update fails.
      toggle.checked =
        currentEvent.public_results_enabled === true;

      showMessage(
        'sharing-message',
        error.message || 'Could not update sharing settings.',
        'error'
      );

    } finally {
      toggle.disabled = false;
    }
  }
);


// --------------------------------------------------
// Availability summaries
// --------------------------------------------------

function formatDate(dateString) {
  // Use midday to avoid timezone date shifts.
  const date = new Date(`${dateString}T12:00:00`);

  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  });
}


function formatTime(timeString) {
  const [hours, minutes] = timeString.split(':').map(Number);

  if (hours === 24) return '12:00 AM (next day)';

  const date = new Date();
  date.setHours(hours, minutes, 0, 0);

  return date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit'
  });
}


function renderDateSummaries() {
  const container = getElement('date-summaries');

  container.replaceChildren();

  const options = currentSummary.options || [];

  if (!options.length) {
    container.appendChild(
      createElement(
        'p',
        'empty-message',
        'No dates have been configured for this event yet.'
      )
    );

    return;
  }

  options.forEach(option => {
    const card = createElement('article', 'date-card');

    // Date heading and response count.
    const heading = createElement('div', 'date-card-heading');

    const date = createElement(
      'h3',
      '',
      formatDate(option.event_date)
    );

    const responseLabel = createElement(
      'span',
      'date-response-count',
      `${option.available_count} available`
    );

    heading.append(date, responseLabel);

    // Date summary.
    const details = createElement('div', 'date-card-details');

    details.appendChild(
      createElement(
        'span',
        '',
        `${option.response_count} responses received`
      )
    );

    details.appendChild(
      createElement(
        'span',
        '',
        `Best overlap: ${option.max_available_count || 0} people`
      )
    );

    card.append(heading, details);

    // Strongest overlap windows.
    const bestWindows = option.best_windows || [];

    if (bestWindows.length) {
      const windowsHeading = createElement(
        'p',
        'best-window-heading',
        'Strongest overlap'
      );

      const windowsList = createElement('div', 'best-windows');

      bestWindows.forEach(window => {
        const windowLabel = createElement(
          'span',
          'best-window',
          `${formatTime(window.start)} – ${formatTime(window.end)} (${window.available_count} people)`
        );

        windowsList.appendChild(windowLabel);
      });

      card.append(windowsHeading, windowsList);

    } else {
      card.appendChild(
        createElement(
          'p',
          'no-overlap',
          'No overlapping availability yet.'
        )
      );
    }

    // Everyone available indicator.
    if (option.everyone_available) {
      card.appendChild(
        createElement(
          'p',
          'everyone-label',
          '🎉 Everyone is available!'
        )
      );
    }

    // Individual guest responses.
    const participants = option.participants || [];

    const participantDetails = createElement(
      'details',
      'participant-details'
    );

    const participantSummary = createElement(
      'summary',
      '',
      `View individual responses (${participants.length})`
    );

    participantDetails.appendChild(participantSummary);

    const participantList = createElement(
      'div',
      'participant-list'
    );

    if (!participants.length) {
      participantList.appendChild(
        createElement(
          'p',
          'empty-message',
          'No individual availability has been submitted for this date.'
        )
      );

    } else {
      participants.forEach(person => {
        const participant = createElement(
          'article',
          'participant'
        );

        participant.appendChild(
          createElement(
            'strong',
            'participant-name',
            person.name || 'Unnamed guest'
          )
        );

        const ranges = person.ranges || [];

        const rangeText = ranges.length
          ? ranges.map(range =>
              `${formatTime(range.start)} – ${formatTime(range.end)}`
            ).join(' · ')
          : 'No availability ranges';

        participant.appendChild(
          createElement(
            'p',
            'participant-ranges',
            rangeText
          )
        );

        if (person.comments) {
          participant.appendChild(
            createElement(
              'p',
              'participant-comment',
              `“${person.comments}”`
            )
          );
        }

        participantList.appendChild(participant);
      });
    }

    participantDetails.appendChild(participantList);
    card.appendChild(participantDetails);

    container.appendChild(card);
  });
}


// --------------------------------------------------
// Sign out
// --------------------------------------------------

getElement('logout-button').addEventListener('click', () => {
  adminToken = null;
  currentEvent = null;
  currentSummary = null;

  showScreen('welcome-section');
});
