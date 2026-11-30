import React from 'react';
import { isAndroidApp } from '../utils/androidStore';

const HelpView = () => {
  const [activeSection, setActiveSection] = React.useState<'manual' | 'faq' | 'support'>('manual');
  const [helpSearch, setHelpSearch] = React.useState('');
  const [helpTopic, setHelpTopic] = React.useState('Todos');

  const manualItems = [
    {
      title: 'Menu',
      content:
        'No celular, a barra de baixo mostra Início, Clientes, Extrato e Menu. No computador, a lateral também tem Dividir conta. No Menu, encontre as opções nos grupos Conta, Movimento, Análises e Ajuda. Dinheiro a devolver mostra os saldos que você precisa devolver.',
    },
    {
      title: 'Cadastrar cliente',
      content:
        'Abra Clientes e toque em Novo cliente. Preencha nome e telefone. O cadastro é enviado ao servidor e fica disponível na sua conta.',
    },
    {
      title: 'Me devem',
      content:
        'No perfil do cliente, toque em Me devem. Informe o valor e a descrição. A dívida desse cliente aumenta.',
    },
    {
      title: 'Recebi',
      content:
        'Quando o cliente pagar, abra o perfil e toque em Recebi. Informe o valor e a forma: Pix, cartão de crédito, cartão de débito ou compensação.',
    },
    {
      title: 'Abatimento',
      content:
        'Toque em Abatimento quando o pagamento for serviço, troca ou produto. Descreva o que entrou. O valor sai da dívida.',
    },
    {
      title: 'Devolução',
      content:
        'No perfil, toque em Devolução e informe o valor. Se você deve a este cliente, o aviso pede para usar Devolução ou Abatimento. Devolver tudo e Abater tudo preenchem o valor que zera o saldo. Esse cliente aparece em Dinheiro a devolver.',
    },
    {
      title: 'Pontualidade do cliente',
      content:
        'A pontualidade desta conta sai do histórico de pagamento. Quem paga em dia aparece melhor.',
    },
    {
      title: 'Compra parcelada',
      content:
        'Em Me deve, marque Compra parcelada. Escolha de 2 a 24 parcelas. Se quiser, marque Cobrar juros compostos.',
    },
    {
      title: 'Dividir Conta',
      content:
        'Abra Dividir conta e toque em Novo evento. Use Adicionar Item e Adicionar cliente. Toque no nome do item, embaixo de cada cliente, para marcar o que ele consumiu. Dividir igualmente entre todos marca todos os itens para todos os clientes. O vencimento é opcional. Se ficar em branco, a dívida fica sem vencimento. Toque em Confirmar Divisão para lançar.',
    },
    {
      title: 'Minhas Despesas',
      content:
        'No menu Minhas despesas ficam os gastos da conta, como aluguel e fornecedor. A sua parte num rateio também pode aparecer aqui.',
    },
    {
      title: 'Extrato',
      content:
        'No perfil, em Extrato de Transações, toque no ícone de impressora. O extrato abre para imprimir, com data e hora no formato brasileiro.',
    },
    {
      title: 'Acesso Rápido',
      content:
        'O botão com + abre o Acesso Rápido. Lá estão Me devem e Recebi, sem abrir o perfil antes.',
    },
    {
      title: 'Enviar via WhatsApp',
      content:
        'No perfil do cliente, toque em Enviar via WhatsApp. A mensagem leva o resumo do saldo.',
    },
    {
      title: 'Análise IA',
      content:
        'No perfil, toque em Análise IA para ver um resumo do histórico de pagamento. Esse recurso faz parte do Plano Pro. Em Insights IA, o botão é Gerar Novas Dicas.',
    },
    {
      title: 'Notificações e Aprovações',
      content:
        'Notificações mostra o que ainda precisa da sua decisão. Os botões são Aprovar e Recusar. Aprovações mostra o que outra conta lançou e espera confirmação.',
    },
    {
      title: 'Meu Perfil',
      content:
        'Toque no seu nome, no fim do menu, para abrir Meu Perfil. Lá estão Exportar Dados, Importar Dados e Histórico de Alterações.',
    },
  ];

  const faqItems = [
    {
      q: 'Os dados ficam salvos se eu fechar o app?',
      a: 'Sim. Quando você entra na conta, os eventos do Dividir conta são salvos no servidor e ficam disponíveis em outros aparelhos. O app também mantém um cache neste dispositivo para uso offline.',
    },
    {
      q: 'Posso usar em mais de um dispositivo?',
      a: 'Os eventos do Dividir conta acompanham sua conta entre dispositivos quando há conexão com a internet. Os demais dados continuam sincronizados conforme os recursos disponíveis no app.',
    },
    {
      q: 'O que é o Plano PRO?',
      a: isAndroidApp()
        ? 'Se a sua conta já é PRO, você usa até 500 clientes, eventos ilimitados, Insights de IA e sem anúncios.'
        : 'O Plano Pro libera até 500 clientes, eventos ilimitados, Análise IA e a tela sem anúncio. No menu, escolha Conhecer o PRO para ver os detalhes.',
    },
    {
      q: 'Como funciona a pontualidade do cliente?',
      a: 'A pontualidade nesta conta é baseada no histórico de pagamento em dia. Quanto mais o cliente paga em dia, melhor aparece.',
    },
    {
      q: 'O que é "Abatimento"?',
      a: 'Abatimento é quando o cliente paga de forma não monetária — por exemplo, com serviço prestado, produto trocado, ou qualquer outra forma que reduza a dívida sem ser um pagamento em dinheiro.',
    },
    {
      q: 'Como registrar uma devolução de mercadoria?',
      a: 'No perfil do cliente, toque em Devolução e informe o valor. Se ficar saldo a favor, o cliente aparece em Dinheiro a devolver. Lá os botões são Devolver e Abater.',
    },
    {
      q: 'Consigo imprimir o extrato do cliente?',
      a: 'Sim! No perfil do cliente, na seção de transações, clique no ícone de impressora. O sistema abrirá uma nova aba com o extrato formatado. Ative popups no navegador se solicitado.',
    },
    {
      q: 'Como funciona o parcelamento?',
      a: 'Em Me deve, marque Compra parcelada. Escolha de 2 a 24 parcelas. Se quiser, marque Cobrar juros compostos. Cada parcela aparece no extrato do cliente.',
    },
  ];

  const taggedItems = manualItems.map((item) => ({
    ...item,
    topic: /Dividir|rateio|evento|item/i.test(`${item.title} ${item.content}`)
      ? 'Dividir'
      : /Plano|PRO|Pro|IA|Insights/i.test(`${item.title} ${item.content}`)
        ? 'Plano'
        : /Recebi|pagamento|devolução|abatimento/i.test(`${item.title} ${item.content}`)
          ? 'Receber'
          : 'Lançar',
  }));
  const filteredManualItems = taggedItems.filter((item) => {
    const matchesTopic = helpTopic === 'Todos' || item.topic === helpTopic;
    const term = helpSearch.trim().toLocaleLowerCase('pt-BR');
    return (
      matchesTopic &&
      (!term || `${item.title} ${item.content}`.toLocaleLowerCase('pt-BR').includes(term))
    );
  });

  const sectionStyle = (id: 'manual' | 'faq' | 'support') => ({
    padding: '9px 20px',
    borderRadius: 12,
    border: 'none',
    cursor: 'pointer',
    fontWeight: 700,
    fontSize: 13,
    background: activeSection === id ? 'var(--fp-navy)' : 'transparent',
    color: activeSection === id ? 'white' : 'var(--fp-muted)',
    transition: 'background 150ms, color 150ms',
  });

  return (
    <div className="fp-view-enter" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Section switcher */}
      <div
        className="fp-card"
        style={{ padding: '10px 12px', display: 'flex', gap: 6, flexWrap: 'wrap' }}
      >
        <button
          role="tab"
          aria-selected={activeSection === 'manual'}
          style={sectionStyle('manual')}
          onClick={() => setActiveSection('manual')}
        >
          Manual de Uso
        </button>
        <button
          role="tab"
          aria-selected={activeSection === 'faq'}
          style={sectionStyle('faq')}
          onClick={() => setActiveSection('faq')}
        >
          Perguntas Frequentes
        </button>
        <button
          role="tab"
          aria-selected={activeSection === 'support'}
          style={sectionStyle('support')}
          onClick={() => setActiveSection('support')}
        >
          Suporte
        </button>
      </div>

      {/* Manual */}
      {activeSection === 'manual' && (
        <div className="fp-card" style={{ padding: 28 }}>
          <h3 style={{ fontSize: 18, fontWeight: 900, color: 'var(--fp-text)', marginBottom: 6 }}>
            Manual de Uso
          </h3>
          <p style={{ fontSize: 13, color: 'var(--fp-muted)', marginBottom: 24 }}>
            Guia completo de todas as funcionalidades do FiadoPro.
          </p>
          <label
            style={{
              display: 'block',
              marginBottom: 14,
              color: 'var(--fp-text)',
              fontSize: 14,
              fontWeight: 700,
            }}
          >
            Buscar na ajuda
            <input
              value={helpSearch}
              onChange={(event) => setHelpSearch(event.target.value)}
              placeholder="Digite uma dúvida"
              style={{
                display: 'block',
                width: '100%',
                minHeight: 44,
                marginTop: 6,
                padding: '10px 12px',
                border: '1px solid var(--fp-border)',
                borderRadius: 10,
              }}
            />
          </label>
          <div
            role="tablist"
            aria-label="Temas da ajuda"
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}
          >
            {['Todos', 'Lançar', 'Receber', 'Dividir', 'Plano'].map((topic) => (
              <button
                key={topic}
                type="button"
                role="tab"
                aria-selected={helpTopic === topic}
                onClick={() => setHelpTopic(topic)}
                style={{
                  minHeight: 44,
                  padding: '8px 14px',
                  borderRadius: 10,
                  border: '1px solid var(--fp-border)',
                  background: helpTopic === topic ? 'var(--fp-navy)' : 'white',
                  color: helpTopic === topic ? 'white' : 'var(--fp-text)',
                  fontWeight: 700,
                }}
              >
                {topic}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {filteredManualItems.length === 0 && (
              <p role="status" style={{ padding: '18px 0', color: 'var(--fp-muted)' }}>
                Nada encontrado.
              </p>
            )}
            {filteredManualItems.map((item, i) => (
              <div
                key={i}
                style={{
                  padding: '18px 0',
                  borderBottom: i < manualItems.length - 1 ? '1px solid var(--fp-border)' : 'none',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      background: 'var(--fp-navy-soft)',
                      color: 'var(--fp-navy)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 900,
                      fontSize: 12,
                      flexShrink: 0,
                      marginTop: 2,
                    }}
                  >
                    {i + 1}
                  </div>
                  <div>
                    <p
                      style={{
                        fontWeight: 800,
                        fontSize: 14,
                        color: 'var(--fp-text)',
                        marginBottom: 4,
                      }}
                    >
                      {item.title}
                    </p>
                    <p style={{ fontSize: 13, color: 'var(--fp-muted)', lineHeight: 1.6 }}>
                      {item.content}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* FAQ */}
      {activeSection === 'faq' && (
        <div className="fp-card" style={{ padding: 28 }}>
          <h3 style={{ fontSize: 18, fontWeight: 900, color: 'var(--fp-text)', marginBottom: 6 }}>
            Perguntas Frequentes
          </h3>
          <p style={{ fontSize: 13, color: 'var(--fp-muted)', marginBottom: 24 }}>
            Dúvidas mais comuns sobre o FiadoPro.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {faqItems.map((item, i) => (
              <div
                key={i}
                style={{
                  padding: '18px 0',
                  borderBottom: i < faqItems.length - 1 ? '1px solid var(--fp-border)' : 'none',
                }}
              >
                <p
                  style={{
                    fontWeight: 800,
                    fontSize: 14,
                    color: 'var(--fp-text)',
                    marginBottom: 6,
                  }}
                >
                  <span style={{ color: 'var(--fp-navy)', marginRight: 8 }}>P:</span>
                  {item.q}
                </p>
                <p
                  style={{
                    fontSize: 13,
                    color: 'var(--fp-muted)',
                    lineHeight: 1.6,
                    paddingLeft: 20,
                  }}
                >
                  <span style={{ color: '#10B981', fontWeight: 800, marginRight: 8 }}>R:</span>
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Support */}
      {activeSection === 'support' && (
        <div className="fp-card" style={{ padding: 28 }}>
          <h3 style={{ fontSize: 18, fontWeight: 900, color: 'var(--fp-text)', marginBottom: 6 }}>
            Suporte
          </h3>
          <p style={{ fontSize: 13, color: 'var(--fp-muted)', marginBottom: 28 }}>
            Precisa de ajuda? Entre em contato com nossa equipe!
          </p>

          <div
            style={{
              background: 'var(--fp-navy-soft)',
              borderRadius: 20,
              padding: 28,
              marginBottom: 20,
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 16,
                background: 'var(--fp-navy)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px',
              }}
            >
              <svg
                width="28"
                height="28"
                fill="none"
                stroke="white"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                viewBox="0 0 24 24"
              >
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                <polyline points="22,6 12,13 2,6" />
              </svg>
            </div>
            <p style={{ fontWeight: 900, fontSize: 16, color: '#4338CA', marginBottom: 8 }}>
              Suporte por E-mail
            </p>
            <p style={{ fontSize: 13, color: 'var(--fp-navy)', marginBottom: 20 }}>
              suportejc.planejamento@gmail.com
            </p>
            <a
              href="mailto:suportejc.planejamento@gmail.com?subject=Suporte%20FiadoPro"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--fp-navy)',
                color: 'white',
                padding: '12px 28px',
                borderRadius: 12,
                fontWeight: 800,
                fontSize: 14,
                textDecoration: 'none',
                boxShadow: '0 4px 14px rgba(43,47,119,0.2)',
                transition: 'opacity 150ms',
              }}
            >
              Enviar E-mail de Suporte
            </a>
          </div>

          <div style={{ background: '#F8FAFC', borderRadius: 16, padding: 20 }}>
            <p style={{ fontWeight: 700, fontSize: 13, color: 'var(--fp-text)', marginBottom: 8 }}>
              Informacoes sobre o atendimento:
            </p>
            <ul
              style={{
                listStyle: 'none',
                padding: 0,
                margin: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <li style={{ fontSize: 13, color: 'var(--fp-muted)', display: 'flex', gap: 8 }}>
                <span style={{ color: 'var(--fp-navy)', fontWeight: 800, flexShrink: 0 }}>•</span>
                Atendimento via e-mail, de segunda a sexta, das 9h às 18h.
              </li>
              <li style={{ fontSize: 13, color: 'var(--fp-muted)', display: 'flex', gap: 8 }}>
                <span style={{ color: 'var(--fp-navy)', fontWeight: 800, flexShrink: 0 }}>•</span>
                Prazo de resposta: até 1 dia útil.
              </li>
              <li style={{ fontSize: 13, color: 'var(--fp-muted)', display: 'flex', gap: 8 }}>
                <span style={{ color: 'var(--fp-navy)', fontWeight: 800, flexShrink: 0 }}>•</span>
                Descreva detalhadamente seu problema ou dúvida para agilizar o atendimento.
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

export default HelpView;
