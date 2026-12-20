/**
 * 동행복권의 과거 로또 6/45 당첨번호를 public/data/draws.json으로 갱신한다.
 *
 * 현재 홈페이지가 사용하는 /lt645/selectPstLt645InfoNew.do API는 한 요청에
 * 지정 회차 주변의 10개 회차를 반환한다. 예전 common.do API와 응답 구조가 다르므로
 * 이 스크립트는 화면 API의 data.list를 직접 검증해 사용한다.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = join(ROOT, 'public', 'data', 'draws.json');
const API_URL =
  process.env.LOTTO_API_URL?.trim() ||
  'https://www.dhlottery.co.kr/lt645/selectPstLt645InfoNew.do';
const DEFAULT_MAX = 1500;
const DEFAULT_DELAY_MS = 120;
const RETRIES = 3;
const BASE_BACKOFF_MS = 500;
const MAX_BACKOFF_MS = 4_000;
const JITTER_MS = 250;
const REQUEST_TIMEOUT_MS = 15_000;

const REQUEST_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
    '(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'application/json, text/javascript, */*; q=0.01',
  'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7',
  Referer: 'https://www.dhlottery.co.kr/lt645/result',
  'X-Requested-With': 'XMLHttpRequest',
};

/** 재시도해도 결과가 같은 오류(리다이렉트, HTML 차단, 4xx 등). 즉시 중단한다. */
class FatalFetchError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'FatalFetchError';
    this.details = details;
  }
}

const args = parseArgs(process.argv.slice(2));

function parseArgs(argv) {
  const options = { max: DEFAULT_MAX, from: null, delay: DEFAULT_DELAY_MS, dryRun: false, probe: false };
  for (const arg of argv) {
    const [key, value] = arg.split('=');
    if (key === '--max') options.max = Number.parseInt(value, 10);
    else if (key === '--from') options.from = Number.parseInt(value, 10);
    else if (key === '--delay') options.delay = Number.parseInt(value, 10);
    else if (key === '--dry-run') options.dryRun = true;
    else if (key === '--probe') options.probe = true;
    else throw new Error(`알 수 없는 옵션: ${arg}`);
  }
  if (!Number.isInteger(options.max) || options.max < 1) throw new Error('--max는 1 이상의 정수여야 합니다.');
  if (options.from !== null && (!Number.isInteger(options.from) || options.from < 1)) {
    throw new Error('--from은 1 이상의 정수여야 합니다.');
  }
  return options;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isValidBall = (n) => Number.isInteger(n) && n >= 1 && n <= 45;

/** 지수 백오프 + 지터. 일시적 네트워크 오류·타임아웃·429/5xx 재시도에만 사용한다. */
function backoffDelayMs(attempt) {
  const exp = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** (attempt - 1));
  const jitter = Math.floor(Math.random() * JITTER_MS);
  return exp + jitter;
}

/**
 * 로그에 넣을 본문 발췌.
 *
 * 차단 페이지의 앞부분은 개행과 공백만인 경우가 있다. 그대로 자르면 로그에 빈 줄만
 * 남아 원인을 못 찾으므로, 공백을 먼저 줄인 뒤 자른다.
 */
function snippet(text, limit = 200) {
  const collapsed = String(text).replace(/\s+/g, ' ').trim();
  if (collapsed.length === 0) return '(본문이 공백뿐입니다)';
  return collapsed.length > limit ? `${collapsed.slice(0, limit)}…` : collapsed;
}

/**
 * 조회 주소가 JSON 대신 HTML 을 돌려줬는지 판정한다.
 *
 * 동행복권은 IP 에 따라 **HTTP 200 으로** 조회 화면 HTML 을 돌려준다.
 * 상태 코드가 200 이라 response.ok 검사로는 걸리지 않는다 — 본문을 직접 봐야 한다.
 */
function looksLikeHtml(text) {
  return /^\s*(<!doctype|<html|<head|<script|<meta)/i.test(text);
}

function buildUrl(round) {
  const url = new URL(API_URL);
  url.searchParams.set('srchDir', 'center');
  url.searchParams.set('srchLtEpsd', String(round));
  url.searchParams.set('_', String(Date.now()));
  return url;
}

function formatDate(value) {
  if (typeof value !== 'string' || !/^\d{8}$/.test(value)) return null;
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

function toDraw(item) {
  if (typeof item !== 'object' || item === null || !Number.isInteger(item.ltEpsd) || item.ltEpsd < 1) return null;
  const numbers = [item.tm1WnNo, item.tm2WnNo, item.tm3WnNo, item.tm4WnNo, item.tm5WnNo, item.tm6WnNo];
  const date = formatDate(item.ltRflYmd);
  if (!numbers.every(isValidBall) || new Set(numbers).size !== 6 || !isValidBall(item.bnsWnNo) || numbers.includes(item.bnsWnNo) || !date) {
    return null;
  }
  return { round: item.ltEpsd, date, numbers: numbers.slice().sort((a, b) => a - b), bonus: item.bnsWnNo };
}

/**
 * 한 번 요청해서 응답 본문과 진단 정보를 함께 돌려준다.
 * redirect: 'manual' 로 3xx 리다이렉트를 따라가지 않고 즉시 진단한다.
 */
async function requestRaw(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: REQUEST_HEADERS,
    redirect: 'manual',
  });
  const location = response.headers.get('location') ?? '';
  const contentType = response.headers.get('content-type') ?? '(없음)';
  const isRedirect = response.status >= 300 && response.status < 400;
  const text = isRedirect ? '' : await response.text();
  return {
    status: response.status,
    isRedirect,
    location,
    finalUrl: response.url,
    contentType,
    text,
  };
}

/** 응답 본문에서 회차 목록을 꺼낸다. 차단/리다이렉트는 FatalFetchError 로 즉시 중단한다. */
function parseBatch(raw) {
  if (raw.isRedirect) {
    throw new FatalFetchError(
      `리다이렉트가 발생했습니다 (차단 또는 엔드포인트 변경 가능성). ` +
        `status=${raw.status} location=${raw.location || '(없음)'} url=${raw.finalUrl}`,
      { status: raw.status, location: raw.location, kind: 'redirect' },
    );
  }

  if (looksLikeHtml(raw.text)) {
    throw new FatalFetchError(
      `JSON 대신 HTML 이 왔습니다 (차단으로 보입니다). ` +
        `status=${raw.status} url=${raw.finalUrl} content-type=${raw.contentType} ` +
        `body=${snippet(raw.text)}`,
      { status: raw.status, contentType: raw.contentType, kind: 'html' },
    );
  }

  let payload;
  try {
    payload = JSON.parse(raw.text);
  } catch {
    throw new Error(
      `응답을 JSON 으로 읽지 못했습니다. ` +
        `status=${raw.status} content-type=${raw.contentType} body=${snippet(raw.text)}`,
    );
  }

  const list = payload?.data?.list;
  if (!Array.isArray(list)) {
    throw new Error(`예상과 다른 응답 구조: ${snippet(JSON.stringify(payload))}`);
  }

  const draws = list.map(toDraw);
  if (draws.some((draw) => draw === null)) {
    throw new Error('응답에 유효하지 않은 당첨번호 항목이 있습니다.');
  }
  return draws;
}

function isRetryableStatus(status) {
  return status === 429 || status >= 500;
}

async function fetchBatch(round) {
  const url = buildUrl(round);
  let lastError;
  const startedAt = Date.now();

  for (let attempt = 1; attempt <= RETRIES; attempt += 1) {
    try {
      const raw = await requestRaw(url);
      if (raw.isRedirect) return parseBatch(raw);
      if (raw.status >= 400) {
        const msg = `HTTP ${raw.status} (${raw.finalUrl}) content-type=${raw.contentType} body=${snippet(raw.text, 120)}`;
        if (!isRetryableStatus(raw.status)) {
          throw new FatalFetchError(msg, { status: raw.status, kind: 'http_fatal' });
        }
        throw new Error(msg);
      }
      return parseBatch(raw);
    } catch (error) {
      lastError = error;
      if (error instanceof FatalFetchError) {
        const elapsedMs = Date.now() - startedAt;
        throw new FatalFetchError(
          `${round}회차 조회 즉시 중단 (attempt=${attempt}/${RETRIES}, elapsed=${elapsedMs}ms): ${error.message}`,
          error.details,
        );
      }
      const reason = error?.name === 'TimeoutError' ? `요청 시간 초과(${REQUEST_TIMEOUT_MS}ms)` : error?.message ?? String(error);
      if (attempt < RETRIES) {
        const delay = backoffDelayMs(attempt);
        console.warn(`  [재시도 ${attempt}/${RETRIES}] ${round}회차 실패 — ${reason}. ${delay}ms 후 재시도합니다.`);
        await sleep(delay);
      }
    }
  }

  const elapsedMs = Date.now() - startedAt;
  throw new Error(
    `${round}회차 조회 최종 실패 (attempts=${RETRIES}, elapsed=${elapsedMs}ms): ${lastError?.message ?? lastError}`,
  );
}

function toStoredDraw(item) {
  if (typeof item !== 'object' || item === null || !Number.isInteger(item.round) || item.round < 1) return null;
  if (typeof item.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) return null;
  if (!Array.isArray(item.numbers) || item.numbers.length !== 6 || !item.numbers.every(isValidBall) || new Set(item.numbers).size !== 6) return null;
  if (!isValidBall(item.bonus) || item.numbers.includes(item.bonus)) return null;
  return { round: item.round, date: item.date, numbers: item.numbers.slice().sort((a, b) => a - b), bonus: item.bonus };
}

function readExisting() {
  try {
    const parsed = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
    const list = Array.isArray(parsed) ? parsed : parsed?.draws;
    return Array.isArray(list) ? list.map(toStoredDraw).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function serialize(draws) {
  const lines = draws.map((d) => `    { "round": ${d.round}, "date": "${d.date}", "numbers": [${d.numbers.join(', ')}], "bonus": ${d.bonus} }`);
  return `{\n  "version": 1,\n  "updatedAt": "${new Date().toISOString()}",\n  "draws": [\n${lines.join(',\n')}\n  ]\n}\n`;
}

/**
 * 수집하지 않고 조회 응답만 진단한다. 차단 여부를 확인하는 용도.
 * 재시도 없이 한 번만 요청하고, 리다이렉트·본문 상태를 그대로 보여준다.
 */
async function probe(round) {
  const url = buildUrl(round);
  console.log(`요청 URL    : ${url}`);
  console.log(`조회 주소   : ${API_URL}${process.env.LOTTO_API_URL?.trim() ? ' (LOTTO_API_URL 사용)' : ' (기본값)'}`);

  const raw = await requestRaw(url);
  console.log(`상태 코드   : ${raw.status}`);
  if (raw.isRedirect) console.log(`리다이렉트  : ${raw.location || '(Location 헤더 없음)'}`);
  console.log(`최종 URL    : ${raw.finalUrl}`);
  console.log(`content-type: ${raw.contentType}`);
  console.log(`본문 길이   : ${raw.text.length}자`);
  if (!raw.isRedirect) console.log(`본문 앞부분 : ${snippet(raw.text)}`);

  try {
    const draws = parseBatch(raw);
    console.log(`판정        : 정상 — ${draws.length}건`);
    console.log(draws.map((draw) => `${draw.round}회 (${draw.date})`).join(', ') || '당첨 회차 없음');
  } catch (error) {
    console.log(`판정        : 실패 — ${error.message}`);
    if (raw.isRedirect || looksLikeHtml(raw.text)) {
      console.log(
        '이 IP 에서는 조회가 제한되었을 수 있습니다. 한국 IP 에서 `npm run update-draws` 로 받아 ' +
          '커밋하거나, 시크릿 LOTTO_API_URL 에 우회 주소를 설정하세요.',
      );
    }
    process.exitCode = 1;
  }
}

async function main() {
  if (args.probe) return probe(args.from ?? 1);

  const existing = readExisting();
  const byRound = new Map(existing.map((draw) => [draw.round, draw]));
  const lastStored = existing.reduce((max, draw) => Math.max(max, draw.round), 0);
  const start = args.from ?? lastStored + 1;
  console.log(`데이터 파일: ${DATA_FILE}`);
  console.log(`저장된 회차: ${existing.length}건 (최신 ${lastStored || '없음'}회)`);
  console.log(`${start}회차부터 최대 ${args.max}회차까지 조회합니다.`);

  let nextRound = start;
  let added = 0;
  const initialOffset = existing.length === 0 ? 4 : 0;
  while (nextRound < start + args.max) {
    const draws = await fetchBatch(nextRound + initialOffset);
    const usable = draws.filter((draw) => draw.round >= nextRound && draw.round < start + args.max);
    if (usable.length === 0) break;

    for (const draw of usable) {
      if (!byRound.has(draw.round)) added += 1;
      byRound.set(draw.round, draw);
    }
    const highest = Math.max(...usable.map((draw) => draw.round));
    nextRound = highest + 1;
    if (added > 0 && added % 50 === 0) console.log(`  ... ${added}건 수집 (${highest}회차)`);
    if (nextRound < start + args.max) await sleep(args.delay);
  }

  const merged = Array.from(byRound.values()).sort((a, b) => a.round - b.round);
  const changed = JSON.stringify(merged) !== JSON.stringify(existing);
  console.log(added > 0 ? `새로 받은 회차: ${added}건` : '새로 받은 회차가 없습니다.');
  if (!changed) return console.log('변경 사항이 없어 파일을 그대로 둡니다.');
  if (args.dryRun) return console.log(`[dry-run] 총 ${merged.length}건을 저장하지 않고 종료합니다.`);
  mkdirSync(dirname(DATA_FILE), { recursive: true });
  writeFileSync(DATA_FILE, serialize(merged));
  console.log(`저장 완료: 총 ${merged.length}건 (최신 ${merged.at(-1).round}회차)`);
}

main().catch((error) => {
  console.error('=== 당첨 번호 수집 실패 요약 ===');
  console.error(`유형: ${error.name || 'Error'}`);
  console.error(`원인: ${error.message}`);
  console.error(`엔드포인트: ${API_URL}${process.env.LOTTO_API_URL?.trim() ? ' (LOTTO_API_URL)' : ' (기본값)'}`);
  process.exit(1);
});
