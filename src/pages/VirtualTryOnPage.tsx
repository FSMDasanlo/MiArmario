import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { Check, Download, Maximize2, Plus, Shirt, Sparkles, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import mannequinManUrl from '../../img/maniqui_hombre.jpeg';
import mannequinWomanUrl from '../../img/maniqui_mujer.jpeg';
import { useAuth } from '../auth/AuthProvider';
import { Notice, PageHeading } from '../components/AppShell';
import { VirtualTryOnUsage } from '../components/VirtualTryOnUsage';
import { listGarments } from '../services/garments';
import { deleteVirtualImage, deleteVirtualModel, generateCustomVirtualImage, generateVirtualImage, generateWithVirtualModel, listVirtualModels, readHiddenMannequins, readVirtualImage, saveHiddenMannequins, saveVirtualModel, type DefaultMannequin, type VirtualReference } from '../services/virtualTryOn';
import { garmentCategories, type Garment, type GarmentCategory } from '../types';

type ModelChoice = { id: string; label: string; image?: Blob; url?: string; legacy?: 'photo' | 'face' | 'mannequin'; preset?: DefaultMannequin };

function PhotoGarmentPicker({ label, garments, value, disabled, onChange }: {
  label: string;
  garments: Garment[];
  value: string;
  disabled: boolean;
  onChange: (id: string) => void;
}) {
  const [category, setCategory] = useState<GarmentCategory | ''>('');
  const groupName = useId();
  const selected = garments.find((garment) => garment.id === value);
  const filtered = garments.filter((garment) => garment.category === category);

  return (
    <div className="virtual-photo-picker">
      <label className="virtual-select">{label}: categoría
        <select value={category} disabled={disabled} onChange={(event) => {
          setCategory(garmentCategories.find((item) => item === event.target.value) ?? '');
        }}>
          <option value="">Elige una categoría</option>
          {garmentCategories.map((item) => <option key={item} value={item}>{item.charAt(0).toUpperCase() + item.slice(1)}</option>)}
        </select>
      </label>
      {selected && <div className="virtual-picker-summary">
        <span>Seleccionada: <strong>{selected.name}</strong> — {selected.color}</span>
        <button type="button" className="button-secondary" disabled={disabled} onClick={() => onChange('')}>Quitar selección</button>
      </div>}
      {category && (filtered.length ? (
        <fieldset className="choice-field">
          <legend>{label}</legend>
          <div className="garment-picker">
            {filtered.map((garment) => (
              <label key={garment.id} className={`garment-picker-item ${value === garment.id ? 'garment-picker-selected' : ''}`}>
                <input type="radio" name={groupName} disabled={disabled} checked={value === garment.id} onChange={() => onChange(garment.id)} />
                {garment.imageUrl ? <img src={garment.imageUrl} alt="" /> : <span className="picker-placeholder"><Shirt size={17} /></span>}
                <span><strong>{garment.name}</strong><small>{garment.color}</small></span><span className="picker-check"><Check size={14} /></span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : <p className="picker-empty">No hay prendas disponibles en esta categoría.</p>)}
    </div>
  );
}

function useBlobUrl(blob: Blob | null): string {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!blob) {
      setUrl('');
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

function ModelItem({ model, selected, disabled, onSelect, onDelete }: {
  model: ModelChoice;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
  onDelete?: () => void;
}) {
  const blobUrl = useBlobUrl(model.image ?? null);
  return <div className={`virtual-model-item ${selected ? 'virtual-model-selected' : ''}`}>
    <label>
      <input type="radio" name="virtual-model" checked={selected} disabled={disabled} onChange={onSelect} />
      <img src={model.url ?? blobUrl} alt="" />
      <span>{model.label}</span>
    </label>
    {onDelete && <button type="button" className="button-secondary" disabled={disabled} aria-label={`Eliminar ${model.label}`} onClick={onDelete}><Trash2 size={16} /> Eliminar</button>}
  </div>;
}

function message(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function VirtualTryOnPage() {
  const { user } = useAuth();
  const [garments, setGarments] = useState<Garment[]>([]);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [face, setFace] = useState<Blob | null>(null);
  const [mannequin, setMannequin] = useState<Blob | null>(null);
  const [models, setModels] = useState<Array<{ id: string; image: Blob }>>([]);
  const [hiddenMannequins, setHiddenMannequins] = useState<DefaultMannequin[]>([]);
  const [result, setResult] = useState<Blob | null>(null);
  const [garmentId, setGarmentId] = useState('');
  const [additionalGarments, setAdditionalGarments] = useState<{ key: number; id: string }[]>([]);
  const nextGarmentKey = useRef(0);
  const [modelId, setModelId] = useState('');
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const busyRef = useRef(false);
  const resultDialogRef = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [showUsage, setShowUsage] = useState(false);
  const resultUrl = useBlobUrl(result);
  const selected = garments.find((garment) => garment.id === garmentId);
  const photoGarmentIds = [garmentId, ...additionalGarments.map((item) => item.id)].filter(Boolean);
  const modelChoices: ModelChoice[] = [
    ...(!hiddenMannequins.includes('mannequin-man') ? [{ id: 'mannequin-man', label: 'Maniquí hombre', url: mannequinManUrl, preset: 'mannequin-man' as const }] : []),
    ...(!hiddenMannequins.includes('mannequin-woman') ? [{ id: 'mannequin-woman', label: 'Maniquí mujer', url: mannequinWomanUrl, preset: 'mannequin-woman' as const }] : []),
    ...(photo ? [{ id: 'photo', label: 'Fotografía de cuerpo entero', image: photo, legacy: 'photo' as const }] : []),
    ...(face ? [{ id: 'face', label: 'Fotografía de cara', image: face, legacy: 'face' as const }] : []),
    ...(mannequin ? [{ id: 'mannequin', label: 'Tu maniquí', image: mannequin, legacy: 'mannequin' as const }] : []),
    ...models.map((model, index) => ({ ...model, label: `Modelo ${index + 1}` })),
  ];

  useEffect(() => {
    setGarments([]);
    setPhoto(null);
    setFace(null);
    setMannequin(null);
    setModels([]);
    setHiddenMannequins([]);
    setResult(null);
    setModelId('');
    setGarmentId('');
    setAdditionalGarments([]);
    setConsent(false);
    setError('');
    if (!user) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    Promise.all([
      listGarments(user.uid),
      readVirtualImage(user.uid, 'photo'),
      readVirtualImage(user.uid, 'face'),
      readVirtualImage(user.uid, 'mannequin'),
      readVirtualImage(user.uid, 'result'),
      listVirtualModels(user.uid),
      readHiddenMannequins(user.uid),
    ])
      .then(([items, personalPhoto, facePhoto, mannequinPhoto, previousResult, savedModels, hidden]) => {
        if (!active) return;
        setGarments(items.filter((item) => item.imagePath && item.imageUrl));
        setPhoto(personalPhoto);
        setFace(facePhoto);
        setMannequin(mannequinPhoto);
        setResult(previousResult);
        setModels(savedModels);
        setHiddenMannequins(hidden);
      })
      .catch(() => { if (active) setError('No se pudo cargar el vestuario virtual. Comprueba tu conexión e inténtalo de nuevo.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user]);

  async function run(label: string, action: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(label);
    setError('');
    try {
      await action();
    } catch (caught) {
      setError(message(caught, 'No se pudo completar la operación.'));
    } finally {
      busyRef.current = false;
      setBusy('');
    }
  }

  function chooseModel(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !user) return;
    void run('Guardando fotografía…', async () => {
      const model = await saveVirtualModel(user.uid, file);
      setModels((items) => [...items, model]);
      setModelId(model.id);
      setConsent(false);
    });
  }

  function removeImage(name: VirtualReference) {
    const labels: Record<VirtualReference, string> = {
      photo: 'tu fotografía personal',
      face: 'tu fotografía de cara',
      mannequin: 'la fotografía del maniquí',
      result: 'la simulación guardada',
    };
    if (!user || !window.confirm(`¿Eliminar ${labels[name]}?`)) return;
    void run('Eliminando…', async () => {
      await deleteVirtualImage(user.uid, name);
      if (modelId === name) setModelId('');
      if (name === 'photo') {
        setPhoto(null);
        setConsent(false);
      } else if (name === 'face') {
        setFace(null);
        setConsent(false);
      } else if (name === 'mannequin') {
        setMannequin(null);
        setConsent(false);
      } else {
        setResult(null);
      }
    });
  }

  function removeModel(id: string) {
    if (!user || !window.confirm('¿Eliminar esta imagen del modelo?')) return;
    void run('Eliminando…', async () => {
      await deleteVirtualModel(user.uid, id);
      setModels((items) => items.filter((item) => item.id !== id));
      if (modelId === id) setModelId('');
      setConsent(false);
    });
  }

  function changeMannequins(hidden: DefaultMannequin[]) {
    if (!user) return;
    void run('Actualizando modelos…', async () => {
      await saveHiddenMannequins(user.uid, hidden);
      setHiddenMannequins(hidden);
      if (hidden.some((id) => id === modelId)) setModelId('');
      setConsent(false);
    });
  }

  function generate() {
    const [firstGarmentId] = photoGarmentIds;
    const model = modelChoices.find((item) => item.id === modelId);
    if (!user || !model || !garmentId || !firstGarmentId || additionalGarments.some((item) => !item.id) || !consent || busyRef.current) return;
    void run('Generando simulación…', async () => {
      setConsent(false);
      if (model.legacy === 'photo' && photoGarmentIds.length === 1) {
        await generateVirtualImage(user.uid, firstGarmentId);
      } else if (model.legacy) {
        await generateCustomVirtualImage(user.uid, model.legacy === 'photo' ? 'body' : model.legacy, photoGarmentIds);
      } else if (model.url) {
        await generateCustomVirtualImage(user.uid, 'mannequin', photoGarmentIds, model.url);
      } else {
        await generateWithVirtualModel(user.uid, model.id, photoGarmentIds);
      }
      setResult(null);
      let generated: Blob | null;
      try {
        generated = await readVirtualImage(user.uid, 'result');
      } catch {
        throw new Error('La simulación se guardó, pero no se pudo recuperar. Recarga la página antes de volver a intentarlo.');
      }
      if (!generated) throw new Error('La simulación se guardó, pero no se pudo recuperar. Recarga la página antes de volver a intentarlo.');
      setResult(generated);
    });
  }

  return (
    <div className="virtual-page">
      <PageHeading title="Vestuario Virtual" description="Descubre cómo podría quedarte una prenda de tu armario." />
      {error && <Notice>{error}</Notice>}
      {loading ? <div className="loading-panel">Preparando tu vestuario virtual…</div> : !user ? (
        <Notice tone="info">Inicia sesión y configura Firebase para utilizar el vestuario virtual.</Notice>
      ) : (
        <>
          {user.email === 'jesus.samperruiz@gmail.com' && user.emailVerified && (
            <>
              <button className="button-secondary virtual-usage-toggle" aria-expanded={showUsage} onClick={() => setShowUsage((open) => !open)}>
                {showUsage ? 'Cerrar control de pruebas' : 'Control de pruebas'}
              </button>
              {showUsage && <VirtualTryOnUsage userId={user.uid} />}
            </>
          )}
          <div className="virtual-grid">
            <section className="virtual-card">
              <h2>1. Elige un modelo</h2>
              <p>Selecciona una imagen o añade una foto de cara, torso, cuerpo entero o maniquí. JPG, PNG o WebP, hasta 5 MB. Tus imágenes se guardan de forma privada.</p>
              <div className="virtual-models" role="radiogroup" aria-label="Imagen del modelo">
                {modelChoices.map((model) => <ModelItem key={model.id} model={model} selected={model.id === modelId} disabled={Boolean(busy)}
                  onSelect={() => { setModelId(model.id); setConsent(false); }}
                  onDelete={model.legacy ? () => removeImage(model.legacy!) : model.preset ? () => changeMannequins([...hiddenMannequins, model.preset!]) : () => removeModel(model.id)} />)}
              </div>
              <div className="virtual-actions">
                <label className={`button-secondary virtual-upload ${busy ? 'virtual-disabled' : ''}`}>
                  <Plus size={16} /> Añadir imagen
                  <input type="file" accept="image/jpeg,image/png,image/webp" disabled={Boolean(busy)} onChange={chooseModel} />
                </label>
                {hiddenMannequins.length > 0 && <button type="button" className="button-secondary" disabled={Boolean(busy)} onClick={() => changeMannequins([])}>Restaurar maniquíes incluidos</button>}
              </div>
            </section>
            <section className="virtual-card">
              <h2>2. Tu prenda</h2>
              {garments.length ? (
                <>
                  <PhotoGarmentPicker label="Selecciona una prenda" garments={garments.filter((garment) => !additionalGarments.some((item) => item.id === garment.id))} value={garmentId} disabled={Boolean(busy)} onChange={(id) => { setGarmentId(id); setConsent(false); }} />
                  {selected?.imageUrl && <img className="virtual-preview" src={selected.imageUrl} alt={`Fotografía de ${selected.name}`} />}
                  {additionalGarments.map(({ id, key }) => {
                    const selectedIds = photoGarmentIds.filter((selectedId) => selectedId !== id);
                    return <div className="virtual-extra-garment" key={key}>
                      <PhotoGarmentPicker label="Otra prenda" garments={garments.filter((garment) => !selectedIds.includes(garment.id))} value={id} disabled={Boolean(busy)} onChange={(nextId) => { setAdditionalGarments((items) => items.map((item) => item.key === key ? { ...item, id: nextId } : item)); setConsent(false); }} />
                      <button type="button" className="button-secondary" disabled={Boolean(busy)} aria-label="Quitar prenda" onClick={() => { setAdditionalGarments((items) => items.filter((item) => item.key !== key)); setConsent(false); }}><X size={16} /></button>
                    </div>;
                  })}
                  {garmentId && photoGarmentIds.length < 6 && additionalGarments.every((item) => Boolean(item.id)) && <button type="button" className="button-secondary virtual-add-garment" disabled={Boolean(busy)} onClick={() => { const key = nextGarmentKey.current++; setAdditionalGarments((items) => [...items, { key, id: '' }]); setConsent(false); }}><Plus size={16} /> Añadir otra prenda</button>}
                </>
              ) : <p>Añade una prenda con fotografía en <Link to="/armario">Mi armario</Link>.</p>}
            </section>
          </div>
          <section className="virtual-card virtual-consent">
            <h2>3. Tu simulación</h2>
            <p>Para generar esta simulación, MiArmario enviará la imagen del modelo y las prendas seleccionadas a Google Vertex AI. El modelo utilizado procesa las imágenes mediante un endpoint global, por lo que no se garantiza que el procesamiento se realice en España o dentro de la Unión Europea. La imagen generada es orientativa y no garantiza la talla ni el ajuste real.</p>
            <p>Cada intento puede generar costes. Una nueva simulación sustituirá el resultado guardado anterior.</p>
            <label className="virtual-checkbox"><input type="checkbox" checked={consent} disabled={Boolean(busy)} onChange={(event) => setConsent(event.target.checked)} /> Acepto el envío de la imagen del modelo y las prendas seleccionadas a Google Vertex AI para esta simulación.</label>
            <button className="button-primary" disabled={Boolean(busy) || !modelId || !garmentId || !photoGarmentIds.length || additionalGarments.some((item) => !item.id) || !consent} onClick={generate}>
              {busy === 'Generando simulación…' ? <span className="button-spinner" /> : <Sparkles size={17} />}
              {busy || 'Probar cómo me queda'}
            </button>
          </section>
          {resultUrl && (
            <section className="virtual-card virtual-result" aria-live="polite">
              <h2>Simulación orientativa generada por IA</h2>
              <img className="virtual-preview" src={resultUrl} alt="Simulación orientativa generada por IA" />
              <div className="virtual-actions">
                <button className="button-secondary" onClick={() => resultDialogRef.current?.showModal()}><Maximize2 size={16} /> Ampliar</button>
                <a className="button-secondary" href={resultUrl} download={`simulacion.${result?.type === 'image/jpeg' ? 'jpg' : result?.type === 'image/webp' ? 'webp' : 'png'}`}><Download size={16} /> Descargar</a>
                <button className="button-secondary" disabled={Boolean(busy)} onClick={() => removeImage('result')}><Trash2 size={16} /> Eliminar</button>
              </div>
              <dialog ref={resultDialogRef} className="modal-panel virtual-image-dialog" aria-labelledby="virtual-image-title">
                <div className="modal-header">
                  <h2 id="virtual-image-title">Simulación ampliada</h2>
                  <button className="icon-button" onClick={() => resultDialogRef.current?.close()} aria-label="Cerrar"><X size={20} /></button>
                </div>
                <img src={resultUrl} alt="Simulación orientativa generada por IA" />
              </dialog>
            </section>
          )}
        </>
      )}
    </div>
  );
}
