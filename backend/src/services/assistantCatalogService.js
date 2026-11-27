import { pool } from '../config/db.js';

const WEEKDAY_KEYS = {
  1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday',
  5: 'Friday', 6: 'Saturday', 7: 'Sunday',
};
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LISTINGS = 8;
const SEARCH_STOP_WORDS = new Set([
  'how', 'many', 'does', 'do', 'did', 'the', 'this', 'that', 'there', 'these', 'those',
  'what', 'which', 'where', 'when', 'who', 'why', 'is', 'are', 'was', 'were', 'be',
  'in', 'on', 'at', 'of', 'for', 'to', 'from', 'with', 'and', 'or', 'a', 'an', 'my',
  'me', 'please', 'tell', 'show', 'give', 'details', 'detail', 'about', 'has', 'have',
  'resort', 'resorts', 'activity', 'activities', 'place', 'property',
  'hai', 'hain', 'he', 'ho', 'ka', 'ki', 'ke', 'ko', 'mein', 'mai', 'kya', 'kitne',
  'kitni', 'kitna', 'batao', 'dikhao', 'mujhe', 'iska', 'iski', 'iske', 'par', 'se',
  'aur', 'kya', 'ye', 'yah', 'woh', 'vo', 'kaun', 'kab', 'kaha', 'kyu',
]);

function normalizeSearchTerm(term) {
  if (term.length > 4 && term.endsWith('ies')) return `${term.slice(0, -3)}y`;
  if (term.length > 4 && term.endsWith('s') && !term.endsWith('ss')) return term.slice(0, -1);
  return term;
}

function cleanText(value, maxLength = 120) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function validDate(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isoWeekday(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

function toCents(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 100) : 0;
}

function fromCents(value) {
  return Number((value / 100).toFixed(2));
}

function safeListing(row) {
  return {
    type: row.listing_type,
    slug: row.slug,
    name: row.name,
    location: row.location,
    category: row.category,
    description: row.short_description || '',
    details: row.additional_info || '',
    tag: row.short_tag || '',
    pickupDropEnabled: Boolean(row.pickup_drop_enabled),
    pickupDropPricePerPerson: Number(row.pickup_drop_price || 0),
    advancePerPerson: Number(row.advance_per_person || 0),
  };
}

/**
 * The only database tool exposed to the model. It queries published public listings
 * and selects only customer-facing columns. It never selects commission, booking,
 * customer, payment, manual-booking, or authentication data.
 */

export async function searchPublicCatalogue(argumentsObject = {}, db = pool) {
  const listingType = ['all', 'resort', 'activity'].includes(argumentsObject.listingType)
    ? argumentsObject.listingType
    : 'all';
  const searchTerm = cleanText(argumentsObject.searchTerm, 120);
  const terms = [...new Set(
    searchTerm.toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .map(normalizeSearchTerm)
      .filter((term) => term.length >= 3 && !SEARCH_STOP_WORDS.has(term)),
  )].slice(0, 8);
  const visitDate = cleanText(argumentsObject.visitDate, 10);
  const adults = Number.isInteger(argumentsObject.adults) && argumentsObject.adults >= 0 && argumentsObject.adults <= 99
    ? argumentsObject.adults : null;
  const children = Number.isInteger(argumentsObject.children) && argumentsObject.children >= 0 && argumentsObject.children <= 99
    ? argumentsObject.children : null;
  const pickupDrop = argumentsObject.pickupDrop === true;

  if (visitDate && !validDate(visitDate)) {
    return { success: false, message: 'Date must use YYYY-MM-DD format. Ask the customer to provide a valid date.' };
  }
  if ((adults !== null || children !== null) && (adults ?? 0) + (children ?? 0) < 1) {
    return { success: false, message: 'At least one guest is required to calculate a total.' };
  }

  const listingQuery = await db.query(
    `SELECT id, listing_type, slug, name, location, category,
            short_description, additional_info, short_tag,
            advance_per_person, pickup_drop_enabled, pickup_drop_price
     FROM listings
     WHERE is_published = TRUE
       AND ($1::text = 'all' OR listing_type = $1)
       AND (
         cardinality($2::text[]) = 0
         OR EXISTS (
           SELECT 1 FROM unnest($2::text[]) AS search_terms(term)
           WHERE concat_ws(' ', name, location, category, short_description, additional_info, short_tag)
                 ILIKE '%' || search_terms.term || '%'
         )
       )
     ORDER BY display_order ASC, created_at DESC
     LIMIT $3`,
    [listingType, terms, MAX_LISTINGS],
  );

  // If a natural-language query is too specific, return a small category shortlist
  // instead of inventing a listing or returning an unexplained empty result.
  let rows = listingQuery.rows;
  let usedCategoryFallback = false;
  if (rows.length === 0 && terms.length > 0) {
    const fallback = await db.query(
      `SELECT id, listing_type, slug, name, location, category,
              short_description, additional_info, short_tag,
              advance_per_person, pickup_drop_enabled, pickup_drop_price
       FROM listings
       WHERE is_published = TRUE AND ($1::text = 'all' OR listing_type = $1)
       ORDER BY display_order ASC, created_at DESC
       LIMIT $2`,
      [listingType, MAX_LISTINGS],
    );
    rows = fallback.rows;
    usedCategoryFallback = true;
  }

  if (rows.length === 0) {
    return {
      success: true,
      listings: [],
      message: 'No published listing matched this request. Do not invent a resort or activity. Ask the customer to try another location or contact support.',
    };
  }

  const ids = rows.map((row) => row.id);
  const [weekdayResult, overrideResult] = await Promise.all([
    db.query(
      `SELECT listing_id, weekday_number, adult_price, child_price
       FROM weekday_prices WHERE listing_id = ANY($1::uuid[])
       ORDER BY weekday_number ASC`,
      [ids],
    ),
    visitDate
      ? db.query(
        `SELECT listing_id, price_date, adult_price, child_price
         FROM date_price_overrides
         WHERE listing_id = ANY($1::uuid[]) AND price_date = $2::date`,
        [ids, visitDate],
      )
      : db.query(
        `SELECT listing_id, price_date, adult_price, child_price
         FROM date_price_overrides
         WHERE listing_id = ANY($1::uuid[]) AND price_date >= CURRENT_DATE
         ORDER BY price_date ASC LIMIT 100`,
        [ids],
      ),
  ]);

  const weekdayByListing = new Map();
  for (const price of weekdayResult.rows) {
    if (!weekdayByListing.has(price.listing_id)) weekdayByListing.set(price.listing_id, {});
    weekdayByListing.get(price.listing_id)[WEEKDAY_KEYS[price.weekday_number]] = {
      adult: Number(price.adult_price),
      child: Number(price.child_price),
    };
  }

  const overridesByListing = new Map();
  for (const price of overrideResult.rows) {
    if (!overridesByListing.has(price.listing_id)) overridesByListing.set(price.listing_id, {});
    const date = typeof price.price_date === 'string'
      ? price.price_date.slice(0, 10)
      : new Date(price.price_date).toISOString().slice(0, 10);
    overridesByListing.get(price.listing_id)[date] = {
      adult: Number(price.adult_price),
      child: Number(price.child_price),
    };
  }

  const listings = [];
  for (const row of rows) {
    const item = safeListing(row);
    const weekdayPrices = weekdayByListing.get(row.id) || {};
    const dateOverrides = overridesByListing.get(row.id) || {};

    const resultItem = {
      ...item,
      weekdayPrices,
      upcomingDateOverrides: dateOverrides,
    };

    if (visitDate) {
      const pastCheck = await db.query(
        `SELECT ($1::date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date) AS is_past`,
        [visitDate],
      );
      if (pastCheck.rows[0]?.is_past) {
        resultItem.requestedDatePricing = { configured: false, reason: 'The requested visit date is in the past.' };
      } else {
        const price = dateOverrides[visitDate] || weekdayPrices[WEEKDAY_KEYS[isoWeekday(visitDate)]];
        if (!price) {
          resultItem.requestedDatePricing = { configured: false, reason: 'No customer-facing price is configured for this date.' };
        } else {
          resultItem.requestedDatePricing = {
            configured: true,
            date: visitDate,
            source: dateOverrides[visitDate] ? 'date-specific override' : 'weekday price',
            adultPrice: price.adult,
            childPrice: price.child,
          };
          if (adults !== null && children !== null) {
            if (pickupDrop && !item.pickupDropEnabled) {
              resultItem.priceCalculation = { configured: false, reason: 'Pickup and drop is not configured for this listing.' };
            } else {
              const guestCount = adults + children;
              const ticketCents = adults * toCents(price.adult) + children * toCents(price.child);
              const pickupCents = pickupDrop ? guestCount * toCents(item.pickupDropPricePerPerson) : 0;
              const totalCents = ticketCents + pickupCents;
              const advanceCents = Math.min(totalCents, guestCount * toCents(item.advancePerPerson));
              if (totalCents <= 0 || totalCents > 999999999999) {
                resultItem.priceCalculation = {
                  configured: false,
                  reason: 'A valid customer-facing total price is not configured for this date.',
                };
              } else {
                resultItem.priceCalculation = {
                  configured: true,
                  currency: 'INR',
                  adults,
                  children,
                  pickupDropSelected: pickupDrop,
                  ticketAmount: fromCents(ticketCents),
                  pickupDropAmount: fromCents(pickupCents),
                  totalAmount: fromCents(totalCents),
                  advanceAmount: fromCents(advanceCents),
                  balanceAmount: fromCents(totalCents - advanceCents),
                };
              }
            }
          }
        }
      }
    }
    listings.push(resultItem);
  }

  return {
    success: true,
    searchTerm,
    requestedDate: visitDate || null,
    listings,
    note: usedCategoryFallback
      ? 'No exact text match was found. These are published listings from the requested category; do not claim they match the requested location unless their location field confirms it.'
      : 'Only published customer-facing listing and pricing fields are included. Pricing is data-backed; no availability/capacity data is tracked.',
  };
}

export const catalogueTool = {
  name: 'search_public_catalogue',
  description: 'Search published MyBestResort resorts and activities and retrieve real customer-facing weekday/date pricing. Use this tool before answering questions about listings, facilities, location, package details, prices, guest totals or pickup/drop. This tool cannot check seat, room, slot or inventory availability.',
  parameters: {
    type: 'object',
    properties: {
      listingType: { type: 'string', enum: ['all', 'resort', 'activity'], description: 'Which published listing type to search.' },
      searchTerm: { type: 'string', description: 'Short words for a location, listing name, category or feature.' },
      visitDate: { type: 'string', description: 'Optional visit date in YYYY-MM-DD format.' },
      adults: { type: 'integer', description: 'Optional number of adults, only for deterministic price calculation.' },
      children: { type: 'integer', description: 'Optional number of children, only for deterministic price calculation.' },
      pickupDrop: { type: 'boolean', description: 'True only when the customer explicitly requests pickup and drop.' },
    },
    required: ['listingType', 'searchTerm'],
  },
};
