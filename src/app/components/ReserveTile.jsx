import { useCallback, useState } from 'react';
import { useFinance } from '../finance/FinanceContext';
import { amountToInput, EMERGENCY_MONTHS, formatBRL, formatPercent, parseAmount } from '../finance/model';
import { EditIcon, ShieldIcon } from '../layout/icons';
import Modal from './Modal';

const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

// Sugestão de salário: receitas do mês cuja descrição começa com "salário"/"salario"
function suggestSalary(income) {
  const total = income
    .filter((e) => /^sal[aá]rio/i.test(e.description.trim()))
    .reduce((acc, e) => acc + Number(e.amount), 0);
  return total > 0 ? total : null;
}

// Reserva de emergência: ideal = 6x o salário de referência (valor fixo, igual em todos os meses),
// + quanto já está guardado (valor único, editado manualmente) e a porcentagem do ideal já atingida.
export default function ReserveTile() {
  const { reserve, reserveError, updateReserve, income } = useFinance();
  const [editing, setEditing] = useState(false);
  const close = useCallback(() => setEditing(false), []);

  const salary = reserve?.salary ?? null;
  const target = salary != null ? salary * EMERGENCY_MONTHS : null;
  const current = reserve?.current ?? 0;
  const ratio = target > 0 ? current / target : null;
  const done = ratio != null && ratio >= 1;

  const editButton = (
    <button
      type="button"
      className="icon-btn reserve__edit"
      onClick={() => setEditing(true)}
      disabled={!reserve}
      aria-label="Editar salário e valor guardado da reserva"
      title="Editar salário e valor guardado"
    >
      <EditIcon />
    </button>
  );

  if (reserveError && !reserve) {
    return (
      <div className="stat stat--neutral reserve">
        <div className="stat__head">
          <span className="stat__icon" aria-hidden="true"><ShieldIcon /></span>
          <span className="stat__label">Reserva de emergência ideal</span>
        </div>
        <span className="stat__hint text-danger">Não foi possível carregar a reserva de emergência.</span>
      </div>
    );
  }

  return (
    <div className="stat stat--neutral reserve">
      <div className="stat__head">
        <span className="stat__icon" aria-hidden="true"><ShieldIcon /></span>
        <span className="stat__label">Reserva de emergência ideal</span>
        {editButton}
      </div>

      {!reserve ? (
        <span className="stat__value">…</span>
      ) : target == null ? (
        <>
          <span className="stat__value stat__value--muted">—</span>
          <button type="button" className="link reserve__setup" onClick={() => setEditing(true)}>
            Informe seu salário para calcular ({EMERGENCY_MONTHS}× o salário)
          </button>
        </>
      ) : (
        <>
          <span className="stat__value">{formatBRL(target)}</span>
          <span className="stat__hint">{EMERGENCY_MONTHS}× o salário de {formatBRL(salary)}</span>
        </>
      )}

      {reserve && (
        <div className="reserve__saved">
          <div className="reserve__row">
            <span className="reserve__label">Guardado</span>
            <strong className="reserve__amount">{formatBRL(current)}</strong>
          </div>
          <div className="reserve__row">
            <div
              className="meter reserve__meter"
              role="progressbar"
              aria-label="Porcentagem da reserva ideal já guardada"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={ratio == null ? 0 : Math.min(Math.round(ratio * 100), 100)}
            >
              <span
                className={`meter__fill meter__fill--reserve ${done ? 'meter__fill--done' : ''}`}
                style={{ width: `${ratio == null ? 0 : Math.min(ratio, 1) * 100}%` }}
              />
            </div>
            <strong className="reserve__percent">{ratio == null ? '—' : formatPercent(ratio, 1)}</strong>
          </div>
          <span className="stat__hint">
            {ratio == null ? 'Defina o salário para ver o progresso' : done ? 'Meta atingida' : `Faltam ${formatBRL(target - current)}`}
            {reserve.updatedAt && ` · atualizado em ${dateFmt.format(new Date(reserve.updatedAt))}`}
          </span>
        </div>
      )}

      {editing && (
        <Modal title="Reserva de emergência" onClose={close}>
          <ReserveForm
            salary={salary ?? suggestSalary(income)}
            current={current}
            onSave={updateReserve}
            onDone={close}
          />
        </Modal>
      )}
    </div>
  );
}

function ReserveForm({ salary, current, onSave, onDone }) {
  const [salaryInput, setSalaryInput] = useState(salary == null ? '' : amountToInput(salary));
  const [currentInput, setCurrentInput] = useState(amountToInput(current));
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const parsedSalary = salaryInput.trim() === '' ? null : parseAmount(salaryInput);
  const preview = parsedSalary != null && !Number.isNaN(parsedSalary) ? parsedSalary * EMERGENCY_MONTHS : null;

  async function handleSubmit(e) {
    e.preventDefault();
    const parsedCurrent = parseAmount(currentInput);
    if (Number.isNaN(parsedSalary) || Number.isNaN(parsedCurrent)) {
      setError('Valor inválido. Use o formato 1.234,56.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      // Só registra nova data de atualização se o valor guardado mudou
      await onSave({ salary: parsedSalary, ...(parsedCurrent !== current ? { current: parsedCurrent } : {}) });
      onDone();
    } catch (err) {
      console.error('Erro ao salvar a reserva de emergência:', err);
      setError(`Não foi possível salvar: ${err?.message ?? 'erro desconhecido'}`);
      setSaving(false);
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit}>
      <label className="form__label">
        Salário de referência
        <div className="form__money">
          <span>R$</span>
          <input
            className="form__input"
            inputMode="decimal"
            placeholder="0,00"
            value={salaryInput}
            onChange={(e) => setSalaryInput(e.target.value)}
            autoFocus
          />
        </div>
        <span className="form__help">
          A reserva ideal é {EMERGENCY_MONTHS}× este valor
          {preview != null && <>: <strong>{formatBRL(preview)}</strong></>}. O valor é o mesmo em todos os meses.
        </span>
      </label>

      <label className="form__label">
        Valor guardado na reserva
        <div className="form__money">
          <span>R$</span>
          <input
            className="form__input"
            inputMode="decimal"
            placeholder="0,00"
            value={currentInput}
            onChange={(e) => setCurrentInput(e.target.value)}
          />
        </div>
      </label>

      {error && <p className="form__error" role="alert">{error}</p>}
      <div className="form__actions">
        <button type="button" className="btn btn--ghost" onClick={onDone}>Cancelar</button>
        <button type="submit" className="btn" disabled={saving}>
          {saving ? 'Salvando…' : 'Salvar'}
        </button>
      </div>
    </form>
  );
}
