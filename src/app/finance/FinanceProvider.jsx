import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { supabase } from '../lib/supabaseClient';
import { FinanceContext } from './FinanceContext';
import { computeSummary, currentMonth, summarizeTotals, templateRows } from './model';

const COLUMNS = 'id, month, kind, expense_group, description, note, amount, position, created_at';
const COPY_FIELDS = ['kind', 'expense_group', 'description', 'note', 'amount', 'position'];
const STORAGE_KEY = 'finance:month';
const SETTINGS_COLUMNS = 'monthly_salary, emergency_reserve_current, emergency_reserve_updated_at';

const byPosition = (a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at);
const nextPosition = (list) => list.reduce((max, e) => Math.max(max, e.position + 1), 0);

// Receitas e despesas de um mês
async function fetchEntries(month) {
  const { data, error } = await supabase
    .from('finance_entries')
    .select(COLUMNS)
    .eq('month', month)
    .order('position');
  if (error) throw error;
  return data;
}

// Investimentos: entidade separada, sem mês (saldo atual de cada aplicação)
async function fetchInvestments() {
  const { data, error } = await supabase
    .from('finance_entries')
    .select(COLUMNS)
    .eq('kind', 'investment')
    .order('position');
  if (error) throw error;
  return data;
}

async function fetchTotals() {
  const { data, error } = await supabase
    .from('finance_monthly_totals')
    .select('month, total_income, total_essential, total_non_essential')
    .order('month');
  if (error) throw error;
  return data.map(summarizeTotals);
}

async function fetchSettings() {
  const { data, error } = await supabase
    .from('finance_settings')
    .select(SETTINGS_COLUMNS)
    .maybeSingle();
  if (error) throw error;
  return toReserve(data);
}

function toReserve(row) {
  return {
    salary: row?.monthly_salary == null ? null : Number(row.monthly_salary),
    current: Number(row?.emergency_reserve_current ?? 0),
    updatedAt: row?.emergency_reserve_updated_at ?? null,
  };
}

function initialMonth() {
  const saved = sessionStorage.getItem(STORAGE_KEY);
  return saved && /^\d{4}-\d{2}-01$/.test(saved) ? saved : currentMonth();
}

export default function FinanceProvider({ children }) {
  const { user } = useAuth();
  const [month, setMonthState] = useState(initialMonth);
  // Receitas e despesas do mês selecionado; `loadedMonth` evita mostrar dados de outro mês durante a troca
  const [entries, setEntries] = useState([]);
  const [loadedMonth, setLoadedMonth] = useState(null);
  // Totais dos demais meses (o mês selecionado é recalculado a partir de `entries`)
  const [totals, setTotals] = useState([]);
  // Erro de carregamento, associado ao mês em que ocorreu
  const [loadError, setLoadError] = useState(null);

  // Dados que não pertencem a um mês: investimentos e reserva de emergência atual
  const [investments, setInvestments] = useState(null);
  const [investmentsError, setInvestmentsError] = useState(null);
  const [reserve, setReserve] = useState(null);
  const [reserveError, setReserveError] = useState(null);

  const setMonth = useCallback((value) => {
    sessionStorage.setItem(STORAGE_KEY, value);
    setMonthState(value);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchEntries(month), fetchTotals()])
      .then(([data, totalsData]) => {
        if (!active) return;
        setEntries(data);
        setTotals(totalsData);
        setLoadedMonth(month);
      })
      .catch((err) => active && setLoadError({ month, message: err.message }));
    return () => { active = false; };
  }, [month]);

  useEffect(() => {
    let active = true;
    fetchInvestments()
      .then((data) => active && setInvestments(data))
      .catch((err) => active && setInvestmentsError(err.message));
    // Uma falha na reserva não bloqueia o painel: o cartão mostra o erro
    fetchSettings()
      .then((data) => active && setReserve(data))
      .catch((err) => active && setReserveError(err.message));
    return () => { active = false; };
  }, []);

  const create = useCallback(async (entry) => {
    const isInvestment = entry.kind === 'investment';
    const siblings = isInvestment
      ? investments ?? []
      : entries.filter((e) => e.kind === entry.kind && e.expense_group === (entry.expense_group ?? null));
    const { data, error: err } = await supabase
      .from('finance_entries')
      .insert({ ...entry, month: isInvestment ? null : month, position: nextPosition(siblings) })
      .select(COLUMNS)
      .single();
    if (err) throw err;
    if (isInvestment) setInvestments((prev) => [...(prev ?? []), data]);
    else setEntries((prev) => [...prev, data]);
    return data;
  }, [entries, investments, month]);

  const update = useCallback(async (id, patch) => {
    const { data, error: err } = await supabase
      .from('finance_entries')
      .update(patch)
      .eq('id', id)
      .select(COLUMNS)
      .single();
    if (err) throw err;
    const replace = (prev) => prev?.map((e) => (e.id === id ? data : e)) ?? prev;
    setEntries(replace);
    setInvestments(replace);
    return data;
  }, []);

  const remove = useCallback(async (id) => {
    const { error: err } = await supabase.from('finance_entries').delete().eq('id', id);
    if (err) throw err;
    const drop = (prev) => prev?.filter((e) => e.id !== id) ?? prev;
    setEntries(drop);
    setInvestments(drop);
  }, []);

  const insertMany = useCallback(async (rows) => {
    const { data, error: err } = await supabase.from('finance_entries').insert(rows).select(COLUMNS);
    if (err) throw err;
    setEntries((prev) => [...prev, ...data]);
  }, []);

  const loadTemplate = useCallback(() => insertMany(templateRows(month)), [insertMany, month]);

  // Copia as receitas e despesas (com valores) de outro mês para o mês selecionado.
  // Tipos que já têm lançamentos no mês não são duplicados.
  const copyFromMonth = useCallback(async (source) => {
    const existingKinds = new Set(entries.map((e) => e.kind));
    const sourceEntries = await fetchEntries(source);
    const rows = sourceEntries
      .filter((e) => !existingKinds.has(e.kind))
      .map((e) => ({ ...Object.fromEntries(COPY_FIELDS.map((f) => [f, e[f]])), month }));
    if (rows.length > 0) await insertMany(rows);
  }, [entries, insertMany, month]);

  // Atualiza o salário de referência e/ou o valor guardado na reserva: { salary?, current? }
  const updateReserve = useCallback(async ({ salary, current }) => {
    const patch = { user_id: user.id };
    if (salary !== undefined) patch.monthly_salary = salary;
    if (current !== undefined) {
      patch.emergency_reserve_current = current;
      patch.emergency_reserve_updated_at = new Date().toISOString();
    }
    const { data, error: err } = await supabase
      .from('finance_settings')
      .upsert(patch)
      .select(SETTINGS_COLUMNS)
      .single();
    if (err) throw err;
    setReserve(toReserve(data));
    setReserveError(null);
  }, [user]);

  const monthError = loadError?.month === month ? loadError.message : null;
  const error = monthError ?? investmentsError;

  const value = useMemo(() => {
    const loading = !error && (loadedMonth !== month || investments === null);
    const sorted = loading ? [] : [...entries].sort(byPosition);
    const sortedInvestments = loading ? [] : [...investments].sort(byPosition);
    // Resumo do mês: receitas/despesas do mês + total investido (que não depende do mês)
    const summary = computeSummary([...sorted, ...sortedInvestments]);

    // Histórico: totais do banco, com o mês selecionado sempre refletindo as edições locais
    const history = totals.filter((t) => t.month !== month);
    if (!loading && sorted.length > 0) history.push({ month, ...computeSummary(sorted) });
    history.sort((a, b) => a.month.localeCompare(b.month));

    // Mês anterior mais recente com lançamentos (origem sugerida para cópia)
    const previousMonth = [...history].reverse().find((t) => t.month < month)?.month ?? null;

    return {
      month,
      setMonth,
      entries: sorted,
      income: sorted.filter((e) => e.kind === 'income'),
      essential: sorted.filter((e) => e.expense_group === 'essential'),
      nonEssential: sorted.filter((e) => e.expense_group === 'non_essential'),
      investments: sortedInvestments,
      summary,
      history,
      previousMonth,
      loading,
      error,
      create,
      update,
      remove,
      loadTemplate,
      copyFromMonth,
      reserve,
      reserveError,
      updateReserve,
    };
  }, [
    month, setMonth, entries, loadedMonth, totals, investments, error, create, update, remove, loadTemplate,
    copyFromMonth, reserve, reserveError, updateReserve,
  ]);

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}
