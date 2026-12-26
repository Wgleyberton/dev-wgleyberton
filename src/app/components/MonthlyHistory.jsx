import { useState } from 'react';
import { useFinance } from '../finance/FinanceContext';
import { formatBRL, formatMonth, formatMonthShort } from '../finance/model';

const MAX_MONTHS = 12;

// Evolução mês a mês: entradas x saídas (saídas empilhadas por grupo) + tabela com os valores.
// Clicar num mês (barra ou linha da tabela) seleciona esse mês (ou chama onSelect).
export default function MonthlyHistory({ onSelect }) {
  const { history: allHistory, month: selected, setMonth } = useFinance();
  const [hover, setHover] = useState(null); // `${month}:${key}`
  const history = allHistory.slice(-MAX_MONTHS);
  const select = onSelect ?? setMonth;

  if (history.length === 0) {
    return <p className="muted">Ainda não há meses com lançamentos.</p>;
  }

  const max = Math.max(...history.map((h) => Math.max(h.totalIncome, h.totalExpenses))) || 1;
  const pct = (v) => `${(v / max) * 100}%`;

  const totals = history.reduce(
    (acc, h) => ({
      income: acc.income + h.totalIncome,
      expenses: acc.expenses + h.totalExpenses,
      balance: acc.balance + h.balance,
    }),
    { income: 0, expenses: 0, balance: 0 },
  );

  function bar(h, key, label, value, extraClass = '') {
    const id = `${h.month}:${key}`;
    if (value <= 0) return null;
    return (
      <span
        key={key}
        className={`months__bar months__bar--${key} ${extraClass} ${hover && hover !== id ? 'months__bar--dim' : ''}`}
        style={{ height: pct(value) }}
        onMouseEnter={() => setHover(id)}
        onMouseLeave={() => setHover(null)}
      >
        {hover === id && (
          <span className="tip" role="tooltip">
            <strong>{label} · {formatMonthShort(h.month)}</strong>
            {formatBRL(value)}
          </span>
        )}
      </span>
    );
  }

  return (
    <div className="months">
      <ul className="legend">
        <li><span className="swatch swatch--income" />Entradas</li>
        <li><span className="swatch swatch--essential" />Essenciais</li>
        <li><span className="swatch swatch--non_essential" />Não essenciais</li>
      </ul>

      <div className="months__chart">
        {history.map((h) => (
          <button
            key={h.month}
            type="button"
            className={`months__group ${h.month === selected ? 'months__group--active' : ''}`}
            onClick={() => select(h.month)}
            aria-label={`${formatMonth(h.month)}: entradas ${formatBRL(h.totalIncome)}, saídas ${formatBRL(h.totalExpenses)}`}
            aria-pressed={h.month === selected}
          >
            <span className="months__bars">
              <span className="months__col">
                {bar(h, 'income', 'Entradas', h.totalIncome, 'months__bar--top')}
              </span>
              <span className="months__col">
                {bar(h, 'non_essential', 'Não essenciais', h.totalNonEssential, 'months__bar--top')}
                {bar(h, 'essential', 'Essenciais', h.totalEssential, h.totalNonEssential > 0 ? '' : 'months__bar--top')}
              </span>
            </span>
            <span className="months__label">
              {formatMonthShort(h.month).split('/')[0]}
              <span className="months__year">/{h.month.slice(2, 4)}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="table-wrap">
        <table className="table table--months">
          <thead>
            <tr>
              <th>Mês</th>
              <th className="table__num">Entradas</th>
              <th className="table__num">Saídas</th>
              <th className="table__num">Sobra</th>
            </tr>
          </thead>
          <tbody>
            {[...history].reverse().map((h) => (
              <tr
                key={h.month}
                className={`table__row--link ${h.month === selected ? 'table__row--active' : ''}`}
                onClick={() => select(h.month)}
              >
                <td>
                  {/* O clique (mouse ou teclado) sobe até a linha, que seleciona o mês */}
                  <button type="button" className="table__month-btn">
                    {formatMonth(h.month)}
                  </button>
                </td>
                <td className="table__num">{formatBRL(h.totalIncome)}</td>
                <td className="table__num">{formatBRL(h.totalExpenses)}</td>
                <td className={`table__num ${h.balance < 0 ? 'text-danger' : ''}`}>{formatBRL(h.balance)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Total ({history.length} {history.length === 1 ? 'mês' : 'meses'})</td>
              <td className="table__num">{formatBRL(totals.income)}</td>
              <td className="table__num">{formatBRL(totals.expenses)}</td>
              <td className={`table__num ${totals.balance < 0 ? 'text-danger' : ''}`}>{formatBRL(totals.balance)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
