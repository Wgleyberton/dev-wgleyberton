import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useFinance } from '../finance/FinanceContext';
import { supabase } from '../lib/supabaseClient';
import { computeOverall, formatBRL, formatMonth, formatPercent } from '../finance/model';
import FlowChart from '../components/FlowChart';
import IncomeDonut from '../components/IncomeDonut';
import MonthlyHistory from '../components/MonthlyHistory';
import ReserveTile from '../components/ReserveTile';
import StatTile from '../components/StatTile';
import TopExpenses from '../components/TopExpenses';
import { CalendarIcon, ExpenseIcon, IncomeIcon, InvestmentIcon, LogoMark, WalletIcon } from '../layout/icons';

async function fetchDescriptionTotals() {
  const { data, error } = await supabase
    .from('finance_description_totals')
    .select('kind, expense_group, description, total');
  if (error) throw error;
  return data;
}

// Ranking de despesas somando todos os meses (recarregado sempre que a página abre)
function useExpenseTotals() {
  const [state, setState] = useState({ rows: null, error: false });

  useEffect(() => {
    let active = true;
    fetchDescriptionTotals()
      .then((data) => active && setState({
        error: false,
        rows: data
          .filter((r) => r.kind === 'expense')
          .map((r) => ({
            id: `${r.expense_group}:${r.description}`,
            kind: r.kind,
            expense_group: r.expense_group,
            description: r.description,
            amount: Number(r.total),
          })),
      }))
      .catch(() => active && setState({ rows: null, error: true }));
    return () => { active = false; };
  }, []);

  return state;
}

function OverallContent() {
  const { history, setMonth, summary } = useFinance();
  const navigate = useNavigate();
  const expenseTotals = useExpenseTotals();
  const overall = computeOverall(history, summary.totalInvestments);
  const {
    months, firstMonth, lastMonth, totalIncome, totalEssential, totalNonEssential, totalExpenses,
    totalInvestments, balance, balanceWithInvestments, avgBalance,
  } = overall;

  const openMonth = useCallback((m) => {
    setMonth(m);
    navigate('/app');
  }, [setMonth, navigate]);

  const share = (v) => (totalIncome > 0 ? `${formatPercent(v / totalIncome)} da renda` : null);
  const period = months === 1
    ? formatMonth(firstMonth)
    : `${formatMonth(firstMonth)} a ${formatMonth(lastMonth)}`;

  return (
    <div className="dashboard">
      <p className="period-note">
        <CalendarIcon />
        <span>
          Somando <strong>{months} {months === 1 ? 'mês' : 'meses'}</strong> com lançamentos · {period}
        </span>
      </p>

      <div className="heroes">
        <section className="hero">
          <div className="hero__top">
            <span className="hero__logo"><LogoMark /></span>
            <span className="hero__tag">{balance >= 0 ? 'Sobra acumulada' : 'Déficit acumulado'}</span>
          </div>
          <span className="hero__value">{formatBRL(balance)}</span>
          <p className="hero__text">
            Receitas menos despesas de todos os meses. Em média,{' '}
            {avgBalance >= 0 ? 'sobram' : 'faltam'} {formatBRL(Math.abs(avgBalance))} por mês.
          </p>
          <div className="hero__actions">
            <Link to="/app" className="hero__action"><CalendarIcon />Visão mensal</Link>
          </div>
        </section>

        <section className="hero hero--light">
          <div className="hero__top">
            <span className="hero__logo"><InvestmentIcon /></span>
            <span className="hero__tag">Sobra acumulada + investimentos</span>
          </div>
          <span className="hero__value">{formatBRL(balanceWithInvestments)}</span>
          <div className="hero__breakdown">
            <div>
              <span className="hero__breakdown-label">{balance >= 0 ? 'Sobra acumulada' : 'Déficit acumulado'}</span>
              <strong>{formatBRL(balance)}</strong>
            </div>
            <span className="hero__breakdown-plus" aria-hidden="true">+</span>
            <div>
              <span className="hero__breakdown-label">Total investido</span>
              <strong>{formatBRL(totalInvestments)}</strong>
            </div>
          </div>
          <div className="hero__actions">
            <Link to="/app/investimentos" className="hero__action"><InvestmentIcon />Investimentos</Link>
          </div>
        </section>
      </div>

      <div className="stats">
        <StatTile
          tone="income"
          icon={<IncomeIcon />}
          label="Total de entradas"
          value={formatBRL(totalIncome)}
          hint={`Média de ${formatBRL(totalIncome / months)} por mês`}
        />
        <StatTile
          tone="essential"
          icon={<ExpenseIcon />}
          label="Despesas essenciais"
          value={formatBRL(totalEssential)}
          hint={share(totalEssential)}
        />
        <StatTile
          tone="non_essential"
          icon={<ExpenseIcon />}
          label="Despesas não essenciais"
          value={formatBRL(totalNonEssential)}
          hint={share(totalNonEssential)}
        />
        <ReserveTile />
      </div>

      <section className="card dashboard__flow">
        <div className="card__header">
          <h2 className="card__title">Entradas x Saídas</h2>
          <span className="muted">Todos os meses</span>
        </div>
        <FlowChart summary={overall} labels={['Sobra acumulada', 'Déficit acumulado']} />
      </section>

      <section className="card dashboard__donut">
        <div className="card__header">
          <h2 className="card__title">Para onde foi sua renda</h2>
        </div>
        <IncomeDonut summary={overall} />
      </section>

      <section className="card dashboard__top">
        <div className="card__header">
          <h2 className="card__title">Maiores despesas no período</h2>
        </div>
        {expenseTotals.error && <p className="form__error">Não foi possível carregar o ranking.</p>}
        {!expenseTotals.error && !expenseTotals.rows && <p className="muted">Carregando…</p>}
        {expenseTotals.rows && <TopExpenses entries={expenseTotals.rows} totalExpenses={totalExpenses} />}
      </section>

      <section className="card dashboard__summary">
        <div className="card__header">
          <h2 className="card__title">Resumo consolidado</h2>
          <span className="muted">{period}</span>
        </div>
        <table className="table table--summary">
          <tbody>
            <tr><td>Total de entradas</td><td className="table__num">{formatBRL(totalIncome)}</td></tr>
            <tr><td>Total de despesas essenciais</td><td className="table__num">{formatBRL(totalEssential)}</td></tr>
            <tr><td>Total de despesas não essenciais</td><td className="table__num">{formatBRL(totalNonEssential)}</td></tr>
            <tr><td>Total geral de despesas</td><td className="table__num">{formatBRL(totalExpenses)}</td></tr>
            <tr><td>Total investido (saldo atual)</td><td className="table__num">{formatBRL(totalInvestments)}</td></tr>
          </tbody>
          <tfoot>
            <tr>
              <td>{balance >= 0 ? 'Sobra acumulada' : 'Déficit acumulado'}</td>
              <td className={`table__num ${balance < 0 ? 'text-danger' : ''}`}>{formatBRL(balance)}</td>
            </tr>
          </tfoot>
        </table>
      </section>

      <section className="card dashboard__history">
        <div className="card__header">
          <h2 className="card__title">Evolução mês a mês</h2>
          <span className="muted">Clique em um mês para abrir a visão mensal</span>
        </div>
        <MonthlyHistory onSelect={openMonth} />
      </section>
    </div>
  );
}

export default function Overall() {
  const { history, loading, error } = useFinance();

  if (error) {
    return (
      <div className="card empty">
        <h2 className="card__title">Não foi possível carregar seus dados</h2>
        <p className="muted">{error}</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="page-center">
        <div className="spinner" aria-label="Carregando" />
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <div className="card empty">
        <span className="empty__icon"><WalletIcon /></span>
        <h2 className="card__title">Ainda não há meses com lançamentos</h2>
        <p className="muted">Cadastre receitas e despesas na visão mensal para ver o consolidado de todos os meses.</p>
        <Link to="/app" className="btn">Ir para a visão mensal</Link>
      </div>
    );
  }

  return <OverallContent />;
}
