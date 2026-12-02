/**
 * @vitest-environment happy-dom
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ArrowDownLeft, Undo2, Users } from 'lucide-react';
import { AppView } from '../../types';
import Layout from '../Layout';
import { Button } from './Button';
import { Chip } from './Chip';
import { ListRow } from './ListRow';
import { Notice } from './Notice';
import { PageHeader } from './PageHeader';
import { QuickAction } from './QuickAction';
import { SearchField } from './SearchField';

let root: Root | undefined;

afterEach(() => {
  root?.unmount();
  document.body.innerHTML = '';
});

function render(node: React.ReactNode) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root?.render(node);
  });
  return host;
}

describe('componentes da base visual', () => {
  it('mostra botão, lista, aviso, chip e busca sem cortar o rótulo', () => {
    render(
      <div>
        <Button>Salvar</Button>
        <ListRow icon={Users} title="TESTE Ana" subtitle="Te deve" amount="R$ 10,00" />
        <Notice title="Você deve R$ 10,00 a este cliente">Use Devolver ou Abater.</Notice>
        <Chip label="30 dias" selected />
        <SearchField value="" onChange={() => undefined} label="Buscar" />
        <QuickAction icon={ArrowDownLeft} label="Me pagaram" />
        <QuickAction icon={Undo2} label="Devolver" />
        <QuickAction icon={Users} label="Dividir" />
        <PageHeader title="TESTE Ana" onBack={() => undefined} />
      </div>,
    );

    const text = document.body.textContent ?? '';
    expect(text).toContain('Salvar');
    expect(text).toContain('TESTE Ana');
    expect(text).toContain('Use Devolver ou Abater.');
    expect(text).toContain('30 dias');
    expect(text).toContain('Me pagaram');
    expect(text).toContain('Devolver');
    expect(text).toContain('Dividir');
    expect(document.querySelector('.fp-notice button')).toBeNull();
    expect(document.querySelector('.fp-page-head')?.textContent).not.toContain('Voltar');
    expect(document.querySelectorAll('.fp-quick-label').length).toBe(3);
  });

  it('aplica tone debt/paid nos atalhos Me deve e Me pagaram', () => {
    render(
      <div>
        <QuickAction icon={ArrowDownLeft} label="Me deve" tone="debt" />
        <QuickAction icon={ArrowDownLeft} label="Me pagaram" tone="paid" />
      </div>,
    );

    const text = document.body.textContent ?? '';
    expect(text).toContain('Me deve');
    expect(text).toContain('Me pagaram');
    expect(document.querySelector('.fp-quick-pill--debt')).toBeTruthy();
    expect(document.querySelector('.fp-quick-pill--paid')).toBeTruthy();
    expect(document.querySelector('.fp-quick[aria-label="Me deve"]')).toBeTruthy();
    expect(document.querySelector('.fp-quick[aria-label="Me pagaram"]')).toBeTruthy();
  });

  it('a navegação tem Clientes e Dividir conta, com ícones diferentes', () => {
    const onQuickAdd = vi.fn();
    render(
      <Layout
        activeView={AppView.DASHBOARD}
        setActiveView={() => undefined}
        language="pt-BR"
        setLanguage={() => undefined}
        isPro={false}
        onUpgrade={() => undefined}
        user={{ id: '1', name: 'TESTE Ana', email: 'teste.ana@example.test' }}
        onLogout={() => undefined}
        onQuickAdd={onQuickAdd}
      >
        <p>conteúdo</p>
      </Layout>,
    );

    const tabs = [...document.querySelectorAll('.fp-tabbar button')].map((button) => button.textContent);
    const side = [...document.querySelectorAll('.fp-side button')].map((button) => button.textContent);
    expect(tabs).toEqual(['Início', 'Clientes', '', 'Extrato', 'Mais']);
    const add = document.querySelector<HTMLButtonElement>('.fp-tabbar [aria-label="Acesso rápido"]');
    act(() => add?.click());
    expect(onQuickAdd).toHaveBeenCalledOnce();
    expect(side).toEqual(['Início', 'Clientes', 'Dividir conta', 'Extrato', 'Menu', 'Acesso rápido']);
    const icons = [...document.querySelectorAll('.fp-side button svg')].map((icon) => icon.innerHTML);
    expect(new Set(icons).size).toBe(icons.length);
    const split = [...document.querySelectorAll('.fp-side button')].find((button) => button.textContent === 'Dividir conta') as HTMLButtonElement;
    let opened: string | undefined;
    root?.unmount();
    document.body.innerHTML = '';
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
      root?.render(
        <Layout
          activeView={AppView.DASHBOARD}
          setActiveView={(view) => {
            opened = view;
          }}
          language="pt-BR"
          setLanguage={() => undefined}
          isPro={false}
          onUpgrade={() => undefined}
          user={{ id: '1', name: 'TESTE Ana', email: 'teste.ana@example.test' }}
          onLogout={() => undefined}
        >
          <p>conteúdo</p>
        </Layout>,
      );
    });
    const again = [...document.querySelectorAll('.fp-side button')].find((button) => button.textContent === 'Dividir conta') as HTMLButtonElement;
    act(() => {
      again.click();
    });
    expect(opened).toBe(AppView.SPLIT_BILL);
    expect(split).toBeTruthy();
  });
});
