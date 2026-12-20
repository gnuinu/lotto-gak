import {
  MAX_BALL,
  MAX_GAME_COUNT,
  MIN_BALL,
  defaultOptions,
  type Ball,
  type DrawOptions,
  type HistoryEntry,
} from '../domain/index.ts';
import { translate, useI18n } from '../i18n/index.ts';
import { formatDateTime } from './format.ts';

function downloadBlob(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** 이력을 JSON 파일로 내려받는다. */
export function exportHistoryJson(history: HistoryEntry[]): void {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    count: history.length,
    entries: history,
  };
  downloadBlob(
    JSON.stringify(payload, null, 2),
    `lotto-gak-history-${new Date().toISOString().slice(0, 10)}.json`,
    'application/json;charset=utf-8',
  );
}

function escapeCsvCell(value: string | number): string {
  const text = String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** 이력을 CSV 파일(Excel 한글 호환 BOM 포함)로 내려받는다. */
export function exportHistoryCsv(
  history: HistoryEntry[],
  headers: string = translate(useI18n.getState().locale, 'history.csvHeaders'),
): void {
  const rows: string[] = [headers];
  for (const entry of history) {
    const dt = formatDateTime(entry.result.createdAt);
    for (const game of entry.result.games) {
      rows.push(
        [dt, entry.result.seed, game.label, ...game.numbers]
          .map(escapeCsvCell)
          .join(','),
      );
    }
  }
  downloadBlob(
    `\uFEFF${rows.join('\n')}\n`,
    `lotto-gak-history-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8',
  );
}

/** 현재 시드와 조건을 담은 해시 딥링크를 만든다. */
export function buildSeedShareUrl(seed: number, options: DrawOptions): string {
  const params = new URLSearchParams();
  params.set('seed', String(seed));
  params.set('n', String(options.gameCount));
  if (options.include.length > 0) params.set('inc', options.include.join(','));
  if (options.exclude.length > 0) params.set('exc', options.exclude.join(','));
  if (!options.oddEvenBalance) params.set('oe', '0');
  if (options.sumRange) params.set('sum', `${options.sumRange[0]}-${options.sumRange[1]}`);
  params.set('mc', String(options.maxConsecutive));

  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#${params.toString()}`;
}

function parseBallList(raw: string | null): Ball[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => Number.parseInt(s, 10))
    .filter((n) => Number.isInteger(n) && n >= MIN_BALL && n <= MAX_BALL);
}

/** 해시 딥링크에서 시드와 조건을 안전하게 복원한다. */
export function parseSeedShareHash(
  hash: string,
): { seed: number; options: DrawOptions } | null {
  const trimmed = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!trimmed.includes('seed=')) return null;

  const params = new URLSearchParams(trimmed);
  const seedRaw = params.get('seed')?.trim() ?? '';
  if (!/^\d+$/.test(seedRaw)) return null;
  const seed = Number(seedRaw);
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) return null;

  const base = defaultOptions();
  const n = Number.parseInt(params.get('n') ?? '', 10);
  if (Number.isInteger(n) && n >= 1 && n <= MAX_GAME_COUNT) {
    base.gameCount = n;
  }

  base.include = parseBallList(params.get('inc'));
  base.exclude = parseBallList(params.get('exc'));
  if (params.get('oe') === '0') base.oddEvenBalance = false;

  const sumRaw = params.get('sum');
  if (sumRaw) {
    const parts = sumRaw.split('-').map((s) => Number.parseInt(s, 10));
    if (parts.length === 2 && parts.every((v) => Number.isInteger(v))) {
      base.sumRange = [parts[0], parts[1]];
    }
  }

  const mc = Number.parseInt(params.get('mc') ?? '', 10);
  if (Number.isInteger(mc) && mc >= 1) base.maxConsecutive = mc;

  return { seed, options: base };
}
