 import React from 'react';
import { ArrowUpRight, CheckCircle2, ChevronRight } from 'lucide-react';
import { CustomerWithBalance } from '../types';
import { formatPhoneDisplay } from '../utils/formatPhoneDisplay';
import { Translation } from '../translations';

interface ReceivablesListViewProps {
  receivables: CustomerWithBalance[];
  formatCurrency: (value: number) => string;
  navigateToCustomer: (id: string) => void;
  t: Translation;
}

const ReceivablesListView = ({
  receivables,
  formatCurrency,
  navigateToCustomer,
  t,
}: ReceivablesListViewProps) => (
  <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
    <div className="flex items-center gap-4 bg-slate-50 border border-slate-200 p-8 rounded-t42lg">
      <div className="bg-[var(--fp-navy)] p-4 rounded-3xl text-white shadow-lg">
        <ArrowUpRight className="w-10 h-10" />
      </div>
      <div>
        <h2 className="text-2xl font-bold text-[var(--fp-navy)]">{t.receivablesList}</h2>
        <p className="text-[var(--fp-navy)] font-medium leading-relaxed">
          Clientes que Me devem, ordenados pelos maiores valores.
        </p>
      </div>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {receivables.length === 0 ? (
        <div className="col-span-full py-20 text-center bg-white rounded-t42xl border border-slate-200">
          <div className="bg-slate-50 w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="w-12 h-12 text-slate-300" />
          </div>
          <h3 className="text-xl font-bold text-slate-800">Ninguém Me deve no momento</h3>
        </div>
      ) : (
        receivables.map((c: CustomerWithBalance) => (
          <div
            key={c.id}
            onClick={() => navigateToCustomer(c.id)}
            className="bg-white p-8 rounded-t42xl border border-slate-200 hover:border-slate-400 hover:shadow-xl transition-all cursor-pointer group"
          >
            <div className="flex items-center gap-5 mb-8">
              <div className="w-14 h-14 bg-slate-50 rounded-2xl flex items-center justify-center text-[var(--fp-navy)] font-bold text-2xl group-hover:bg-[var(--fp-navy)] group-hover:text-white transition-all">
                {c.name.charAt(0)}
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-lg group-hover:text-[var(--fp-navy)] transition-colors">
                  {c.name}
                </h3>
                {c.phone ? (
                  <p className="text-xs text-slate-400 font-bold">{formatPhoneDisplay(c.phone)}</p>
                ) : (
                  <p className="text-xs text-amber-600 font-bold">Telefone pendente</p>
                )}
              </div>
            </div>
            <div className="pt-6 border-t border-slate-50 flex justify-between items-center">
              <div>
                <p className="text-xs text-slate-400 font-bold uppercase tracking-[0.2em] mb-1">
                  {t.pendingBalance}
                </p>
                <p className="text-2xl font-bold text-slate-900">{formatCurrency(c.balance)}</p>
              </div>
              <ChevronRight className="w-6 h-6 text-slate-200 group-hover:text-slate-400 group-hover:translate-x-2 transition-all" />
            </div>
          </div>
        ))
      )}
    </div>
  </div>
);

export default ReceivablesListView;