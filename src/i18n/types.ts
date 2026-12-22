export type Locale = 'ko' | 'en' | 'ja' | 'zh';

export const LOCALES: readonly Locale[] = ['ko', 'en', 'ja', 'zh'] as const;

export const LOCALE_LABELS: Record<Locale, string> = {
  ko: 'KO',
  en: 'EN',
  ja: 'JA',
  zh: 'ZH',
};

export const HTML_LANG: Record<Locale, string> = {
  ko: 'ko',
  en: 'en',
  ja: 'ja',
  zh: 'zh-CN',
};

export interface Messages {
  // App & Meta
  'app.docTitle': string;
  'app.docDesc': string;
  'app.title': string;
  'app.subtitle': string;
  'app.logoAlt': string;
  'app.backToHome': string;
  'app.dismissNotice': string;

  // Controls
  'controls.themeToLight': string;
  'controls.themeToDark': string;
  'controls.motionOn': string;
  'controls.motionOff': string;
  'controls.soundOn': string;
  'controls.soundOff': string;
  'controls.languageLabel': string;

  // Landing
  'landing.headline': string;
  'landing.subcopy': string;
  'landing.startCta': string;
  'landing.latest': string;
  'landing.latestMore': string;
  'landing.feature1Title': string;
  'landing.feature1Desc': string;
  'landing.feature2Title': string;
  'landing.feature2Desc': string;
  'landing.feature3Title': string;
  'landing.feature3Desc': string;

  // Tabs
  'tabs.ariaLabel': string;
  'tabs.draw': string;
  'tabs.filter': string;
  'tabs.history': string;
  'tabs.win': string;

  // Bottom bar
  'bottom.drawButton': string;
  'bottom.disclaimer': string;

  // Draw panel
  'draw.gameCountTitle': string;
  'draw.noFilters': string;
  'draw.activeFilters': string;
  'draw.fixFilters': string;
  'draw.emptyLine1': string;
  'draw.emptyLine2': string;
  'draw.shareBtn': string;
  'draw.shared': string;
  'draw.copied': string;
  'draw.copyFailed': string;
  'draw.copyLinkBtn': string;
  'draw.linkCopied': string;
  'draw.linkCopyFailed': string;

  // Result card
  'result.reproCode': string;
  'result.sum': string;

  // Seed / Repro code bar
  'seed.title': string;
  'seed.placeholder': string;
  'seed.ariaLabel': string;
  'seed.apply': string;
  'seed.invalid': string;
  'seed.hint': string;

  // Filter panel
  'filter.gridTitle': string;
  'filter.clearSelection': string;
  'filter.includeLabel': string;
  'filter.excludeLabel': string;
  'filter.gridHint': string;
  'filter.ballAria': string;
  'filter.ballInclude': string;
  'filter.ballExclude': string;
  'filter.ballNone': string;
  'filter.oddEvenTitle': string;
  'filter.oddEvenDesc': string;
  'filter.sumTitle': string;
  'filter.sumDesc': string;
  'filter.sumToggleAria': string;
  'filter.sumMinAria': string;
  'filter.sumMaxAria': string;
  'filter.consecutiveTitle': string;
  'filter.consecutiveNone': string;
  'filter.consecutiveTwo': string;
  'filter.consecutiveThree': string;
  'filter.consecutiveAny': string;
  'filter.consecutiveHint': string;
  'filter.resetAll': string;

  // Notice
  'notice.maxInclude': string;

  // History panel
  'history.emptyLine1': string;
  'history.emptyLine2': string;
  'history.count': string;
  'history.exportJson': string;
  'history.exportCsv': string;
  'history.clearConfirm': string;
  'history.delete': string;
  'history.cancel': string;
  'history.clearAll': string;
  'history.restore': string;
  'history.copy': string;
  'history.copyAria': string;
  'history.deleteAria': string;
  'history.csvHeaders': string;

  // Win panel
  'win.loading': string;
  'win.unavailableTitle': string;
  'win.unavailableDesc1': string;
  'win.unavailableDesc2': string;
  'win.empty': string;
  'win.prevRound': string;
  'win.nextRound': string;
  'win.roundLabel': string;
  'win.dataRange': string;
  'win.goLatest': string;
  'win.bonus': string;

  // Manual check
  'manual.title': string;
  'manual.clear': string;
  'manual.hint': string;
  'manual.selectedAria': string;
  'manual.unselectedAria': string;
  'manual.progress': string;
  'manual.noRank': string;
  'manual.rankBadge': string;
  'manual.matchCount': string;
  'manual.plusBonus': string;

  // My numbers check
  'myCheck.title': string;
  'myCheck.empty': string;
  'myCheck.summary': string;
  'myCheck.noMatches': string;
  'myCheck.hiddenMore': string;
  'myCheck.footnote': string;

  // Frequency card
  'freq.title': string;
  'freq.recent50': string;
  'freq.recent100': string;
  'freq.all': string;
  'freq.summary': string;
  'freq.collapse': string;
  'freq.expandAll': string;
  'freq.footnote': string;

  // 45-ball drum
  'drum.mixing': string;
  'drum.tapToSkip': string;
  'drum.skipButton': string;
  'drum.dragHint': string;
  'drum.drawingAria': string;
  'drum.idleAria': string;
  'drum.staticAria': string;

  // Ball aria
  'ball.aria': string;

  // Error boundary
  'error.title': string;
  'error.desc': string;
  'error.retry': string;
  'error.reload': string;

  // Share text & failure messages
  'share.header': string;
  'share.reproCode': string;
  'share.disclaimer': string;
  'failure.FILTER_TOO_STRICT': string;
  'failure.INVALID_GAME_COUNT': string;
  'failure.INVALID_BALL': string;
  'failure.TOO_MANY_INCLUDE': string;
  'failure.INCLUDE_EXCLUDE_OVERLAP': string;
  'failure.NOT_ENOUGH_CANDIDATES': string;
  'failure.INVALID_SUM_RANGE': string;
  'failure.INVALID_MAX_CONSECUTIVE': string;
  'failure.DEFAULT': string;
}
