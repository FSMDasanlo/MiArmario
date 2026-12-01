import { useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { saveGarmentsBulk } from '../services/garments';
import { garmentCategories, type GarmentCategory } from '../types';

export function BulkGarmentForm({ userId, categoryLabels, onClose, onSaved }: {
  userId: string;
  categoryLabels: Record<GarmentCategory, string>;
  onClose: () => void;
  onSaved: (count: number) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<GarmentCategory>('camisetas');
  const [photos, setPhotos] = useState<File[]>([]);
  const [ignored, setIgnored] = useState(0);
  const [failures, setFailures] = useState<Array<{ photo: File; message: string }>>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [progress, setProgress] = useState('');
  const folderInput = useRef<HTMLInputElement>(null);
  const filesInput = useRef<HTMLInputElement>(null);

  function selectFiles(files: FileList | null) {
    if (!files) return;
    const all = Array.from(files);
    const images = all.filter((file) => file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif|svg|tiff?)$/i.test(file.name));
    setPhotos(images);
    setIgnored(all.length - images.length);
    setFailures([]);
    const invalid = images.filter((file) => !/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024);
    setError(!images.length ? 'No se encontraron imágenes en la selección.' : invalid.length
      ? `Estas imágenes no son JPG, PNG o WebP de hasta 5 MB: ${invalid.map((file) => file.webkitRelativePath || file.name).join(', ')}.`
      : '');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Escribe un nombre para las prendas.');
      return;
    }
    if (!photos.length || error) {
      if (!error) setError('Selecciona al menos una imagen.');
      return;
    }
    setSaving(true);
    setAttempted(true);
    setFailures([]);
    setProgress(`Procesando 0 de ${photos.length}…`);
    const failed = await saveGarmentsBulk(userId, {
      name: name.trim(), category, color: '', brand: 'Vintage',
      season: ['todo el año'], style: ['casual'],
    }, photos, (completed, total) => setProgress(`Procesando ${completed} de ${total}…`));
    const saved = photos.length - failed.length;
    setPhotos(failed.map(({ photo }) => photo));
    setFailures(failed);
    setProgress(`Se han guardado ${saved} de ${photos.length} prendas en este intento.`);
    await onSaved(saved);
    setSaving(false);
    if (!failed.length) onClose();
  }

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
    if (!saving && event.target === event.currentTarget) onClose();
  }}>
    <section className="modal-panel garment-modal" role="dialog" aria-modal="true" aria-labelledby="bulk-form-title">
      <div className="modal-header">
        <div><span className="eyebrow">TU ARMARIO DE SIEMPRE</span><h2 id="bulk-form-title">Volcado masivo</h2></div>
        <button type="button" className="icon-button" disabled={saving} onClick={onClose} aria-label="Cerrar"><X size={20} /></button>
      </div>
      <form className="garment-form" onSubmit={(event) => void submit(event)}>
        <p className="import-message">Cada imagen creará una prenda con el mismo nombre y categoría. Marca: Vintage; temporada: todo el año; estilo: casual. El color y el precio quedarán sin indicar.</p>
        <div className="form-grid">
          <label className="field">Nombre de la prenda<input required maxLength={80} value={name} disabled={saving || attempted} onChange={(event) => { setName(event.target.value); if (error === 'Escribe un nombre para las prendas.') setError(''); }} placeholder="Ej. Camiseta" /></label>
          <label className="field">Categoría<select value={category} disabled={saving || attempted} onChange={(event) => setCategory(event.target.value as GarmentCategory)}>{garmentCategories.map((item) => <option key={item} value={item}>{categoryLabels[item]}</option>)}</select></label>
          <div className="field field-wide">
            <span>Imágenes (JPG, PNG o WebP · máx. 5 MB cada una)</span>
            <div className="garment-import-actions">
              <button type="button" className="button-secondary" disabled={saving || attempted} onClick={() => folderInput.current?.click()}>Elegir carpeta</button>
              <button type="button" className="button-secondary" disabled={saving || attempted} onClick={() => filesInput.current?.click()}>Elegir imágenes</button>
              <input ref={(element) => { folderInput.current = element; element?.setAttribute('webkitdirectory', ''); }} className="visually-hidden" type="file" multiple tabIndex={-1} onChange={(event) => { selectFiles(event.target.files); event.target.value = ''; }} />
              <input ref={filesInput} className="visually-hidden" type="file" accept="image/*" multiple tabIndex={-1} onChange={(event) => { selectFiles(event.target.files); event.target.value = ''; }} />
            </div>
            <span>{photos.length} {photos.length === 1 ? 'imagen seleccionada' : 'imágenes seleccionadas'}{ignored > 0 ? ` · ${ignored} archivos no son imágenes y se ignorarán` : ''}</span>
          </div>
        </div>
        {progress && <p className="import-message" role="status">{progress}</p>}
        {error && <div className="notice notice-error" role="alert">{error}</div>}
        {failures.length > 0 && <div className="notice notice-error" role="alert">
          <p>No se pudieron guardar estas imágenes. Reintenta solo las pendientes:</p>
          <ul>{failures.map(({ photo, message }, index) => <li key={index}>{photo.webkitRelativePath || photo.name}: {message}</li>)}</ul>
        </div>}
        <div className="modal-footer">
          <button type="button" className="button-secondary" disabled={saving} onClick={onClose}>{attempted ? 'Cerrar' : 'Cancelar'}</button>
          <button className="button-primary" disabled={saving || !photos.length || Boolean(error)}>{saving ? 'Guardando…' : attempted ? 'Reintentar pendientes' : 'Subir prendas'}</button>
        </div>
      </form>
    </section>
  </div>;
}
