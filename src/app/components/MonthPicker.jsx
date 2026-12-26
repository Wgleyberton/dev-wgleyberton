import { useFinance } from '../finance/FinanceContext';
import { addMonths, currentMonth, formatMonth } from '../finance/model';
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from '../layout/icons';

// Seletor do mês de referência dos lançamentos (fica na barra superior)
export default function MonthPicker() {
  const { month, setMonth } = useFinance();
  const today = currentMonth();

  return (
    <div className="month-picker">
      <button
        type="button"
        className="month-picker__btn"
        onClick={() => setMonth(addMonths(month, -1))}
        aria-label={`Mês anterior (${formatMonth(addMonths(month, -1))})`}
      >
        <ChevronLeftIcon />
      </button>
      <span className="month-picker__label" aria-live="polite">
        <CalendarIcon />
        {formatMonth(month)}
      </span>
      <button
        type="button"
        className="month-picker__btn"
        onClick={() => setMonth(addMonths(month, 1))}
        aria-label={`Próximo mês (${formatMonth(addMonths(month, 1))})`}
      >
        <ChevronRightIcon />
      </button>
      {month !== today && (
        <button type="button" className="month-picker__today" onClick={() => setMonth(today)}>
          Mês atual
        </button>
      )}
    </div>
  );
}
