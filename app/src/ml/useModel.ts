import { useEffect, useState } from 'react';
import { embeddings, type ModelStatus } from './client';

export function useModelStatus(): ModelStatus {
  const [status, setStatus] = useState(embeddings.status);
  useEffect(() => embeddings.subscribe(setStatus), []);
  return status;
}
