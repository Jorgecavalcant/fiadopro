export const API_URL = import.meta.env.VITE_API_URL || 'https://www.fiadopro.com.br/api';

export function apiUrl(path: string): string {
  return `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;
}
