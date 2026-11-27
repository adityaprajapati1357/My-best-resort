import { useRef, useState } from 'react';
import { ImagePlus, Plus, Save, Trash2, UploadCloud, X, Star } from 'lucide-react';
import { getStartingAdultPrice, slugify } from '../../features/catalog/catalogUtils.js';
import { useAuth } from '../../features/auth/AuthContext.jsx';
import { apiRequest } from '../../services/api.js';

const MAX_FILE_SIZE = 8 * 1024 * 1024;
const MAX_UPLOAD_FILES = 10;
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

function initialPhotoAssets(item) {
  if (Array.isArray(item?.photoAssets) && item.photoAssets.length) {
    return item.photoAssets.map((photo) => ({ url: photo.url || '', publicId: photo.publicId || null }));
  }
  return Array.isArray(item?.photos) ? item.photos.map((url) => ({ url, publicId: null })) : [];
}

export default function ItemEditor({ type, item, onClose, onSave, saving = false }) {
  const { token } = useAuth();
  const coverInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const pendingUploadIds = useRef(new Set());
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadNotice, setUploadNotice] = useState('');
  const [form, setForm] = useState({
    name: item?.name || '',
    location: item?.location || '',
    category: item?.category || (type === 'resorts' ? 'Resort & waterpark' : 'Outdoor activity'),
    image: item?.image || '',
    imagePublicId: item?.imagePublicId || null,
    description: item?.description || '',
    additionalInfo: item?.additionalInfo || '',
    photoAssets: initialPhotoAssets(item),
    advancePerPerson: String(item?.advancePerPerson ?? 70),
    pickupDropEnabled: item ? (item.pickupDropEnabled ?? true) : false,
    pickupDropPrice: String(item?.pickupDropPrice ?? 100),
    tag: item?.tag || '',
    enabled: item?.enabled !== false,
    startingAdultPrice: String(item ? getStartingAdultPrice(item) : ''),
  });

  const isResort = type === 'resorts';
  const listingType = isResort ? 'resort' : 'activity';

  function setField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function setCoverUrl(value) {
    setForm((current) => ({
      ...current,
      image: value,
      imagePublicId: value === current.image ? current.imagePublicId : null,
    }));
  }

  function setPhoto(index, value) {
    setForm((current) => ({
      ...current,
      photoAssets: current.photoAssets.map((photo, photoIndex) => photoIndex === index
        ? { ...photo, url: value, publicId: value === photo.url ? photo.publicId : null }
        : photo),
    }));
  }

  function addPhotoUrl() {
    setForm((current) => ({ ...current, photoAssets: [...current.photoAssets, { url: '', publicId: null }] }));
  }

  function removePhoto(index) {
    setForm((current) => ({
      ...current,
      photoAssets: current.photoAssets.filter((_, photoIndex) => photoIndex !== index),
    }));
  }

  function makeCover(index) {
    const photo = form.photoAssets[index];
    if (!photo?.url) return;
    setForm((current) => ({ ...current, image: photo.url, imagePublicId: photo.publicId || null }));
    setUploadNotice('Selected gallery image will become the cover image after you save.');
  }

  async function cleanupPendingUploads() {
    const ids = [...pendingUploadIds.current];
    if (!ids.length || !token) return;
    try {
      await apiRequest('/admin/uploads/cleanup', {
        method: 'POST',
        token,
        body: JSON.stringify({ publicIds: ids }),
      });
    } catch (error) {
      console.warn('Could not clean up unused Cloudinary uploads:', error.message);
    } finally {
      pendingUploadIds.current.clear();
    }
  }

  async function closeEditor() {
    if (saving || uploading) return;
    await cleanupPendingUploads();
    onClose();
  }

  async function uploadFiles(fileList, purpose) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setUploadError('');
    setUploadNotice('');

    if (files.length > MAX_UPLOAD_FILES) {
      setUploadError(`Select at most ${MAX_UPLOAD_FILES} images in one upload.`);
      return;
    }
    const invalid = files.find((file) => !ACCEPTED_IMAGE_TYPES.has(file.type) || file.size > MAX_FILE_SIZE);
    if (invalid) {
      setUploadError(`${invalid.name}: use JPG, PNG, WEBP or AVIF, up to 8 MB per image.`);
      return;
    }
    if (purpose === 'gallery' && form.photoAssets.filter((photo) => photo.url).length + files.length > 40) {
      setUploadError('A listing can have at most 40 gallery photos.');
      return;
    }

    const data = new FormData();
    data.append('type', listingType);
    data.append('slug', slugify(form.name));
    files.forEach((file) => data.append('images', file));

    setUploading(true);
    try {
      const response = await apiRequest('/admin/uploads/images', {
        method: 'POST',
        token,
        body: data,
      });
      const uploaded = Array.isArray(response.data) ? response.data : [];
      if (!uploaded.length) throw new Error('Cloudinary did not return any uploaded images.');
      uploaded.forEach((asset) => {
        if (asset.publicId) pendingUploadIds.current.add(asset.publicId);
      });

      if (purpose === 'cover') {
        const cover = uploaded[0];
        setForm((current) => ({ ...current, image: cover.url, imagePublicId: cover.publicId }));
        if (uploaded.length > 1) {
          setForm((current) => ({
            ...current,
            photoAssets: [...current.photoAssets, ...uploaded.slice(1).map((asset) => ({ url: asset.url, publicId: asset.publicId }))],
          }));
        }
        setUploadNotice(`${uploaded.length} image(s) uploaded. Cover image updated; save the listing to keep the changes.`);
      } else {
        setForm((current) => ({
          ...current,
          photoAssets: [...current.photoAssets, ...uploaded.map((asset) => ({ url: asset.url, publicId: asset.publicId }))],
        }));
        setUploadNotice(`${uploaded.length} gallery image(s) uploaded. Save the listing to keep the changes.`);
      }
    } catch (error) {
      setUploadError(error.message || 'Image upload failed. Check Cloudinary credentials and folder permissions.');
    } finally {
      setUploading(false);
      if (purpose === 'cover' && coverInputRef.current) coverInputRef.current.value = '';
      if (purpose === 'gallery' && galleryInputRef.current) galleryInputRef.current.value = '';
    }
  }

  async function submit(event) {
    event.preventDefault();
    setUploadError('');
    const cleanPhotoAssets = form.photoAssets
      .map((photo) => ({ url: photo.url.trim(), publicId: photo.publicId || null }))
      .filter((photo, index, all) => photo.url && photo.url !== form.image.trim() && all.findIndex((candidate) => candidate.url === photo.url) === index);
    const cleanForm = {
      ...form,
      image: form.image.trim(),
      photoAssets: cleanPhotoAssets,
      photos: cleanPhotoAssets.map((photo) => photo.url),
      additionalInfo: form.additionalInfo.trim(),
      advancePerPerson: Math.max(0, Number(form.advancePerPerson) || 0),
      pickupDropEnabled: Boolean(form.pickupDropEnabled),
      pickupDropPrice: Math.max(0, Number(form.pickupDropPrice) || 0),
    };

    const saved = await onSave(cleanForm);
    if (saved) await cleanupPendingUploads();
  }

  return (
    <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) void closeEditor(); }}>
      <section className="admin-modal admin-item-editor-modal" role="dialog" aria-modal="true" aria-labelledby="item-editor-title">
        <header>
          <div>
            <span className="admin-kicker">{isResort ? 'RESORT CATALOGUE' : 'ACTIVITY CATALOGUE'}</span>
            <h2 id="item-editor-title">{item ? 'Edit listing' : `Add ${isResort ? 'resort' : 'activity'}`}</h2>
            <p className="admin-modal-subtitle">{isResort ? 'Manage resort information, photo gallery and booking options in one place.' : 'Manage activity information, photo gallery and booking options in one place.'}</p>
          </div>
          <button type="button" className="admin-icon-btn" onClick={() => void closeEditor()} disabled={saving || uploading} aria-label="Close editor"><X size={20} /></button>
        </header>

        <form onSubmit={submit}>
          <div className="admin-form-grid">
            <label className="admin-field field-full">Name
              <input value={form.name} onChange={(event) => setField('name', event.target.value)} required maxLength={100} />
            </label>
            <label className="admin-field">Location
              <input value={form.location} onChange={(event) => setField('location', event.target.value)} required maxLength={120} />
            </label>
            <label className="admin-field">Category / type
              <input value={form.category} onChange={(event) => setField('category', event.target.value)} required maxLength={100} />
            </label>
            <div className="admin-field field-full cloudinary-cover-field">
              <span>Cover image</span>
              <div className="cloudinary-cover-row">
                {form.image && <img className="cloudinary-cover-preview" src={form.image} alt="Cover preview" />}
                <div className="cloudinary-cover-controls">
                  <input type="url" value={form.image} onChange={(event) => setCoverUrl(event.target.value)} placeholder="Paste an image URL or upload from your device" required />
                  <input ref={coverInputRef} className="cloudinary-file-input" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple={false} onChange={(event) => void uploadFiles(event.target.files, 'cover')} />
                  <button type="button" className="admin-secondary-btn cloudinary-upload-btn" onClick={() => coverInputRef.current?.click()} disabled={uploading || saving}>
                    <UploadCloud size={15} /> {uploading ? 'Uploading…' : 'Upload cover photo'}
                  </button>
                </div>
              </div>
              <small className="admin-field-help">The cover image appears on listing cards and first in the detail-page gallery. Existing image URLs remain supported.</small>
            </div>
            <label className="admin-field field-full">Short description
              <textarea rows="3" value={form.description} onChange={(event) => setField('description', event.target.value)} required maxLength={1000} placeholder="A quick introduction shown near the listing name." />
            </label>
            <label className="admin-field">Short tag
              <input value={form.tag} onChange={(event) => setField('tag', event.target.value)} placeholder="Family favourite" maxLength={60} />
            </label>
            {!item && <label className="admin-field">Starting adult price (₹)
              <input type="number" min="0" step="1" value={form.startingAdultPrice} onChange={(event) => setField('startingAdultPrice', event.target.value)} required />
              <small className="admin-field-help">You can manage all weekday rates in Destination prices after adding the listing.</small>
            </label>}
          </div>

          {uploadError && <div className="admin-api-warning cloudinary-upload-message" role="alert">{uploadError}</div>}
          {uploadNotice && <div className="admin-toast cloudinary-upload-message" role="status">{uploadNotice}</div>}

          <section className="admin-editor-section" aria-labelledby="listing-additional-info-title">
            <div className="admin-editor-section-heading">
              <span className="admin-editor-section-icon"><ImagePlus size={17} /></span>
              <div>
                <h3 id="listing-additional-info-title">{isResort ? 'Resort' : 'Activity'} description & additional information</h3>
                <p>Add the complete details visitors need: packages or experience details, inclusions, timings, food or equipment information, rules, contact details and other important notes.</p>
              </div>
            </div>
            <label className="admin-field field-full">
              <span>Full {isResort ? 'resort' : 'activity'} information</span>
              <textarea
                rows="10"
                value={form.additionalInfo}
                onChange={(event) => setField('additionalInfo', event.target.value)}
                placeholder={isResort ? 'Resort overview\nWrite the detailed resort information here.\n\nPackage details\n• What is included\n• Food menu and timings\n\nRules and important information\n• Check-in time\n• Terms and conditions' : 'Activity overview\nWrite the detailed activity information here.\n\nExperience details\n• What is included\n• Duration and timings\n\nRules and important information\n• Age or safety requirements\n• Terms and conditions'}
              />
              <small className="admin-field-help">Line breaks are preserved on the public detail page. This is plain text for now; you can paste headings and bullet points.</small>
            </label>
          </section>

          <section className="admin-editor-section" aria-labelledby="listing-photos-title">
            <div className="admin-editor-section-heading admin-photo-section-heading">
              <span className="admin-editor-section-icon"><ImagePlus size={17} /></span>
              <div>
                <h3 id="listing-photos-title">{isResort ? 'Resort' : 'Activity'} photo gallery</h3>
                <p>Upload multiple photos directly to Cloudinary or keep using direct image URLs. Removed Cloudinary images are deleted after the listing is saved.</p>
              </div>
              <div className="cloudinary-gallery-actions">
                <input ref={galleryInputRef} className="cloudinary-file-input" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={(event) => void uploadFiles(event.target.files, 'gallery')} />
                <button type="button" className="admin-primary-btn cloudinary-upload-btn" onClick={() => galleryInputRef.current?.click()} disabled={uploading || saving}>
                  <UploadCloud size={15} /> Upload photos
                </button>
                <button type="button" className="admin-secondary-btn admin-add-photo-btn" onClick={addPhotoUrl} disabled={uploading || saving}><Plus size={15} /> Add URL</button>
              </div>
            </div>
            {form.photoAssets.length === 0 ? (
              <div className="admin-photo-empty"><ImagePlus size={21} /><strong>No gallery photos added yet</strong><span>Upload photos from your computer or add an existing image URL.</span></div>
            ) : (
              <div className="cloudinary-gallery-grid">
                {form.photoAssets.map((photo, index) => (
                  <article className="cloudinary-gallery-item" key={`${photo.publicId || photo.url || 'empty'}-${index}`}>
                    <div className="cloudinary-gallery-image-wrap">
                      {photo.url ? <img src={photo.url} alt={`Gallery photo ${index + 1}`} onError={(event) => { event.currentTarget.style.opacity = '0.25'; }} /> : <div className="cloudinary-gallery-placeholder"><ImagePlus size={20}/></div>}
                      {photo.publicId && <span className="cloudinary-upload-badge">Cloudinary</span>}
                    </div>
                    <div className="cloudinary-gallery-item-controls">
                      <label className="admin-field">
                        <span>Photo {index + 1} URL</span>
                        <input type="url" value={photo.url} onChange={(event) => setPhoto(index, event.target.value)} placeholder="https://..." />
                      </label>
                      <div className="cloudinary-gallery-buttons">
                        <button type="button" className="admin-secondary-btn" onClick={() => makeCover(index)} disabled={!photo.url || photo.url === form.image} title="Use this image as the cover"><Star size={13}/> Make cover</button>
                        <button type="button" className="admin-icon-btn admin-remove-photo-btn" onClick={() => removePhoto(index)} title={`Remove gallery photo ${index + 1}`} aria-label={`Remove gallery photo ${index + 1}`}><Trash2 size={15} /></button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
            <div className="admin-photo-footer">
              <span>{form.photoAssets.filter((photo) => photo.url.trim()).length} gallery photo(s)</span>
              <span>JPG, PNG, WEBP or AVIF · Max 8 MB each · Up to 10 files per upload</span>
            </div>
          </section>

          <section className="admin-editor-section" aria-labelledby="listing-booking-settings-title">
            <div className="admin-editor-section-heading">
              <span className="admin-editor-section-icon"><ImagePlus size={17} /></span>
              <div>
                <h3 id="listing-booking-settings-title">Booking options</h3>
                <p>Adult and child ticket prices by date are managed under Admin → Destination prices. Set the advance and optional pickup/drop pricing here.</p>
              </div>
            </div>
            <div className="admin-form-grid admin-booking-settings-grid">
              <label className="admin-field">Advance amount per guest (₹)
                <input type="number" min="0" step="1" value={form.advancePerPerson} onChange={(event) => setField('advancePerPerson', event.target.value)} required />
                <small className="admin-field-help">The advance is calculated per selected adult or child guest.</small>
              </label>
              <div className="admin-field admin-pickup-setting">
                <span>Pickup & drop availability</span>
                <label className="admin-toggle-card">
                  <input type="checkbox" checked={Boolean(form.pickupDropEnabled)} onChange={(event) => setField('pickupDropEnabled', event.target.checked)} />
                  <span className="admin-toggle-track" aria-hidden="true"><span /></span>
                  <span className="admin-toggle-copy">
                    <strong>{form.pickupDropEnabled ? 'Pickup & drop enabled' : 'Pickup & drop disabled'}</strong>
                    <small>{form.pickupDropEnabled ? 'This option will appear on this listing’s booking page.' : 'The pickup & drop option will be hidden from the public booking page.'}</small>
                  </span>
                </label>
              </div>
              {form.pickupDropEnabled && (
                <label className="admin-field field-full admin-pickup-price-field">Pickup & drop charge per guest (₹)
                  <input type="number" min="0" step="1" value={form.pickupDropPrice} onChange={(event) => setField('pickupDropPrice', event.target.value)} required />
                  <small className="admin-field-help">This amount is added for every adult and child only when the customer selects pickup & drop.</small>
                </label>
              )}
            </div>
          </section>

          <div className="admin-modal-bottom">
            <label className="admin-check-field admin-publish-check"><input type="checkbox" checked={form.enabled} onChange={(event) => setField('enabled', event.target.checked)} /> Show this listing on the public page</label>
            <div className="admin-modal-actions">
              <button type="button" className="admin-secondary-btn" onClick={() => void closeEditor()} disabled={saving || uploading}>Cancel</button>
              <button type="submit" className="admin-primary-btn" disabled={saving || uploading}><Save size={16} /> {uploading ? 'Uploading images…' : saving ? 'Saving…' : item ? 'Save changes' : `Add ${isResort ? 'resort' : 'activity'}`}</button>
            </div>
          </div>
          {item && <p className="admin-modal-note">Changes are saved to the shared MyBestResort database after the server confirms the update.</p>}
        </form>
      </section>
    </div>
  );
}
