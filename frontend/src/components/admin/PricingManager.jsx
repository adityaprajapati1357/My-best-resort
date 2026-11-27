import { useEffect, useState } from 'react';
import { ArrowRight, CalendarDays, Save, Trash2 } from 'lucide-react';
import { useCatalog } from '../../features/catalog/CatalogContext.jsx';
import { DAY_KEYS_BY_INDEX, WEEKDAYS, formatCurrency, todayISO } from '../../features/catalog/catalogUtils.js';

const EMPTY_RATES = { adults: '', kids: '', adultCommission: '0', kidCommission: '0' };

export default function PricingManager({ flash }) {
  const { catalog, saveWeekdayPrices, saveDateOverride, deleteDateOverride } = useCatalog();
  const [priceType, setPriceType] = useState('resorts');
  const [priceItemId, setPriceItemId] = useState('');
  const [overrideDate, setOverrideDate] = useState(todayISO());
  const [overrideDraft, setOverrideDraft] = useState({ ...EMPTY_RATES });
  const [weeklyDraft, setWeeklyDraft] = useState({});
  const [savingWeekly, setSavingWeekly] = useState(false);
  const [savingOverride, setSavingOverride] = useState(false);
  const priceItems = catalog[priceType] || [];
  const selectedPriceItem = priceItems.find((item) => item.id === priceItemId) || priceItems[0] || null;

  useEffect(() => {
    if (!priceItems.some((item) => item.id === priceItemId)) setPriceItemId(priceItems[0]?.id || '');
  }, [priceType, priceItems, priceItemId]);

  useEffect(() => {
    setWeeklyDraft(selectedPriceItem?.weekdayPrices ? structuredClone(selectedPriceItem.weekdayPrices) : {});
  }, [selectedPriceItem?.id, selectedPriceItem?.weekdayPrices]);

  useEffect(() => {
    if (!selectedPriceItem || !overrideDate) {
      setOverrideDraft({ ...EMPTY_RATES });
      return;
    }
    const dateRates = selectedPriceItem.dateOverrides?.[overrideDate];
    const dayKey = DAY_KEYS_BY_INDEX[new Date(`${overrideDate}T12:00:00`).getDay()];
    setOverrideDraft({ ...(dateRates || selectedPriceItem.weekdayPrices?.[dayKey] || EMPTY_RATES) });
  }, [selectedPriceItem?.id, selectedPriceItem?.dateOverrides, selectedPriceItem?.weekdayPrices, overrideDate]);

  function chooseOverrideDate(value) {
    setOverrideDate(value);
    if (!selectedPriceItem || !value) return;
    const override = selectedPriceItem.dateOverrides?.[value];
    const dayKey = DAY_KEYS_BY_INDEX[new Date(`${value}T12:00:00`).getDay()];
    setOverrideDraft({ ...(override || selectedPriceItem.weekdayPrices?.[dayKey] || EMPTY_RATES) });
  }

  function updateRate(dayKey, field, value) {
    setWeeklyDraft((current) => ({
      ...current,
      [dayKey]: { ...(current[dayKey] || EMPTY_RATES), [field]: value },
    }));
  }

  async function saveWeekly(event) {
    event.preventDefault();
    if (!selectedPriceItem) return;
    for (const { key } of WEEKDAYS) {
      const rates = weeklyDraft[key] || EMPTY_RATES;
      if (rates.adults === '' || rates.kids === '' || Number(rates.adults) < 0 || Number(rates.kids) < 0) {
        flash(`Enter valid adult and child prices for ${key}.`);
        return;
      }
    }
    setSavingWeekly(true);
    try {
      await saveWeekdayPrices(priceType, selectedPriceItem.id, weeklyDraft);
      flash(`All seven weekday rates saved for ${selectedPriceItem.name}.`);
    } catch (error) {
      flash(error.message || 'Could not save weekday prices. Check the database connection.');
    } finally {
      setSavingWeekly(false);
    }
  }

  async function saveOverride(event) {
    event.preventDefault();
    if (!selectedPriceItem || !overrideDate) return;
    if (overrideDraft.adults === '' || overrideDraft.kids === '' || Number(overrideDraft.adults) < 0 || Number(overrideDraft.kids) < 0) {
      flash('Enter valid adult and child prices.');
      return;
    }
    setSavingOverride(true);
    try {
      await saveDateOverride(priceType, selectedPriceItem.id, overrideDate, overrideDraft);
      flash(`Special date price saved for ${overrideDate}.`);
    } catch (error) {
      flash(error.message || 'Could not save special date price.');
    } finally {
      setSavingOverride(false);
    }
  }

  async function removeOverride() {
    if (!selectedPriceItem) return;
    const dayKey = DAY_KEYS_BY_INDEX[new Date(`${overrideDate}T12:00:00`).getDay()];
    try {
      await deleteDateOverride(priceType, selectedPriceItem.id, overrideDate);
      setOverrideDraft({ ...(selectedPriceItem.weekdayPrices?.[dayKey] || EMPTY_RATES) });
      flash(`Special rate removed for ${overrideDate}.`);
    } catch (error) {
      flash(error.message || 'Could not remove special date price.');
    }
  }

  return (
    <section className="admin-content">
      <div className="admin-list-intro"><div><span className="admin-kicker">PRICING RULES</span><h2>Destination prices</h2><p>Set different adult/child rates for each day of the week, then override any specific date when needed.</p></div></div>
      <div className="admin-panel-card admin-price-selector">
        <label className="admin-field">Catalogue type<select value={priceType} onChange={(event) => { setPriceType(event.target.value); setPriceItemId(''); }}><option value="resorts">Resorts</option><option value="activities">Activities</option></select></label>
        <label className="admin-field">Select resort / activity<select value={selectedPriceItem?.id || ''} onChange={(event) => setPriceItemId(event.target.value)}>{priceItems.length === 0 && <option value="">No listings available</option>}{priceItems.map((item) => <option value={item.id} key={item.id}>{item.name}{item.enabled === false ? ' (hidden)' : ''}</option>)}</select></label>
      </div>

      {!selectedPriceItem ? <div className="admin-panel-card admin-empty-state">Add a resort or activity first, then you can manage its prices here.</div> : <>
        <div className="admin-panel-card admin-weekly-prices">
          <div className="admin-panel-heading"><div><span className="admin-kicker">WEEKLY DEFAULTS</span><h3>{selectedPriceItem.name}</h3><p>These prices apply unless a special date override exists.</p></div><button type="button" className="admin-primary-btn" onClick={saveWeekly} disabled={savingWeekly}><Save size={15} /> {savingWeekly ? 'Saving rates…' : 'Save weekly prices'}</button></div>
          <div className="admin-table-wrap"><table className="admin-table price-table"><thead><tr><th>Day</th><th>Adults price (₹)</th><th>Kids price (₹)</th><th>Adults commission</th><th>Kids commission</th></tr></thead><tbody>
            {WEEKDAYS.map(({ label, key }) => {
              const rates = weeklyDraft[key] || EMPTY_RATES;
              return <tr key={key}><td><strong>{label}</strong></td><td><input type="number" min="0" step="1" value={rates.adults ?? ''} onChange={(event) => updateRate(key, 'adults', event.target.value)} aria-label={`${label} adult price`} /></td><td><input type="number" min="0" step="1" value={rates.kids ?? ''} onChange={(event) => updateRate(key, 'kids', event.target.value)} aria-label={`${label} kids price`} /></td><td><input type="number" min="0" step="1" value={rates.adultCommission ?? '0'} onChange={(event) => updateRate(key, 'adultCommission', event.target.value)} aria-label={`${label} adult commission`} /></td><td><input type="number" min="0" step="1" value={rates.kidCommission ?? '0'} onChange={(event) => updateRate(key, 'kidCommission', event.target.value)} aria-label={`${label} kids commission`} /></td></tr>;
            })}
          </tbody></table></div>
          <p className="admin-table-footnote">Edit the rates above and click “Save weekly prices” to store all seven days in PostgreSQL. Commission values are stored as entered; payout calculations are not implemented yet.</p>
        </div>

        <div className="admin-panel-card admin-date-override">
          <div className="admin-panel-heading"><div><span className="admin-kicker">CUSTOM DATE PRICING</span><h3>Override a specific date</h3><p>Example: public holiday, festival, peak season or special offer.</p></div></div>
          <form onSubmit={saveOverride}>
            <div className="admin-form-grid date-override-grid">
              <label className="admin-field">Date<input type="date" min={todayISO()} value={overrideDate} onChange={(event) => chooseOverrideDate(event.target.value)} required /></label>
              <label className="admin-field">Adults price (₹)<input type="number" min="0" value={overrideDraft.adults ?? ''} onChange={(event) => setOverrideDraft((current) => ({ ...current, adults: event.target.value }))} required /></label>
              <label className="admin-field">Kids price (₹)<input type="number" min="0" value={overrideDraft.kids ?? ''} onChange={(event) => setOverrideDraft((current) => ({ ...current, kids: event.target.value }))} required /></label>
              <label className="admin-field">Adults commission<input type="number" min="0" value={overrideDraft.adultCommission ?? '0'} onChange={(event) => setOverrideDraft((current) => ({ ...current, adultCommission: event.target.value }))} /></label>
              <label className="admin-field">Kids commission<input type="number" min="0" value={overrideDraft.kidCommission ?? '0'} onChange={(event) => setOverrideDraft((current) => ({ ...current, kidCommission: event.target.value }))} /></label>
            </div>
            <div className="admin-override-actions"><button type="submit" className="admin-primary-btn" disabled={savingOverride}><Save size={16} /> {savingOverride ? 'Saving…' : 'Save date price'}</button>{selectedPriceItem.dateOverrides?.[overrideDate] && <button type="button" className="admin-danger-btn" onClick={removeOverride}><Trash2 size={15} /> Remove override</button>}</div>
          </form>
          <div className="admin-overrides-list"><h4>Saved date overrides</h4>{Object.keys(selectedPriceItem.dateOverrides || {}).length === 0 ? <p>No special dates yet. The weekly defaults will apply.</p> : Object.entries(selectedPriceItem.dateOverrides).sort(([a], [b]) => a.localeCompare(b)).map(([date, rates]) => <button className={date === overrideDate ? 'admin-override-row selected' : 'admin-override-row'} key={date} onClick={() => chooseOverrideDate(date)}><span><CalendarDays size={16} /><strong>{date}</strong></span><span>Adult {formatCurrency(rates.adults)} · Child {formatCurrency(rates.kids)}</span><ArrowRight size={15} /></button>)}</div>
        </div>
      </>}
    </section>
  );
}
