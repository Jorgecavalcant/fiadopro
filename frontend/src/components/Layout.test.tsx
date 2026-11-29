import { describe, expect, it } from 'vitest';
import { AppView } from '../types';
import { MOBILE_NAV, SIDE_NAV } from './Layout';

describe('navegação principal responsiva', () => {
  it('mantém Início, Clientes, Extrato e Menu no rodapé do celular', () => {
    expect(MOBILE_NAV.map((item) => item.id)).toEqual([
      AppView.DASHBOARD,
      AppView.CUSTOMERS,
      AppView.STATEMENT,
      AppView.MENU,
    ]);
  });

  it('mantém Dividir conta na navegação lateral do desktop', () => {
    expect(SIDE_NAV.map((item) => item.id)).toContain(AppView.SPLIT_BILL);
  });
});
