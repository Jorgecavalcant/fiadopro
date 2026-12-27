import { describe, expect, it } from 'vitest';
import { mapAuthUser } from './sessionUser';
import { needsPhoneCompletion } from '../components/CompleteSignupGate';

describe('mapAuthUser', () => {
  it('preserves the phone and profile fields from email login for the signup gate', () => {
    const user = mapAuthUser({
      id: 'user-1',
      full_name: 'Pessoa',
      email: 'pessoa@example.com',
      role: 'user',
      has_password: true,
      phone: '11987654321',
    });
    expect(user.phone).toBe('11987654321');
    expect(needsPhoneCompletion(user)).toBe(false);
  });

  it('uses the supplied phone when the auth payload omits it', () => {
    expect(mapAuthUser({ id: 'user-1', email: 'pessoa@example.com' }, '11987654321').phone).toBe(
      '11987654321',
    );
  });

  it('maps server persisted address and default interest rate into the session user', () => {
    const user = mapAuthUser({
      id: 'user-1', email: 'pessoa@example.com', full_name: 'Pessoa',
      address: 'Rua A, 10', pix_key: 'pix@example.com', default_interest_rate: '4.25',
    });
    expect(user).toMatchObject({ address: 'Rua A, 10', pixKey: 'pix@example.com', defaultInterestRate: 4.25 });
  });
});
