/**
 * Căutare hoteluri / cazări folosind OpenStreetMap Nominatim.
 * Serviciu gratuit, fără cheie API. Respectă politica de utilizare:
 *  - maxim ~1 cerere pe secundă;
 *  - identificare prin header `email`/User-Agent unde este posibil.
 * Pe web browserul impune propriul User-Agent (nu poate fi suprascris),
 * dar Nominatim răspunde corect și fără el pentru cereri punctuale.
 */
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const MIN_QUERY_LENGTH = 3;
const DEFAULT_LIMIT = 8;

const HOTEL_HINTS = ['hotel', 'hostel', 'pensiune', 'motel', 'apartament', 'resort', 'cazare', 'vila'];

function withHotelHint(query) {
  const lowered = query.toLowerCase();
  return HOTEL_HINTS.some((hint) => lowered.includes(hint)) ? query : `${query} hotel`;
}

/**
 * Caută hoteluri după un text liber (de exemplu „Sinaia" sau „Hotel Mara Brașov").
 * @param {string} query textul căutat
 * @param {{ limit?: number, signal?: AbortSignal }} options
 * @returns {Promise<Array<{ id: string, name: string, address: string }>>}
 */
export async function searchHotels(query, options = {}) {
  const trimmed = String(query || '').trim();
  if (trimmed.length < MIN_QUERY_LENGTH) return [];

  const params = new URLSearchParams({
    q: withHotelHint(trimmed),
    format: 'json',
    addressdetails: '1',
    limit: String(options.limit || DEFAULT_LIMIT),
    'accept-language': 'ro',
  });

  let response;
  try {
    response = await fetch(`${NOMINATIM_URL}?${params.toString()}`, {
      headers: {
        Accept: 'application/json',
        // Pe web browserul ignoră acest header; pe dispozitiv ajută la
        // respectarea politicii de utilizare Nominatim.
        'User-Agent': 'TaskManagerApp/1.0 (hotel-search)',
      },
      signal: options.signal,
    });
  } catch {
    throw new Error('Nu s-a putut contacta serviciul de căutare. Verifică conexiunea la internet.');
  }
  if (!response.ok) {
    throw new Error('Căutarea hotelurilor a eșuat. Încearcă din nou mai târziu.');
  }

  const data = await response.json();
  if (!Array.isArray(data)) return [];

  return data.map((item, index) => {
    const displayName = String(item.display_name || '');
    const firstSegment = displayName.split(',')[0]?.trim();
    return {
      id: String(item.place_id || `${index}-${firstSegment}`),
      name: String(item.name || item.namedetails?.name || firstSegment || trimmed),
      address: displayName,
    };
  });
}
