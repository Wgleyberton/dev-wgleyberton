import { useState } from 'react';
import { useFinance } from '../finance/FinanceContext';
import { formatMonth } from '../finance/model';
import { WalletIcon } from '../layout/icons';

// Trata carregamento, erro e o mês vazio (oferece copiar o mês anterior ou carregar o modelo padrão).
// skipEmpty: a página não depende das receitas/despesas do mês (ex.: Investimentos)
export default function FinanceGate({ children, skipEmpty = false }) {
  const { month, entries, previousMonth, loading, error, loadTemplate, copyFromMonth } = useFinance();
  const hasBudget = entries.some((e) => e.kind === 'income' || e.kind === 'expense');
  const [busy, setBusy] = useState(null); // 'copy' | 'template' | null
  const [actionError, setActionError] = useState(null);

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

  async function run(kind, action) {
    setBusy(kind);
    setActionError(null);
    try {
      await action();
    } catch {
      setActionError('Não foi possível concluir. Tente novamente.');
    } finally {
      setBusy(null);
    }
  }

  const copyButton = previousMonth && (
    <button
      type="button"
      className="btn"
      onClick={() => run('copy', () => copyFromMonth(previousMonth))}
      disabled={busy !== null}
    >
      {busy === 'copy' ? 'Copiando…' : `Copiar de ${formatMonth(previousMonth)}`}
    </button>
  );

  // Página que não depende do mês (ex.: Investimentos)
  if (skipEmpty) return children;

  if (!hasBudget) {
    return (
      <div className="card empty">
        <span className="empty__icon"><WalletIcon /></span>
        <h2 className="card__title">Nenhum lançamento em {formatMonth(month)}</h2>
        <p className="muted">
          {previousMonth
            ? `Copie os lançamentos de ${formatMonth(previousMonth)} (com os valores) e ajuste o que mudou, ou carregue o modelo padrão com valores zerados.`
            : 'Carregue o modelo padrão com as receitas e despesas mais comuns (todas com valor zerado) e depois ajuste os valores, ou cadastre seus lançamentos do zero em Receitas e Despesas.'}
        </p>
        {actionError && <p className="form__error" role="alert">{actionError}</p>}
        <div className="empty__actions">
          {copyButton}
          <button
            type="button"
            className={previousMonth ? 'btn btn--ghost' : 'btn'}
            onClick={() => run('template', loadTemplate)}
            disabled={busy !== null}
          >
            {busy === 'template' ? 'Carregando…' : 'Carregar modelo padrão'}
          </button>
        </div>
      </div>
    );
  }

  return children;
}
