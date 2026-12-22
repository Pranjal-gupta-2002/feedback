import { useState, useEffect } from 'react';

/**
 * Custom hook to debounce any fast-changing value (such as search inputs).
 * When cleared to '', returns '' immediately without waiting for the timer.
 */
export function useDebounce(value, delay = 350) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    if (value === '') {
      return undefined;
    }

    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return value === '' ? '' : debouncedValue;
}

export default useDebounce;
