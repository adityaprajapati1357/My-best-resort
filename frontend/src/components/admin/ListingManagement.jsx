import { useMemo, useState } from 'react'
import { Ban, Check, Pencil, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react'
import { formatStartingPrice } from '../../features/catalog/catalogUtils.js'

export default function ListingManagement({ type, catalog, onAddItem, onEditItem, onToggleItem, onDeleteItem }) {
  const [search, setSearch] = useState('')
  const items = catalog[type] || []
  const filteredItems = useMemo(
    () => items.filter((item) => `${item.name} ${item.location} ${item.category}`.toLowerCase().includes(search.toLowerCase())),
    [items, search],
  )
  const isResorts = type === 'resorts'
  const label = isResorts ? 'Resort' : 'Activity'

  return (
    <section className="admin-content">
      <div className="admin-list-intro">
        <div><span className="admin-kicker">CATALOGUE MANAGEMENT</span><h2>{isResorts ? 'Resort listings' : 'Activity listings'}</h2><p>Changes are saved to PostgreSQL and then appear on the public website.</p></div>
        <button className="admin-primary-btn" onClick={() => onAddItem(type)}><Plus size={17} /> Add {label.toLowerCase()}</button>
      </div>
      <div className="admin-panel-card">
        <div className="admin-table-toolbar">
          <label className="admin-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${type}...`} /></label>
          <span>{filteredItems.length} records</span>
        </div>
        <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Listing</th><th>Location</th><th>Starting price</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {filteredItems.map((item) => (
            <tr key={item.id}>
              <td><div className="admin-item-cell"><img src={item.image} alt="" /><div><strong>{item.name}</strong><small>{item.category}{type === 'resorts' && item.photos?.length ? ` · ${item.photos.length} gallery photo${item.photos.length === 1 ? '' : 's'}` : ''}</small></div></div></td>
              <td>{item.location}</td>
              <td><strong>{formatStartingPrice(item)}</strong></td>
              <td><span className={item.enabled === false ? 'admin-status inactive' : 'admin-status'}>{item.enabled === false ? 'Hidden' : 'Published'}</span></td>
              <td><div className="admin-row-actions">
                <button title="Edit listing" onClick={() => onEditItem(type, item)}><Pencil size={15} /></button>
                <button title={item.enabled === false ? 'Publish listing' : 'Hide listing'} onClick={() => onToggleItem(type, item)}>{item.enabled === false ? <Check size={15} /> : <Ban size={15} />}</button>
                <button className="delete" title="Delete listing" onClick={() => onDeleteItem(type, item)}><Trash2 size={15} /></button>
              </div></td>
            </tr>
          ))}
          {filteredItems.length === 0 && <tr><td colSpan="5" className="admin-empty">No listings match your search.</td></tr>}
        </tbody></table></div>
      </div>
      <div className="admin-warning"><ShieldCheck size={19} /><div><strong>Pricing is managed separately.</strong><p>Use Destination prices to set all seven weekday rates and special date overrides for each listing.</p></div></div>
    </section>
  )
}
