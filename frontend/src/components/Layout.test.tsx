import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { AppView } from '../types';
import { MOBILE_NAV, SIDE_NAV } from './Layout';
import { getViewTitle } from '../utils/viewTitles';

const layoutCss = postcss.parse(
  readFileSync(new URL('./ui/ui.css', import.meta.url), 'utf8'),
);

function declarations(selector: string, media?: string) {
  const result: Record<string, string> = {};
  layoutCss.walkRules(selector, (rule) => {
    const parentMedia = rule.parent?.type === 'atrule' ? rule.parent.params : undefined;
    if (parentMedia === media) {
      rule.walkDecls((declaration) => {
        result[declaration.prop] = declaration.value;
      });
    }
  });
  return result;
}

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

  it('localiza títulos das subtelas quando o idioma é inglês', () => {
    expect(getViewTitle(AppView.TO_PAY, 'en')).toBe('Money to return');
    expect(getViewTitle(AppView.PROFILE, 'en')).toBe('My account');
    expect(getViewTitle(AppView.TO_PAY, 'pt-BR')).toBe('Dinheiro a devolver');
  });

  it('mantém a área rolável acima da barra inferior em retrato e paisagem', () => {
    expect(declarations('.fp-shell')['flex-direction']).toBe('column');
    expect(declarations('.fp-main').flex).toBe('1');
    expect(declarations('.fp-scroll').flex).toBe('1');
    expect(declarations('.fp-scroll')['padding-bottom']).toBe('24px');
    expect(declarations('.fp-tabbar').position).toBe('relative');
    expect(declarations('.fp-tabbar').height).toContain('env(safe-area-inset-bottom)');

    const landscape = declarations('.fp-scroll', '(max-height: 520px) and (orientation: landscape)');
    expect(landscape['padding-bottom']).toBe('24px');
    expect(landscape['scroll-padding-bottom']).toBe('24px');
  });
});
