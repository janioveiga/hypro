import { useState } from 'react';
import { Search, Dumbbell } from 'lucide-react';
import { searchCatalog, muscles, equipment } from './catalog';
export default function Library() {
  const [query, setQuery] = useState('');
  const items = searchCatalog(query);
  return (
    <div className="library-scroll">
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
      <div className="library-count">
        <span role="status">
          {items.length === 0
            ? 'Nenhum exercício encontrado'
            : items.length === 1
              ? '1 exercício'
              : items.length + ' exercícios'}
        </span>
        {query && (
          <button type="button" onClick={() => setQuery('')}>
            Limpar
          </button>
        )}
      </div>
      <ul className="library-grid">
        {items.map((item) => (
          <li key={item.exercicio_id}>
            <div className="library-card">
              <Dumbbell aria-hidden size={20} />
              <span>
                <strong>{item.nome}</strong>
                <small>
                  {muscles[item.grupo_primario]} · {equipment[item.equipamento]}
                </small>
              </span>
              {item.possui_modelo_3d && <b>3D</b>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
