import { lazy, Suspense, type ComponentProps } from 'react';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { AnatomicalMuscleMap } from './AnatomicalMuscleMap';

const Scene = lazy(() => import('./Exercise3DViewerScene'));
export function Exercise3DViewer(props: ComponentProps<typeof Scene>) {
  const height = props.compact ? 200 : 250;
  const fallback = (
    <AnatomicalMuscleMap
      nome={props.nome}
      grupoPrimario={props.grupoPrimario}
      gruposSinergistas={props.gruposSinergistas}
      cues={props.cues}
      compact={props.compact}
    />
  );
  return (
    <ErrorBoundary fallback={fallback}>
      <Suspense fallback={<div style={{ height }} aria-busy="true" />}>
        <Scene {...props} />
      </Suspense>
    </ErrorBoundary>
  );
}
