import { useContext } from 'react';
import { PwaContext } from '../context/contexts';

export const usePwa = () => {
  const context = useContext(PwaContext);
  if (!context) {
    throw new Error('usePwa must be used within a PwaProvider');
  }
  return context;
};

export default usePwa;
