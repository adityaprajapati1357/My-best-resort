import { useEffect, useState } from 'react';
import { Save, Tags } from 'lucide-react';

export default function HomepageCategoryManager({ catalog, updateHomeCategory, flash }) {
  const [drafts, setDrafts] = useState(catalog.homeCategories);
  const [savingId, setSavingId] = useState('');

  useEffect(() => setDrafts(catalog.homeCategories), [catalog.homeCategories]);

  function change(id, patch) {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  }

  async function save(event, id, label) {
    event.preventDefault();
    setSavingId(id);
    try {
      await updateHomeCategory(id, drafts[id]);
      flash(`${label} homepage card saved to the database.`);
    } catch (error) {
      flash(error.message || `Could not save the ${label} homepage card.`);
    } finally {
      setSavingId('');
    }
  }

  return (
    <section className="admin-content">
      <div className="admin-list-intro"><div><span className="admin-kicker">HOMEPAGE CONTENT</span><h2>Holiday attraction cards</h2><p>Edit the two homepage category cards. You can update their images and text or hide a card temporarily.</p></div></div>
      <div className="admin-category-grid">
        {[
          { id: 'resorts', route: '/resorts', label: 'Resorts' },
          { id: 'activities', route: '/activities', label: 'Activities' },
        ].map(({ id, route, label }) => {
          const card = drafts[id];
          return (
            <form key={id} className="admin-panel-card admin-category-editor" onSubmit={(event) => save(event, id, label)}>
              <div className="admin-category-preview"><img src={card.image} alt="" /><span>{label}</span><a href={route} onClick={(event) => event.preventDefault()}>Preview card</a></div>
              <div className="admin-form-grid">
                <label className="admin-field">Card title<input value={card.title} onChange={(event) => change(id, { title: event.target.value })} required /></label>
                <label className="admin-field">Top label<input value={card.eyebrow} onChange={(event) => change(id, { eyebrow: event.target.value })} /></label>
                <label className="admin-field field-full">Short description<textarea rows="2" value={card.description} onChange={(event) => change(id, { description: event.target.value })} required /></label>
                <label className="admin-field field-full">Image URL<input type="url" value={card.image} onChange={(event) => change(id, { image: event.target.value })} required /></label>
              </div>
              <div className="admin-category-actions"><label className="admin-check-field"><input type="checkbox" checked={card.enabled !== false} onChange={(event) => change(id, { enabled: event.target.checked })} /> Show on homepage</label><button className="admin-secondary-btn" type="submit" disabled={savingId === id}><Save size={15} /> {savingId === id ? 'Saving…' : 'Save card'}</button></div>
            </form>
          );
        })}
      </div>
      <div className="admin-warning"><Tags size={19} /><div><strong>Why only two cards for now?</strong><p>These cards lead to two separate catalogue routes. A brand-new category type needs its own catalogue, route and detail-page behaviour; we can add that deliberately later rather than create a dead homepage card.</p></div></div>
    </section>
  );
}
