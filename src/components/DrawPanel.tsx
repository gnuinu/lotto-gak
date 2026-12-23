import { useEffect, useMemo, useRef, useState } from 'react';

import {
  MAX_GAME_COUNT,
  PICK_COUNT,
  type DrawOptions,
} from '../domain/index.ts';
import { useI18n } from '../i18n/index.ts';
import { buildDrawShow } from '../lib/drawShow.ts';
import { buildSeedShareUrl, parseSeedShareHash } from '../lib/export.ts';
import { failureMessage, formatResultText } from '../lib/format.ts';
import { playCopyFeedback } from '../lib/sfx.ts';
import { copyToClipboard, shareOrCopy } from '../lib/share.ts';
import { useLottoStore } from '../store/useLottoStore.ts';
import { useMotion } from '../store/useMotion.ts';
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
  const pendingResult = useLottoStore((s) => s.pendingResult);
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

  // 추첨 장면: 게임 하나가 받침에 다 놓일 때마다 결과 줄을 하나씩 연다
  const show = useMemo(
    () => (pendingResult ? buildDrawShow(pendingResult.games.map((g) => g.numbers)) : null),
    [pendingResult],
  );
  const placed = result ? result.games[result.games.length - 1].numbers : null;
  const [revealed, setRevealed] = useState(0);
  const drumRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const wasDrawing = useRef(false);

  useEffect(() => {
    setRevealed(0);
    if (!show) return;
    const timers = show.rowDone.map((sec, i) => window.setTimeout(() => setRevealed(i + 1), sec * 1000));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [show]);

  // 뽑는 동안은 통이, 끝나면 결과가 보이게 옮긴다. 하단 고정 바에 가리지 않는 위치는 CSS 가 정한다.
  useEffect(() => {
    const behavior = useMotion.getState().enabled ? 'smooth' : 'auto';
    if (isDrawing) drumRef.current?.scrollIntoView({ behavior, block: 'nearest' });
    else if (wasDrawing.current) resultRef.current?.scrollIntoView({ behavior, block: 'nearest' });
    wasDrawing.current = isDrawing;
  }, [isDrawing]);

  // 애니메이션을 껐으면 섞는 장면 없이 바로 나오므로, 방금 뽑은 결과가 보이는 자리로 간다
  useEffect(() => {
    if (!result || useMotion.getState().enabled || Date.now() - result.createdAt > 1500) return;
    resultRef.current?.scrollIntoView({ behavior: 'auto', block: 'nearest' });
  }, [result]);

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

  const card = isDrawing ? pendingResult : result;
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
    <div className="draw-layout">
      <div className="draw-layout__machine">
        <div className="card count-card">
          <h2 className="section-title">{t('draw.gameCountTitle')}</h2>
          <div className="count-row">
            {GAME_COUNTS.map((count) => (
              <button
                key={count}
                type="button"
                className="count-row__item"
                aria-pressed={options.gameCount === count}
                disabled={isDrawing}
                onClick={() => setGameCount(count)}
              >
                {count}
              </button>
            ))}
          </div>
          <button type="button" className="count-card__filters" onClick={() => setTab('filter')}>
            {activeFilterCount === 0 ? t('draw.noFilters') : t('draw.activeFilters', { count: activeFilterCount })}
          </button>
        </div>

        <div className="card drum-card" ref={drumRef}>
          <DrawDrum show={isDrawing ? show : null} placed={placed} onSkip={finishDraw} size="main" />
        </div>
      </div>

      <div className="draw-layout__result">
        {failure && (
          <div className="card failure" role="alert">
            {failureMessage(failure, locale)}
            <div style={{ marginTop: 10 }}>
              <button type="button" className="btn btn--ghost" onClick={() => setTab('filter')}>
                {t('draw.fixFilters')}
              </button>
            </div>
          </div>
        )}

        {card && (
          <div className="result-block" ref={resultRef}>
            <ResultCard key={card.seed} result={card} revealed={isDrawing ? revealed : undefined} />
            <div className={`btn-row${isDrawing ? ' is-hidden' : ''}`}>
              <button type="button" className="btn" onClick={handleShare}>
                <ShareIcon size={17} />
                {shareLabel}
              </button>
              <button type="button" className="btn" onClick={handleCopyLink}>
                <CopyIcon size={17} />
                {linkLabel}
              </button>
            </div>
          </div>
        )}

        {!card && !failure && (
          <p className="empty">
            {t('draw.emptyLine1')}
            <br />
            {t('draw.emptyLine2')}
          </p>
        )}

        <SeedBar />
      </div>
    </div>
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
