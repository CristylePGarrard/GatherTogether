
const API_BASE_URL =
  'https://script.google.com/macros/s/AKfycbxA9GxrGVwuv-6xbV_e_UfSOzfvMvBbYZdrfZojQD3q-X3eCSwRea_roa1oABcdF8nhgg/exec';

const API_TIMEOUT = 15000;

/**
 * Make a public GET request using JSONP.
 * This avoids browser CORS restrictions for public reads.
 */

async function apiGet(action, params = {}) {
  const query = new URLSearchParams({
    action,
    ...params
  });

  const response = await fetch(
    `${API_BASE_URL}?${query.toString()}`
  );

  if (!response.ok) {
    throw new Error(`API request failed: ${response.status}`);
  }

  const result = await response.json();

  if (!result || result.success !== true) {
    throw new Error(
      result?.error?.message || 'The API request failed.'
    );
  }

  return result.data;
}

/**
 * Make a POST request.
 * The text/plain content type avoids a CORS preflight request.
 */
async function apiPost(action, data = {}) {
  let response;

  try {
    response = await fetch(API_BASE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({
        action,
        ...data
      })
    });
  } catch (error) {
    throw new Error(
      'Could not reach the GatherTogether API. ' +
      'The browser may be blocking the cross-origin response.'
    );
  }

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error('The API returned an invalid response.');
  }

  if (!result || result.success !== true) {
    throw new Error(
      result?.error?.message || 'The API request failed.'
    );
  }

  return result.data;
}
