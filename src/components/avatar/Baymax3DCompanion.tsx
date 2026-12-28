import {lazy, Suspense, type ComponentProps} from 'react';

const Scene = lazy(() => import('./Baymax3DCompanionScene'));
export function Baymax3DCompanion(props: ComponentProps<typeof Scene>) {
  const height = props.compact ? 136 : 210;
  return <Suspense fallback={<div style={{height}} aria-busy="true"/>}><Scene {...props}/></Suspense>;
}
