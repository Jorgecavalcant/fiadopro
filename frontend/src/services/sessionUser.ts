import type { User } from '../types';

type AuthUserPayload = {
  id?: string;
  full_name?: string | null;
  email?: string;
  role?: string;
  registration_data?: import('../types').RegistrationData | null;
  has_password?: boolean;
  phone?: string | null;
  address?: string | null;
  pix_key?: string | null;
  default_interest_rate?: number | string | null;
  avatar_url?: string | null;
};

export function mapAuthUser(user: AuthUserPayload, fallbackPhone?: string): User {
  return {
    id: user.id ?? '',
    name: user.full_name || user.email || '',
    email: user.email ?? '',
    role: user.role === 'admin' ? 'admin' : 'user',
    registrationData: user.registration_data ?? undefined,
    hasPassword: typeof user.has_password === 'boolean' ? user.has_password : undefined,
    phone: user.phone || fallbackPhone || undefined,
    address: user.address ?? undefined,
    pixKey: user.pix_key ?? undefined,
    defaultInterestRate: user.default_interest_rate == null ? undefined : Number(user.default_interest_rate),
    avatar: user.avatar_url ?? undefined,
  };
}
