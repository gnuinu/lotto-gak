import { useEffect, useMemo, useRef, useState } from 'react';

import {
  MAX_GAME_COUNT,
  PICK_COUNT,
  type DrawOptions,
} from '../domain/index.ts';
import { useI18n } from '../i18n/index.ts';
import { buildSeedShareUrl, parseSeedShareHash } from '../lib/export.ts';
import { failureMessage, formatResultText } from '../lib/format.ts';
import { playCopyFeedback } from '../lib/sfx.ts';
import { copyToClipboard, shareOrCopy } from '../lib/share.ts';
import { useLottoStore } from '../store/useLottoStore.ts';
import { DrawDrum } from './DrawDrum.tsx';
import { CopyIcon, ShareIcon } from './Icons.tsx';
import { ResultCard } from './ResultCard.tsx';
import { SeedBar } from './SeedBar.tsx';

const GAME_COUNTS = Array.from({ length: MAX_GAME_COUNT }, (_, i) => i + 1);

export function DrawPanel() {
  const options = useLottoStore((s) => s.options);
  const setGameCount = useLottoStore((s) => s.setGameCount);
  const result = useLottoStore((s) => s.result);
  const failure = useLottoStore((s) => s.failure);
  const isDrawing = useLottoStore((s) => s.isDrawing);
  const finishDraw = useLottoStore((s) => s.finishDraw);
  const setTab = useLottoStore((s) => s.setTab);
  const drawWithSeed = useLottoStore((s) => s.drawWithSeed);
  const locale = useI18n((s) => s.locale);
  const t = useI18n((s) => s.t);
  const [shareStatus, setShareStatus] = useState<'shared' | 'copied' | 'failed' | null>(null);
  const [linkStatus, setLinkStatus] = useState<'copied' | 'failed' | null>(null);
  const hashAppliedRef = useRef(false);

  useEffect(() => {
    if (hashAppliedRef.current || typeof window === 'undefined') return;
    hashAppliedRef.current = true;
    const parsed = parseSeedShareHash(window.location.hash);
    if (!parsed) return;
    useLottoStore.setState({ options: parsed.options });
    drawWithSeed(parsed.seed);
  }, [drawWithSeed]);

  const highlightNumbers = useMemo(() => {
    if (!result || isDrawing) return [];
    const set = new Set<number>();
    for (const game of result.games) {
      for (const n of game.numbers) set.add(n);
    }
    return Array.from(set);
  }, [result, isDrawing]);

  const handleShare = async () => {
    if (!result) return;
    const outcome = await shareOrCopy(formatResultText(result, locale));
    if (outcome !== 'failed') playCopyFeedback();
    setShareStatus(outcome);
    window.setTimeout(() => setShareStatus(null), 2000);
  };

  const handleCopyLink = async () => {
    if (!result) return;
    const url = buildSeedShareUrl(result.seed, result.options);
    const outcome = await copyToClipboard(url);
    if (outcome === 'copied') playCopyFeedback();
    setLinkStatus(outcome === 'copied' ? 'copied' : 'failed');
    window.setTimeout(() => setLinkStatus(null), 2000);
  };

  const activeFilterCount = countActiveFilters(options);

  const shareLabel =
    shareStatus === 'shared'
      ? t('draw.shared')
      : shareStatus === 'copied'
        ? t('draw.copied')
        : shareStatus === 'failed'
          ? t('draw.copyFailed')
          : t('draw.shareBtn');

  const linkLabel =
    linkStatus === 'copied'
      ? t('draw.linkCopied')
      : linkStatus === 'failed'
        ? t('draw.linkCopyFailed')
        : t('draw.copyLinkBtn');

  return (
    <>
      <div className="card">
        <h2 className="section-title">{t('draw.gameCountTitle')}</h2>
        <div className="count-row">
          {GAME_COUNTS.map((count) => (
            <button
              key={count}
              type="button"
              className="count-row__item"
              aria-pressed={options.gameCount === count}
              onClick={() => setGameCount(count)}
            >
              {count}
            </button>
          ))}
        </div>
        <p className="hint">
          {activeFilterCount === 0
            ? t('draw.noFilters')
            : t('draw.activeFilters', { count: activeFilterCount })}
        </p>
      </div>

      <div className="card drum-card">
        <DrawDrum
          drawing={isDrawing}
          highlightNumbers={highlightNumbers}
          onSkip={finishDraw}
          size="main"
        />
        {isDrawing && (
          <button
            type="button"
            className="btn drum-card__skip-btn"
            onClick={finishDraw}
          >
            {t('drum.skipButton')}
          </button>
        )}
      </div>

      {failure && (
        <div className="card failure" role="alert">
          {failureMessage(failure, locale)}
          <div style={{ marginTop: 10 }}>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setTab('filter')}
            >
              {t('draw.fixFilters')}
            </button>
          </div>
        </div>
      )}

      {!isDrawing && result ? (
        <>
          <ResultCard result={result} />
          <div className="btn-row">
            <button type="button" className="btn" onClick={handleShare}>
              <ShareIcon size={15} />
              {shareLabel}
            </button>
            <button type="button" className="btn" onClick={handleCopyLink}>
              <CopyIcon size={15} />
              {linkLabel}
            </button>
          </div>
        </>
      ) : (
        !isDrawing &&
        !failure && (
          <p className="empty">
            {t('draw.emptyLine1')}
            <br />
            {t('draw.emptyLine2')}
          </p>
        )
      )}

      <div style={{ height: 12 }} />
      <SeedBar />
    </>
  );
}

function countActiveFilters(options: DrawOptions): number {
  let count = 0;
  if (options.include.length > 0) count += 1;
  if (options.exclude.length > 0) count += 1;
  if (options.oddEvenBalance) count += 1;
  if (options.sumRange) count += 1;
  if (options.maxConsecutive < PICK_COUNT) count += 1;
  return count;
}
