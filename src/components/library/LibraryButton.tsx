import { lazy, Suspense, useRef, useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { exitMenu, motionMs } from '../movement';
import './library.css';

const Library = lazy(() => import('./Library'));
export function LibraryButton() {
  const dialog = useRef<HTMLDialogElement>(null);
  const closing = useRef(false);
  const [open, setOpen] = useState(false);
  function close() {
    const el = dialog.current;
    if (!el?.open || closing.current) return;
    closing.current = true;
    if (typeof el.animate === 'function' && motionMs('menu')) {
      const finish = () => el.close();
      const exit = exitMenu(el);
      exit.onfinish = exit.oncancel = finish;
    } else el.close();
  }
  return (
    <>
      <button
        type="button"
        className="bay-btn bay-btn-primary"
        aria-haspopup="dialog"
        aria-label="Biblioteca de exercícios"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <BookOpen size={19} />
        Biblioteca
      </button>
      <dialog
        ref={dialog}
        className="exercise-library"
        aria-label="Biblioteca de exercícios"
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onClose={() => {
          closing.current = false;
          setOpen(false);
        }}
      >
        <div className="library-bar">
          <h2>Biblioteca de exercícios</h2>
          <button type="button" aria-label="Fechar biblioteca" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {open && (
          <Suspense fallback={<p role="status">Abrindo biblioteca…</p>}>
            <Library />
          </Suspense>
        )}
      </dialog>
    </>
  );
}
