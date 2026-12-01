import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { Search, SlidersHorizontal, Shirt, Pencil, Trash2, ImageOff, Sparkles, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, MobileAddButton, Notice, PrimaryButton } from '../components/AppShell';
import { GarmentForm } from '../components/GarmentForm';
import { BulkGarmentForm } from '../components/BulkGarmentForm';
import { useAuth } from '../auth/AuthProvider';
import { firebaseConfigured } from '../firebase/client';
import { listGarments, removeGarment, saveGarment } from '../services/garments';
import { garmentCategories, type Garment, type GarmentCategory } from '../types';

const categoryLabels: Record<GarmentCategory, string> = {
  camisetas: 'Camisetas', camisas: 'Camisas', pantalones: 'Pantalones', vestidos: 'Vestidos',
  chaquetas: 'Chaquetas', abrigos: 'Abrigos', calzado: 'Calzado', complementos: 'Complementos',
};
const colorSwatches: Record<string, string> = {
  negro: '#25262a', blanco: '#f5f2e9', gris: '#999b9d', rojo: '#c54b55',
  azul: '#4e6f9d', 'azul marino': '#263b5b', verde: '#6f8e71', beige: '#c7b695',
  marrón: '#806044', rosa: '#d58ea1', amarillo: '#e5c763', naranja: '#d98952',
  morado: '#8a72a3', crema: '#ede5d0',
};

function colorSwatch(color: string) {
  const normalized = color.trim().toLocaleLowerCase('es');
  if (/^#[0-9a-f]{3,8}$/i.test(normalized)) return normalized;
  return colorSwatches[normalized] ?? '#c6a9a0';
}

function GarmentCard({ garment, onEdit, onRemove, carousel }: {
  garment: Garment;
  onEdit: (garment: Garment) => void;
  onRemove: (garment: Garment) => void;
  carousel?: { direction: 'next' | 'previous' | null; controls: ReactNode };
}) {
  const photo = garment.imageUrl ? <img src={garment.imageUrl} alt={garment.name} loading="lazy" /> : <div className="garment-photo-placeholder"><ImageOff size={25} /><span>Sin fotografía</span></div>;
  return <article className="garment-card">
    <div className="garment-photo">
      {carousel ? <div key={garment.id} className={`wardrobe-carousel-slide ${carousel.direction ? `slide-${carousel.direction}` : ''}`}>{photo}</div> : photo}
      {carousel?.controls}
      <span className="garment-category">{categoryLabels[garment.category]}</span>
      <div className="garment-actions"><button onClick={() => onEdit(garment)} aria-label={`Editar ${garment.name}`}><Pencil size={15} /></button><button onClick={() => onRemove(garment)} aria-label={`Eliminar ${garment.name}`}><Trash2 size={15} /></button></div>
    </div>
    <div className="garment-info"><div><h3>{garment.name}</h3><p>{garment.brand || garment.color}</p>{garment.price !== undefined && <p>{garment.price.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })}</p>}</div>{garment.color && <span className="color-swatch" title={garment.color}><i style={{ backgroundColor: colorSwatch(garment.color) }} />{garment.color}</span>}</div>
    <div className="garment-tags">{garment.style.slice(0, 3).map((tag) => <span key={tag}>{tag}</span>)}{garment.season.slice(0, 1).map((tag) => <span key={tag} className="season-tag"><Sparkles size={11} />{tag}</span>)}</div>
  </article>;
}

export function WardrobePage() {
  const { user } = useAuth();
  const [garments, setGarments] = useState<Garment[]>([]);
  const [category, setCategory] = useState<GarmentCategory | 'todas'>('todas');
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'grid' | 'carousel'>('grid');
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [carouselDirection, setCarouselDirection] = useState<'next' | 'previous' | null>(null);
  const [editing, setEditing] = useState<Garment>();
  const [formOpen, setFormOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkMessage, setBulkMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(user));
  const searchInput = useRef<HTMLInputElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      setGarments(await listGarments(user.uid));
      setError('');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar el armario.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInput.current?.focus();
      }
    }
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);

  const filtered = useMemo(() => garments.filter((garment) => {
    const matchesCategory = category === 'todas' || garment.category === category;
    const query = search.trim().toLocaleLowerCase('es');
    const matchesSearch = !query || [garment.name, garment.color, garment.brand, ...garment.style].join(' ').toLocaleLowerCase('es').includes(query);
    return matchesCategory && matchesSearch;
  }), [category, garments, search]);
  const currentIndex = Math.min(carouselIndex, Math.max(0, filtered.length - 1));

  useEffect(() => {
    setCarouselIndex((index) => Math.min(index, Math.max(0, filtered.length - 1)));
  }, [filtered.length]);

  async function save(input: Parameters<typeof saveGarment>[1], photo?: File) {
    if (!user) return;
    await saveGarment(user.uid, input, editing?.id, photo);
    setFormOpen(false);
    setEditing(undefined);
    await refresh();
  }

  async function remove(garment: Garment) {
    if (!user || !window.confirm(`¿Eliminar «${garment.name}» de tu armario?`)) return;
    try {
      await removeGarment(user.uid, garment);
      setGarments((items) => items.filter((item) => item.id !== garment.id));
      setError('');
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : 'No se pudo eliminar la prenda.');
    }
  }

  function startEdit(garment?: Garment) {
    setEditing(garment);
    setFormOpen(true);
  }

  function moveCarousel(direction: 'next' | 'previous') {
    const nextIndex = currentIndex + (direction === 'next' ? 1 : -1);
    if (nextIndex < 0 || nextIndex >= filtered.length) return;
    setCarouselDirection(direction);
    setCarouselIndex(nextIndex);
  }

  function startSwipe(event: TouchEvent<HTMLElement>) {
    const touch = event.touches.length === 1 ? event.touches[0] : null;
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  }

  function endSwipe(event: TouchEvent<HTMLElement>) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || event.touches.length !== 0 || event.changedTouches.length !== 1) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      moveCarousel(dx < 0 ? 'next' : 'previous');
    }
  }

  return (
    <div className="wardrobe-page">
      <div className="page-heading wardrobe-heading">
        <div className="wardrobe-heading-title">
          <h1>Mi armario</h1>
          <div className="wardrobe-view-toggle" role="group" aria-label="Vista del armario">
            <button type="button" aria-pressed={view === 'grid'} onClick={() => setView('grid')}>Viñetas</button>
            <button type="button" aria-pressed={view === 'carousel'} onClick={() => setView('carousel')}>Carrusel</button>
          </div>
        </div>
        <div className="wardrobe-heading-actions">
          <button type="button" className="button-secondary" onClick={() => { setBulkMessage(''); setBulkOpen(true); }} disabled={!user}>Volcado masivo</button>
          <PrimaryButton onClick={() => startEdit()} disabled={!user}>Añadir prenda</PrimaryButton>
        </div>
      </div>
      {error && <Notice>{error}</Notice>}
      {bulkMessage && <p className="import-message" role="status">{bulkMessage}</p>}
      <div className="wardrobe-toolbar">
        <label className="search-box"><Search size={18} /><input ref={searchInput} value={search} onChange={(event) => { setSearch(event.target.value); setCarouselIndex(0); setCarouselDirection(null); }} placeholder="Busca por nombre, color o estilo…" aria-label="Buscar prendas" aria-keyshortcuts="Control+K Meta+K" /><kbd>Ctrl K</kbd></label>
        <label className="filter-select"><SlidersHorizontal size={16} /><select value={category} onChange={(event) => { setCategory(event.target.value as GarmentCategory | 'todas'); setCarouselIndex(0); setCarouselDirection(null); }} aria-label="Filtrar por categoría"><option value="todas">Todas las categorías</option>{garmentCategories.map((item) => <option key={item} value={item}>{categoryLabels[item]}</option>)}</select></label>
        <span className="result-count">{filtered.length} {filtered.length === 1 ? 'prenda' : 'prendas'}</span>
      </div>
      {loading ? <div className="loading-panel">Abriendo tu armario…</div> : filtered.length ? view === 'grid' ? (
        <div className="garment-grid">
          {filtered.map((garment) => <GarmentCard key={garment.id} garment={garment} onEdit={startEdit} onRemove={(item) => void remove(item)} />)}
        </div>
      ) : (
        <section className="wardrobe-carousel" aria-label="Carrusel de prendas" aria-roledescription="carrusel" onTouchStart={startSwipe} onTouchEnd={endSwipe} onTouchCancel={() => { touchStart.current = null; }}>
          <GarmentCard garment={filtered[currentIndex]} onEdit={startEdit} onRemove={(item) => void remove(item)} carousel={{ direction: carouselDirection, controls: <>
            <button type="button" className="wardrobe-carousel-arrow carousel-arrow-previous" onClick={() => moveCarousel('previous')} disabled={currentIndex === 0} aria-label="Prenda anterior"><ChevronLeft size={22} /></button>
            <button type="button" className="wardrobe-carousel-arrow carousel-arrow-next" onClick={() => moveCarousel('next')} disabled={currentIndex === filtered.length - 1} aria-label="Prenda siguiente"><ChevronRight size={22} /></button>
          </> }} />
          <div className="wardrobe-carousel-controls">
            <span aria-live="polite">{currentIndex + 1} / {filtered.length} · {filtered[currentIndex].name}</span>
            {filtered.length > 1 && <span className="wardrobe-carousel-swipe-hint">Desliza para cambiar de prenda</span>}
          </div>
        </section>
      ) : (
        <EmptyState
          icon={<Shirt size={25} />}
          title={search || category !== 'todas' ? 'No encontramos prendas' : 'Tu armario empieza aquí'}
          body={search || category !== 'todas' ? 'Prueba con otro término o categoría.' : 'Añade tus prendas y tendrás todo listo para combinar, consultar y volver a descubrir.'}
          action={!search && category === 'todas' ? <PrimaryButton onClick={() => startEdit()} disabled={!user}>Añadir primera prenda</PrimaryButton> : undefined}
        />
      )}
      {!firebaseConfigured && <div className="inline-hint">Conecta Firebase para guardar prendas y fotografías en tu cuenta. <Link to="/acceso">Ver cómo configurarlo</Link></div>}
      {user && !formOpen && !bulkOpen && <MobileAddButton onClick={() => startEdit()} />}
      {formOpen && <GarmentForm garment={editing} onClose={() => { setFormOpen(false); setEditing(undefined); }} onSave={save} />}
      {bulkOpen && user && <BulkGarmentForm userId={user.uid} categoryLabels={categoryLabels} onClose={() => setBulkOpen(false)} onSaved={async (count) => {
        await refresh();
        if (count) setBulkMessage(`Se han añadido ${count} ${count === 1 ? 'prenda' : 'prendas'} al armario.`);
      }} />}
    </div>
  );
}
