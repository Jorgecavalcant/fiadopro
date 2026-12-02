import type { PixSettings } from '../utils/pix';
const API_URL = import.meta.env.VITE_API_URL || 'https://www.fiadopro.com.br/api';
async function request(init?: RequestInit): Promise<PixSettings | null> {
  const response = await fetch(`${API_URL}/users/me/pix`, { credentials: 'include', ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } });
  if (!response.ok) throw new Error(`Não foi possível acessar a configuração Pix (${response.status}).`);
  const data = await response.json();
  return data.pix;
}
export const getPixSettings = (): Promise<PixSettings | null> => request();
export const savePixSettings = (settings: PixSettings): Promise<PixSettings | null> => request({ method: 'PUT', body: JSON.stringify(settings) });
