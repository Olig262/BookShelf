import { useEffect, useRef } from 'react';

// Запросы экрана отменяются при выходе: поздний ответ не восстанавливает старую полку.
export function useApiScope() {
  const scope = useRef(new AbortController());
  useEffect(() => {
    scope.current = new AbortController();
    return () => scope.current.abort();
  }, []);
  return scope;
}
