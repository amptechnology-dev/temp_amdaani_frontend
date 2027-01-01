import React, { createContext, useContext, useEffect, useRef } from 'react';
import { View } from 'react-native';

export const Targets = createContext(null);

// Keep refs local to the route, including when several copies are on the stack.
export function TourTarget({ hint, targetRef, as: Component = View, ...props }) {
  const targets = useContext(Targets);
  const localRef = useRef(null);
  const ref = targetRef || localRef;
  useEffect(() => {
    if (!targets || !hint) return;
    targets.set(ref, hint);
    return () => {
      targets.delete(ref);
    };
  }, [targets, hint, ref]);
  return <Component {...props} collapsable={false} ref={ref} />;
}
