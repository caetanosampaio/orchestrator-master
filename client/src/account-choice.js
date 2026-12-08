// Conta escolhida para os PRÓXIMOS terminais de cada IA (só na memória desta janela; sem escolha vale a última usada: accounts-view.pickAccount).
// O rodapé (limites por conta) escolhe; a grade de terminais lê ao abrir um terminal.
import { useSyncExternalStore } from 'react';

let chosen = {};
const subs = new Set();
const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };

/** { [provider]: accountId } */
export const getChosenAccounts = () => chosen;
/** Escolhe (ou limpa, com null) a conta dos próximos terminais do provider. */
export function chooseAccount(provider, accountId) {
  if (typeof provider !== 'string' || !provider) return;
  const next = typeof accountId === 'string' && accountId ? accountId : null;
  if ((chosen[provider] ?? null) === next) return;
  chosen = { ...chosen, [provider]: next };
  for (const fn of subs) fn();
}
export const useChosenAccounts = () => useSyncExternalStore(subscribe, getChosenAccounts, getChosenAccounts);
