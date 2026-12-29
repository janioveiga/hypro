import { useBayGymStore } from '@/state/useBayGymStore';
import './library.css';
import { ExerciseLog } from './ExerciseLog';
import { Exercise3DViewer } from '../viewer3d/Exercise3DViewer';
import type { ExerciseCatalogItem } from '@/core/types/catalog';
import { Choice } from '../Choice';
import { useState, useLayoutEffect, useRef } from 'react';
import { Search, Dumbbell, ArrowLeft } from 'lucide-react';
import { searchCatalog, muscles, equipment } from './catalog';
export default function Library() {
  const go = useBayGymStore((s) => s.setActiveTab);
  const originTab = useBayGymStore((s) => s.libraryOrigin?.tab ?? 'treino');
  const position = useRef(0);
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('');
  const [gear, setGear] = useState('');
  const items = searchCatalog(query, muscle, gear);
  const [selected, select] = useState<ExerciseCatalogItem | null>(null);
  const origin = useRef<HTMLButtonElement | null>(null);
  const back = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (selected) {
      document.documentElement.scrollTop = 0;
      back.current?.focus({ preventScroll: true });
    } else if (origin.current) {
      document.documentElement.scrollTop = position.current;
      origin.current.focus({ preventScroll: true });
    }
  }, [selected]);
  return (
    <section className="library-page" aria-label="Biblioteca de exercícios">
      <header className="library-bar">
        <button
          type="button"
          aria-label="Voltar à página anterior"
          onClick={() => go(originTab)}
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="font-display">Biblioteca de exercícios</h1>
      </header>
      {selected && (
        <div className="library-scroll">
          <button
            type="button"
            className="library-back"
            ref={back}
            onClick={() => select(null)}
          >
            <ArrowLeft size={18} />
            Voltar à lista
          </button>
          <section className="library-detail">
            <h3>{selected.nome}</h3>
            <p>
              {muscles[selected.grupo_primario]} ·{' '}
              {equipment[selected.equipamento]}
            </p>
            <p>{selected.cues_padrao}</p>
            <Demonstration item={selected} />
          </section>
          <ExerciseLog id={selected.exercicio_id} />
        </div>
      )}
      <div className="library-scroll" hidden={!!selected}>
        <label className="library-search">
          <Search size={19} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar exercício"
            aria-label="Buscar exercício"
          />
        </label>
        <div className="library-filters">
          <Choice
            aria-label="Músculo principal"
            value={muscle}
            onChange={(e) => setMuscle(e.target.value)}
          >
            <option value="">Todos os grupos</option>
            {Object.entries(muscles).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Choice>
          <Choice
            aria-label="Equipamento"
            value={gear}
            onChange={(e) => setGear(e.target.value)}
          >
            <option value="">Todos os equipamentos</option>
            {Object.entries(equipment).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Choice>
        </div>
        <div className="library-count">
          <span role="status">
            {items.length === 0
              ? 'Nenhum exercício encontrado'
              : items.length === 1
                ? '1 exercício'
                : items.length + ' exercícios'}
          </span>
          {(query || muscle || gear) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setMuscle('');
                setGear('');
              }}
            >
              Limpar
            </button>
          )}
        </div>
        <ul className="library-grid">
          {items.map((item) => (
            <li key={item.exercicio_id}>
              <button
                type="button"
                className="library-card"
                onClick={(e) => {
                  position.current = document.documentElement.scrollTop;
                  origin.current = e.currentTarget;
                  select(item);
                }}
              >
                <Dumbbell aria-hidden size={20} />
                <span>
                  <strong>{item.nome}</strong>
                  <small>
                    {muscles[item.grupo_primario]} ·{' '}
                    {equipment[item.equipamento]}
                  </small>
                </span>
                {item.possui_modelo_3d && <b>3D</b>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Demonstration({ item }: { item: ExerciseCatalogItem }) {
  const [show, setShow] = useState(false);
  return (
    <details onToggle={(event) => setShow(event.currentTarget.open)}>
      <summary>{item.possui_modelo_3d ? 'Modelo 3D' : 'Mapa muscular'}</summary>
      {show && (
        <Exercise3DViewer
          exercicioId={item.exercicio_id}
          nome={item.nome}
          grupoPrimario={item.grupo_primario}
          gruposSinergistas={item.grupos_sinergistas}
          compact
        />
      )}
    </details>
  );
}
