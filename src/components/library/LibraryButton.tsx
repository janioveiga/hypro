import { BookOpen } from 'lucide-react';
import { useBayGymStore } from '@/state/useBayGymStore';
import './library.css';

export function LibraryButton() {
  const go = useBayGymStore((s) => s.setActiveTab);
  return (
    <button
      type="button"
      className="bay-btn bay-btn-primary"
      aria-label="Biblioteca de exercícios"
      onClick={() => go('biblioteca')}
    >
      <BookOpen size={19} />
      Biblioteca
    </button>
  );
}
