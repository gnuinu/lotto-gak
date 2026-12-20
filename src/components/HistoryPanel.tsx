import { useState } from 'react';

import { useI18n } from '../i18n/index.ts';
import { exportHistoryCsv, exportHistoryJson } from '../lib/export.ts';
import { formatDateTime, formatResultText } from '../lib/format.ts';
import { playCopyFeedback } from '../lib/sfx.ts';
import { shareOrCopy } from '../lib/share.ts';
import { HISTORY_LIMIT } from '../lib/storage.ts';
import { useLottoStore } from '../store/useLottoStore.ts';
import { BallView } from './BallView.tsx';
import { CopyIcon, DownloadIcon, TrashIcon } from './Icons.tsx';

export function HistoryPanel() {
  const history = useLottoStore((s) => s.history);
  const restore = useLottoStore((s) => s.restore);
  const removeHistoryEntry = useLottoStore((s) => s.removeHistoryEntry);
  const clearHistory = useLottoStore((s) => s.clearHistory);
  const locale = useI18n((s) => s.locale);
  const t = useI18n((s) => s.t);
  const [confirming, setConfirming] = useState(false);

  if (history.length === 0) {
    return (
      <p className="empty">
        {t('history.emptyLine1')}
        <br />
        {t('history.emptyLine2', { limit: HISTORY_LIMIT })}
      </p>
    );
  }

  return (
    <>
      <div className="toolbar">
        <span className="toolbar__count">
          {t('history.count', { count: history.length, limit: HISTORY_LIMIT })}
        </span>
        <div className="toolbar__actions">
          <button
            type="button"
            className="btn-mini"
            onClick={() => exportHistoryJson(history)}
          >
            <DownloadIcon size={14} />
            {t('history.exportJson')}
          </button>
          <button
            type="button"
            className="btn-mini"
            onClick={() => exportHistoryCsv(history, t('history.csvHeaders'))}
          >
            <DownloadIcon size={14} />
            {t('history.exportCsv')}
          </button>
          {confirming ? (
            <span className="confirm-row">
              <span className="confirm-row__text">{t('history.clearConfirm')}</span>
              <button
                type="button"
                className="btn-mini btn-mini--danger"
                onClick={() => {
                  clearHistory();
                  setConfirming(false);
                }}
              >
                {t('history.delete')}
              </button>
              <button
                type="button"
                className="btn-mini"
                onClick={() => setConfirming(false)}
              >
                {t('history.cancel')}
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="btn-mini"
              onClick={() => setConfirming(true)}
            >
              {t('history.clearAll')}
            </button>
          )}
        </div>
      </div>

      <div className="card">
        {history.map((entry) => (
          <div className="history-item" key={entry.id}>
            <div className="history-item__head">
              <span>{formatDateTime(entry.result.createdAt)}</span>
              <span className="history-item__seed">
                {t('result.reproCode')} {entry.result.seed}
              </span>
              <span className="history-item__actions">
                <button
                  type="button"
                  className="btn-mini"
                  onClick={() => restore(entry)}
                >
                  {t('history.restore')}
                </button>
                <button
                  type="button"
                  className="btn-mini"
                  aria-label={t('history.copyAria')}
                  onClick={() => {
                    void shareOrCopy(formatResultText(entry.result, locale)).then((outcome) => {
                      if (outcome !== 'failed') playCopyFeedback();
                    });
                  }}
                >
                  <CopyIcon size={14} />
                  {t('history.copy')}
                </button>
                <button
                  type="button"
                  className="btn-mini btn-mini--danger"
                  aria-label={t('history.deleteAria')}
                  onClick={() => removeHistoryEntry(entry.id)}
                >
                  <TrashIcon size={14} />
                  {t('history.delete')}
                </button>
              </span>
            </div>

            <div className="history-item__games">
              {entry.result.games.map((game) => (
                <div className="history-item__row" key={game.label}>
                  <span className="history-item__label">{game.label}</span>
                  {game.numbers.map((n) => (
                    <BallView key={n} n={n} size="sm" />
                  ))}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
