import { lazy, Suspense, type ComponentProps } from 'react';
import { ErrorBoundary } from '@/components/ErrorBoundary';

const Scene = lazy(() => import('./Baymax3DCompanionScene'));
export function Baymax3DCompanion(props: ComponentProps<typeof Scene>) {
  const height = props.compact ? 136 : 210;
  const fallback = <div style={{ height }} aria-busy="true" />;
  return (
    <ErrorBoundary fallback={<div style={{ height }} aria-hidden="true" />}>
      <Suspense fallback={fallback}>
        <Scene {...props} />
      </Suspense>
    </ErrorBoundary>
  );
}
