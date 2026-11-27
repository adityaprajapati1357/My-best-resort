import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { makeDefaultCatalog, DEFAULT_HOME_CATEGORIES } from './catalogData.js';
import { numberFromPrice } from './catalogUtils.js';
import { apiRequest } from '../../services/api.js';
import { useAuth } from '../auth/AuthContext.jsx';

const CatalogContext = createContext(null);
const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

function normalizeListing(item) {
  return {
    ...item,
    enabled: item.enabled !== false,
    additionalInfo: typeof item.additionalInfo === 'string' ? item.additionalInfo : '',
    photos: Array.isArray(item.photos) ? item.photos.filter((photo) => typeof photo === 'string' && photo.trim()) : [],
    photoAssets: Array.isArray(item.photoAssets) ? item.photoAssets.filter((photo) => photo && typeof photo.url === 'string' && photo.url.trim()).map((photo) => ({ url: photo.url, publicId: photo.publicId || null })) : [],
    imagePublicId: item.imagePublicId || null,
    advancePerPerson: Number.isFinite(Number(item.advancePerPerson)) ? Math.max(0, Number(item.advancePerPerson)) : 70,
    pickupDropEnabled: Boolean(item.pickupDropEnabled),
    pickupDropPrice: Number.isFinite(Number(item.pickupDropPrice)) ? Math.max(0, Number(item.pickupDropPrice)) : 100,
    weekdayPrices: item.weekdayPrices || {},
    dateOverrides: item.dateOverrides || {},
  };
}

function splitListings(rows = []) {
  const data = { resorts: [], activities: [] };
  for (const row of rows) {
    const item = normalizeListing(row);
    if (item.type === 'resort') data.resorts.push(item);
    if (item.type === 'activity') data.activities.push(item);
  }
  return data;
}

function mapHomeCategories(data) {
  const result = { ...DEFAULT_HOME_CATEGORIES };
  for (const key of ['resorts', 'activities']) {
    if (data?.[key]) result[key] = { ...result[key], ...data[key] };
  }
  return result;
}

function listingPayload(type, item) {
  return {
    type: type === 'resorts' ? 'resort' : 'activity',
    slug: item.slug,
    name: item.name,
    location: item.location,
    category: item.category,
    image: item.image,
    imagePublicId: item.imagePublicId || null,
    description: item.description,
    additionalInfo: item.additionalInfo || '',
    tag: item.tag || '',
    enabled: item.enabled !== false,
    photos: Array.isArray(item.photos) ? item.photos : [],
    photoAssets: Array.isArray(item.photoAssets) ? item.photoAssets : (Array.isArray(item.photos) ? item.photos.map((url) => ({ url, publicId: null })) : []),
    advancePerPerson: Number(item.advancePerPerson) || 0,
    pickupDropEnabled: Boolean(item.pickupDropEnabled),
    pickupDropPrice: Number(item.pickupDropPrice) || 0,
    startingAdultPrice: Number(item.startingAdultPrice ?? numberFromPrice(item.price)) || 0,
  };
}

export function CatalogProvider({ children }) {
  const { token } = useAuth();
  const [catalog, setCatalog] = useState(makeDefaultCatalog);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [catalogSource, setCatalogSource] = useState('sample');

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError('');
    try {
      if (token) {
        const [listingsResponse, cardsResponse] = await Promise.all([
          apiRequest('/admin/listings', { token }),
          apiRequest('/admin/homepage-cards', { token }),
        ]);
        const grouped = splitListings(listingsResponse.data || []);
        setCatalog({ ...grouped, homeCategories: mapHomeCategories(cardsResponse.data) });
        setCatalogSource('database-admin');
      } else {
        const [resortsResponse, activitiesResponse, cardsResponse] = await Promise.all([
          apiRequest('/listings?type=resort'),
          apiRequest('/listings?type=activity'),
          apiRequest('/homepage-cards'),
        ]);
        setCatalog({
          resorts: (resortsResponse.data || []).map(normalizeListing),
          activities: (activitiesResponse.data || []).map(normalizeListing),
          homeCategories: mapHomeCategories(cardsResponse.data),
        });
        setCatalogSource('database-public');
      }
    } catch (error) {
      setCatalogError(error.message || 'Could not load catalogue from the backend.');
      if (!token) {
        setCatalog(makeDefaultCatalog());
        setCatalogSource('sample-fallback');
      }
    } finally {
      setCatalogLoading(false);
    }
  }, [token]);

  useEffect(() => {
    refreshCatalog();
  }, [refreshCatalog]);

  async function addItem(type, item) {
    const response = await apiRequest('/admin/listings', {
      method: 'POST', token, body: JSON.stringify(listingPayload(type, item)),
    });
    const saved = normalizeListing(response.data);
    setCatalog((current) => ({ ...current, [type]: [...current[type], saved] }));
    return saved;
  }

  async function updateItem(type, id, patch) {
    const response = await apiRequest(`/admin/listings/${encodeURIComponent(id)}`, {
      method: 'PUT', token, body: JSON.stringify(patch),
    });
    const saved = normalizeListing(response.data);
    setCatalog((current) => ({
      ...current,
      [type]: current[type].map((item) => item.id === id ? saved : item),
    }));
    return saved;
  }

  async function deleteItem(type, id) {
    await apiRequest(`/admin/listings/${encodeURIComponent(id)}`, { method: 'DELETE', token });
    setCatalog((current) => ({ ...current, [type]: current[type].filter((item) => item.id !== id) }));
  }

  async function updateHomeCategory(id, card) {
    const response = await apiRequest(`/admin/homepage-cards/${encodeURIComponent(id)}`, {
      method: 'PUT', token, body: JSON.stringify(card),
    });
    setCatalog((current) => ({ ...current, homeCategories: { ...current.homeCategories, [id]: response.data } }));
    return response.data;
  }

  async function saveWeekdayPrices(type, id, weekdayPrices) {
    const updates = await Promise.all(DAY_KEYS.map(async (dayKey) => {
      const rates = weekdayPrices?.[dayKey] || {};
      const response = await apiRequest(`/admin/listings/${encodeURIComponent(id)}/prices/weekday`, {
        method: 'PUT', token,
        body: JSON.stringify({ dayKey, adults: rates.adults, kids: rates.kids, adultCommission: rates.adultCommission || 0, kidCommission: rates.kidCommission || 0 }),
      });
      return [dayKey, response.data];
    }));
    const savedPrices = Object.fromEntries(updates);
    setCatalog((current) => ({
      ...current,
      [type]: current[type].map((item) => item.id === id ? { ...item, weekdayPrices: { ...item.weekdayPrices, ...savedPrices } } : item),
    }));
    return savedPrices;
  }

  async function saveDateOverride(type, id, date, rates) {
    const response = await apiRequest(`/admin/listings/${encodeURIComponent(id)}/prices/date-overrides/${encodeURIComponent(date)}`, {
      method: 'PUT', token, body: JSON.stringify(rates),
    });
    setCatalog((current) => ({
      ...current,
      [type]: current[type].map((item) => item.id === id ? { ...item, dateOverrides: { ...(item.dateOverrides || {}), [date]: response.data } } : item),
    }));
    return response.data;
  }

  async function deleteDateOverride(type, id, date) {
    await apiRequest(`/admin/listings/${encodeURIComponent(id)}/prices/date-overrides/${encodeURIComponent(date)}`, { method: 'DELETE', token });
    setCatalog((current) => ({
      ...current,
      [type]: current[type].map((item) => {
        if (item.id !== id) return item;
        const dateOverrides = { ...(item.dateOverrides || {}) };
        delete dateOverrides[date];
        return { ...item, dateOverrides };
      }),
    }));
  }

  const value = useMemo(() => ({
    catalog, catalogLoading, catalogError, catalogSource, refreshCatalog,
    addItem, updateItem, deleteItem, updateHomeCategory,
    saveWeekdayPrices, saveDateOverride, deleteDateOverride,
  }), [catalog, catalogLoading, catalogError, catalogSource, refreshCatalog, token]);

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const value = useContext(CatalogContext);
  if (!value) throw new Error('useCatalog must be used inside CatalogProvider.');
  return value;
}
