import {lazy, Suspense, type ComponentProps} from 'react';

const Scene = lazy(() => import('./Exercise3DViewerScene'));
export function Exercise3DViewer(props: ComponentProps<typeof Scene>) {
  const height = props.compact ? 200 : 250;
  return <Suspense fallback={<div style={{height}} aria-busy="true"/>}><Scene {...props}/></Suspense>;
}
