import './style.css';
import { Game, ITEMS, FLIGHT_SECONDS, SCENES, isFlyingSpecies, rateRound } from './game.ts';
import type { Item, Rank, Reaction, Species } from './game.ts';
import { getLocale, setLocale, t, isMessageKey, funnyMessage } from './i18n.ts';
import type { MessageKey } from './i18n.ts';
import { fetchWeather } from './weather.ts';
import type { Weather } from './weather.ts';

try {
  const preference = localStorage.getItem('orchard-language');
  if (preference === 'cs' || preference === 'en') setLocale(preference);
} catch { /* The Czech default also works without device storage. */ }

function text(key: MessageKey): string {
  return `<span data-i18n="${key}">${t(key)}</span>`;
}
const itemKeys = {
  apple: { tag: 'appleTag', name: 'appleName', description: 'appleDescription' },
  can: { tag: 'canTag', name: 'canName', description: 'canDescription' },
  poop: { tag: 'poopTag', name: 'poopName', description: 'poopDescription' },
  icecream: { tag: 'icecreamTag', name: 'icecreamName', description: 'icecreamDescription' },
  snowball: { tag: 'snowballTag', name: 'snowballName', description: 'snowballDescription' },
  horseshoe: { tag: 'horseshoeTag', name: 'horseshoeName', description: 'horseshoeDescription' },
} as const;
const targetKeys: Record<Species, MessageKey> = {
  cat: 'catTarget', bird: 'birdTarget', monkey: 'monkeyTarget', bat: 'batTarget', crocodile: 'crocodileTarget', mouse: 'mouseTarget',
};

const icons = {
  leaf: '<path d="M19 3C8 2 3 7 5 14c2 6 13 5 14-11Z"/><path d="m3 21 12-13"/>',
  sound: '<path d="m11 5-6 4H2v6h3l6 4V5ZM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  muted: '<path d="m11 5-6 4H2v6h3l6 4V5Zm5 4 6 6m0-6-6 6"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  crosshair: '<circle cx="12" cy="12" r="7"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/>',
  trophy: '<path d="M7 3h10v5c0 8-10 8-10 0V3Zm0 2H3v3c0 4 4 4 5 4m9-7h4v3c0 4-4 4-5 4m-4 1v6m-5 2h10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  question: '<circle cx="12" cy="12" r="9"/><path d="M9 8a3 3 0 1 1 4 3c-1 0-1 1-1 3m0 3h.01"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
} as const;
function icon(name: keyof typeof icons, className = ''): string {
  return `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <div class="page-shell">
    <header class="site-header">
      <a class="brand" href="./" data-i18n-aria="brandHome" aria-label="${t('brandHome')}">
        <span class="brand-mark">${icon('leaf')}</span>
        <span>SEJMI<span class="brand-second">KOČKU<span class="brand-period">.</span></span></span>
      </a>
      <nav data-i18n-aria="mainNavigation" aria-label="${t('mainNavigation')}">
        <span class="nav-active" data-i18n="orchard">${t('orchard')}</span>
        <button class="nav-help" id="help" data-i18n-aria="help" aria-label="${t('help')}">${icon('question')}${text('help')}</button>
        <button class="nav-help" id="show-leaderboard" data-i18n-aria="leaderboardNav" aria-label="${t('leaderboardNav')}">${icon('trophy')}${text('leaderboardNav')}</button>
      </nav>
      <div class="header-actions"><div class="language-switch" role="group" data-i18n-aria="language" aria-label="${t('language')}"><button data-locale="en" aria-label="English" aria-pressed="${getLocale() === 'en'}">EN</button><button data-locale="cs" aria-label="Čeština" aria-pressed="${getLocale() === 'cs'}">CS</button></div><span class="free-tag"><span></span>${text('freeTag')}</span></div>
    </header>

    <main>
      <div class="page-intro">
        <div><p class="eyebrow"><span class="tiny-line"></span>${text('original')}</p>
        <h1>${text('protect')}<span class="heading-dot">.</span></h1>
        <p class="intro-description" data-i18n="introDescription">${t('introDescription')}</p></div>
        <div class="weather"><span class="sun-icon" id="weather-icon" aria-hidden="true">&#9728;</span><div><span id="weather-summary">${t('weatherLoading')}</span><small data-i18n="weatherNote">${t('weatherNote')}</small></div></div>
      </div>

      <div class="game-layout">
        <section class="game-panel" data-i18n-aria="gameRegion" aria-label="${t('gameRegion')}">
          <div class="stage" id="stage">
            <div class="landscape" aria-hidden="true"></div>
            <div class="ambience" aria-hidden="true">
              <span class="ambient-cloud"></span><span class="ambient-cloud"></span>
              <span class="ambient-leaf"></span><span class="ambient-leaf"></span><span class="ambient-leaf"></span>
              <span class="ambient-wave"></span>
            </div>
            <canvas id="game" tabindex="0" data-i18n-aria="canvasLabel" aria-label="${t('canvasLabel')}"></canvas>
            <div id="target-buttons" class="target-buttons" data-i18n-aria="targetsLabel" aria-label="${t('targetsLabel')}"></div>
            <div class="hud">
              <div class="stat score-stat">${icon('crosshair')}<div><span class="stat-label" data-i18n="score">${t('score')}</span><strong id="score">0000</strong></div></div>
              <div class="stat timer-stat">${icon('clock')}<div><span class="stat-label" data-i18n="time">${t('time')}</span><strong id="timer">01:00</strong></div></div>
              <div class="stat best-stat">${icon('trophy')}<div><span class="stat-label" data-i18n="best">${t('best')}</span><strong id="best">0000</strong></div></div>
              <button id="pause" class="field-button" data-i18n-aria="pause" aria-label="${t('pause')}" disabled>${icon('pause')}</button>
            </div>
            <div id="intro" class="intro-overlay">
              <span class="scene-label"><span></span>${text('welcome')}</span>
              <h2 data-i18n-html="hero">${t('hero')}</h2>
              <p data-i18n-html="heroDescription">${t('heroDescription')}</p>
              <div class="intro-actions"><button class="primary-button" id="start" disabled>${t('loading')}</button><button id="intro-leaderboard" class="intro-leaderboard">${icon('trophy')}<span data-i18n="leaderboardShow">${t('leaderboardShow')}</span></button></div>
              <span class="start-detail" data-i18n-html="roundDetails">${t('roundDetails')}</span>
              <span class="harmless-note" data-i18n="harmless">${t('harmless')}</span>
            </div>
            <div id="demo-label" class="demo-label" aria-hidden="true">${text('wanted')}<svg viewBox="0 0 80 50"><path d="M3 4Q68-3 62 35m-12-9 13 11 10-15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></div>
            <div id="play-hint" class="play-hint" hidden>${icon('crosshair')}${text('playHint')}</div>
            <div id="held-item" class="held-item" aria-hidden="true"><div class="hand"><span></span></div><img src="/art/apple.svg" alt="" /></div>

            <div id="pause-overlay" class="modal-overlay" hidden>
              <div class="round-card"><span class="card-eyebrow" data-i18n="pauseEyebrow">${t('pauseEyebrow')}</span><h2 data-i18n="pauseHeading">${t('pauseHeading')}</h2><p data-i18n-html="pauseDescription">${t('pauseDescription')}</p><button id="resume" class="primary-button">${text('resume')}${icon('arrow')}</button></div>
            </div>
            <div id="results" class="modal-overlay" hidden>
              <div class="round-card">
                <span class="card-eyebrow" data-i18n="resultEyebrow">${t('resultEyebrow')}</span>
                <h2 id="result-title">${t('resultHeading')}</h2>
                <p id="result-message"></p>
                <div class="result-score" id="result-score">0</div><span class="result-score-label" data-i18n="resultPoints">${t('resultPoints')}</span>
                <div class="result-stats"><div><strong id="result-hits">0</strong><span data-i18n="resultHits">${t('resultHits')}</span></div><div><strong id="result-accuracy">0%</strong><span data-i18n="resultAccuracy">${t('resultAccuracy')}</span></div><div><strong id="result-combo">0</strong><span data-i18n="resultCombo">${t('resultCombo')}</span></div></div>
                <div id="result-rank" class="result-rank"><span class="card-eyebrow" data-i18n="resultRankLabel">${t('resultRankLabel')}</span><strong id="result-rank-title"></strong><p id="result-rank-text"></p></div>
                <p id="save-status" class="save-status" role="status"></p><button id="retry-save" class="text-button" data-i18n="retrySave" hidden>${t('retrySave')}</button>
                <form id="leaderboard-form" class="leaderboard-form" hidden novalidate>
                  <strong data-i18n="leaderboardQualified">${t('leaderboardQualified')}</strong>
                  <label for="leaderboard-name" data-i18n="leaderboardName">${t('leaderboardName')}</label>
                  <input id="leaderboard-name" name="name" maxlength="20" autocomplete="nickname" required />
                  <div class="leaderboard-form-actions"><button id="submit-score" class="primary-button" type="submit" data-i18n="leaderboardSubmit">${t('leaderboardSubmit')}</button><button id="skip-score" class="text-button" type="button" data-i18n="leaderboardSkip">${t('leaderboardSkip')}</button></div>
                </form>
                <p id="leaderboard-submit-status" class="leaderboard-submit-status" role="status"></p>
                <button id="restart" class="primary-button">${text('restart')}${icon('arrow')}</button>
                <button id="results-leaderboard" class="text-button" data-i18n="leaderboardShow">${t('leaderboardShow')}</button>
              </div>
            </div>
          </div>
          <div class="field-footer"><div class="field-messages"><div class="feedback-line"><span class="live-dot"></span><span id="feedback" role="status">${t('quiet')}</span></div><div id="combo" class="combo-pill" hidden>${icon('bolt')}<span id="combo-count"></span><strong id="combo-message"></strong></div><div class="scene-location" id="scene-location" hidden></div></div><div class="field-controls"><a class="weather-credit" href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a><button class="sound-button" id="sound" aria-label="${t('turnSoundOn')}" aria-pressed="false">${icon('muted')}<span>${t('soundOff')}</span></button></div></div>
        </section>

        <aside class="toolkit" data-i18n-aria="selectItem" aria-label="${t('selectItem')}">
          <div class="toolkit-heading"><span class="eyebrow" data-i18n="pick">${t('pick')}</span><span class="ammo-tag" data-i18n="ammo">${t('ammo')}</span></div>
          <h2>${text('toolkit')}<span class="heading-dot">.</span></h2>
          <p class="toolkit-subtitle" data-i18n="toolkitDescription">${t('toolkitDescription')}</p>
          <div class="item-list" role="group" data-i18n-aria="selectItem" aria-label="${t('selectItem')}">
            ${ITEMS.map((item, index) => `<button class="item-button ${index === 0 ? 'selected' : ''}" data-item="${item.id}" aria-pressed="${index === 0}" aria-label="${t(itemKeys[item.id].tag)}: ${t(itemKeys[item.id].name)}"><span class="item-art"><img src="/art/${item.id}.svg" alt="" /></span><span class="item-info"><span class="item-tag" data-i18n="${itemKeys[item.id].tag}">${t(itemKeys[item.id].tag)}</span><strong data-i18n="${itemKeys[item.id].name}">${t(itemKeys[item.id].name)}</strong></span><span class="item-check">${index === 0 ? '&#10003;' : index + 1}</span></button>`).join('')}
          </div>
          <p id="item-description" class="item-description">${t('appleDescription')}</p>
          <div class="how-to"><span class="eyebrow" data-i18n="guideEyebrow">${t('guideEyebrow')}</span><div><span class="step-number">01</span><p><strong data-i18n="guideSpot">${t('guideSpot')}</strong>${text('guideSpotDescription')}</p></div><div><span class="step-number">02</span><p><strong data-i18n="guideThrow">${t('guideThrow')}</strong>${text('guideThrowDescription')}</p></div><div><span class="step-number">03</span><p><strong data-i18n="guideStreak">${t('guideStreak')}</strong>${text('guideStreakDescription')}</p></div></div>
          <div class="orchard-record">${icon('trophy')}<div><span data-i18n="orchardRecord">${t('orchardRecord')}</span><strong id="server-best">&mdash;</strong><small id="record-status">${t('recordLoading')}</small><button id="retry-record" class="text-button" data-i18n="retry" hidden>${t('retry')}</button></div><span class="record-star">&#10038;</span></div>
        </aside>
      </div>
      <div class="bottom-note">${text('bottomNote')}<span>${text('animalsNote')}${icon('leaf')}</span></div>
      <p id="storage-notice" class="storage-notice" role="status" hidden></p>
    </main>
    <footer class="site-footer">${text('footerLeft')}${text('footerRight')}</footer>
  </div>

  <dialog id="help-dialog" aria-labelledby="help-title"><button id="close-help" class="dialog-close" data-i18n-aria="helpClose" aria-label="${t('helpClose')}">${icon('close')}</button><span class="card-eyebrow" data-i18n="helpEyebrow">${t('helpEyebrow')}</span><h2 id="help-title" data-i18n-html="helpHeading">${t('helpHeading')}</h2><p data-i18n-html="helpIntro">${t('helpIntro')}</p><ol><li data-i18n-html="helpItem">${t('helpItem')}</li><li data-i18n-html="helpAim">${t('helpAim')}</li><li data-i18n-html="helpStreak">${t('helpStreak')}</li></ol><p class="keyboard-note" data-i18n-html="helpKeyboard">${t('helpKeyboard')}</p><p class="keyboard-note" data-i18n="helpStorage">${t('helpStorage')}</p><button id="got-it" class="primary-button">${text('gotIt')}${icon('arrow')}</button></dialog>
  <dialog id="leaderboard-dialog" aria-labelledby="leaderboard-title"><button id="close-leaderboard" class="dialog-close" data-i18n-aria="leaderboardClose" aria-label="${t('leaderboardClose')}">${icon('close')}</button><span class="card-eyebrow" data-i18n="leaderboardNav">${t('leaderboardNav')}</span><h2 id="leaderboard-title" data-i18n="leaderboardTitle">${t('leaderboardTitle')}</h2><p data-i18n="leaderboardDescription">${t('leaderboardDescription')}</p><p id="leaderboard-state" role="status">${t('leaderboardLoading')}</p><ol id="leaderboard-list" class="leaderboard-list"></ol><button id="retry-leaderboard" class="text-button" data-i18n="retry" hidden>${t('retry')}</button></dialog>
`;

function element<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing game element: ${selector}`);
  return found;
}

const game = new Game();
const stage = element<HTMLDivElement>('#stage');
const canvas = element<HTMLCanvasElement>('#game');
const context = canvas.getContext('2d');
if (!context) throw new Error('This game needs a browser with Canvas 2D support.');
const ctx = context;
const targetButtons = element<HTMLDivElement>('#target-buttons');
const dialog = element<HTMLDialogElement>('#help-dialog');
const leaderboardDialog = element<HTMLDialogElement>('#leaderboard-dialog');
const images = new Map<string, HTMLImageElement>();
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let width = 1000;
let height = 600;
let best = 0;
let serverBest: number | null = null;
let sound = false;
let audio: AudioContext | undefined;
let aim = { x: 0.6, y: 0.45 };
let aiming = false;
let pointerId: number | null = null;
let lastFrame = 0;
let visualTime = 0;
let lastUI = '';
let lastHits = 0;
let helpPaused = false;
let saveGeneration = 0;
let savedScore: number | null = null;
let uiPhase = game.phase;
let recordMessage: MessageKey = 'recordLoading';
let saveMessage: MessageKey | null = null;
let noticeMessage: MessageKey | null = null;
let resultHeading: MessageKey = 'resultHeading';
let resultRank: Rank = 'rookie';
function renderRank(): void {
  const key = resultRank.charAt(0).toUpperCase() + resultRank.slice(1);
  element('#result-rank').dataset.rank = resultRank;
  element('#result-rank-title').textContent = t(`rank${key}Title` as MessageKey);
  element('#result-rank-text').textContent = t(`rank${key}Text` as MessageKey);
}
let comboMessageIndex = -1;
let previousCombo = 0;
let artworkReady = false;
let weather: Weather | null = null;
let weatherFailed = false;
let weatherGeneration = 0;
let leaderboardReadGeneration = 0;
let leaderboardPaused = false;
let leaderboardMessage: MessageKey | null = null;
let leaderboardState: MessageKey | null = 'leaderboardLoading';
let submissionId: string | null = null;
let submissionName: string | null = null;
let leaderboardDismissed = false;

function weatherSummary(): string {
  return weather ? `${Math.round(weather.temperature)} °C · ${t(weather.condition)}${weather.isDay ? '' : ` · ${t('night')}`}` :
    t(weatherFailed ? 'weatherUnavailable' : 'weatherLoading');
}

async function updateWeather(): Promise<void> {
  const generation = ++weatherGeneration;
  const scene = SCENES[Math.max(0, game.sceneIndex)];
  weather = null;
  weatherFailed = false;
  stage.dataset.weather = 'unknown';
  stage.dataset.night = 'false';
  stage.dataset.wind = 'unknown';
  stage.style.removeProperty('--cloud-duration');
  stage.style.removeProperty('--leaf-duration');
  lastUI = '';
  renderUI();
  try {
    const result = await fetchWeather(scene.latitude, scene.longitude);
    if (generation !== weatherGeneration) return;
    weather = result;
    stage.dataset.weather = weather.condition;
    stage.dataset.night = String(!weather.isDay);
    const horizontalWind = -Math.sin(weather.windDirection * Math.PI / 180);
    stage.dataset.wind = weather.windSpeed < 1 || Math.abs(horizontalWind) < 0.1
      ? 'calm' : horizontalWind > 0 ? 'east' : 'west';
    const drift = Math.min(45, weather.windSpeed * Math.abs(horizontalWind));
    stage.style.setProperty('--cloud-duration', `${Math.max(16, 70 - drift)}s`);
    stage.style.setProperty('--leaf-duration', `${Math.max(3, 10 - drift / 6)}s`);
  } catch {
    if (generation !== weatherGeneration) return;
    weatherFailed = true;
  }
  lastUI = '';
  renderUI();
}

const format = (score: number) => score.toLocaleString('en-US', { minimumIntegerDigits: 4, useGrouping: false });

function storageNotice(message: MessageKey): void {
  noticeMessage = message;
  const notice = element('#storage-notice');
  notice.hidden = false;
  notice.textContent = t(message);
}
try {
  const value = Number(localStorage.getItem('orchard-personal-best') ?? 0);
  if (Number.isInteger(value) && value >= 0 && value <= 120000) best = value;
} catch {
  storageNotice('storageUnavailable');
}

function persistBest(): void {
  best = Math.max(best, game.score);
  try { localStorage.setItem('orchard-personal-best', String(best)); }
  catch { storageNotice('storageFailed'); }
}

interface LeaderboardEntry { name: string; score: number }
interface ScoreResponse { best: number; leaderboard: LeaderboardEntry[]; qualified?: boolean }
interface ScoreSubmission { score: number; name?: string; submissionId?: string }
let leaderboardEntries: LeaderboardEntry[] = [];

function validScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 120000 && value % 50 === 0;
}

async function scoreRequest(submission?: ScoreSubmission): Promise<ScoreResponse> {
  const response = await fetch('/api/scores', {
    method: submission === undefined ? 'GET' : 'POST',
    headers: submission === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: submission === undefined ? undefined : JSON.stringify(submission),
    signal: AbortSignal.timeout(10000),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Record service returned ${response.status}.`);
  const result: unknown = await response.json();
  if (typeof result !== 'object' || result === null || !('best' in result) ||
      !validScore(result.best) || !('leaderboard' in result) || !Array.isArray(result.leaderboard) ||
      result.leaderboard.length > 10 || (submission !== undefined && (!('qualified' in result) || typeof result.qualified !== 'boolean'))) {
    throw new Error('The record service returned an invalid leaderboard.');
  }
  let previous = result.best;
  const entries: LeaderboardEntry[] = result.leaderboard.map((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null || !('name' in entry) ||
        typeof entry.name !== 'string' || entry.name.length < 1 || entry.name.length > 20 ||
        !('score' in entry) || !validScore(entry.score) || entry.score === 0 || entry.score > previous) {
      throw new Error('The record service returned an invalid leaderboard entry.');
    }
    previous = entry.score;
    return { name: entry.name, score: entry.score };
  });
  return {
    best: result.best,
    leaderboard: entries,
    qualified: 'qualified' in result && typeof result.qualified === 'boolean' ? result.qualified : undefined,
  };
}

function renderLeaderboard(): void {
  const list = element<HTMLOListElement>('#leaderboard-list');
  list.replaceChildren(...leaderboardEntries.map((entry) => {
    const row = document.createElement('li');
    const name = document.createElement('span');
    const score = document.createElement('strong');
    name.textContent = entry.name;
    score.textContent = entry.score.toLocaleString(getLocale() === 'cs' ? 'cs-CZ' : 'en-US');
    row.append(name, score);
    return row;
  }));
  element('#leaderboard-state').textContent = leaderboardState ? t(leaderboardState) : '';
  element('#retry-leaderboard').hidden = leaderboardState !== 'leaderboardUnavailable';
}

function displayServerRecord(result: ScoreResponse): void {
  serverBest = Math.max(serverBest ?? 0, result.best);
  element('#server-best').textContent = format(serverBest);
  recordMessage = 'recordSynced';
  element('#record-status').textContent = t(recordMessage);
  element('#retry-record').hidden = true;
  leaderboardEntries = result.leaderboard;
  leaderboardState = leaderboardEntries.length ? null : 'leaderboardEmpty';
  renderLeaderboard();
}

async function loadRecord(): Promise<void> {
  const generation = ++leaderboardReadGeneration;
  recordMessage = 'recordLoading';
  element('#record-status').textContent = t(recordMessage);
  element('#retry-record').hidden = true;
  leaderboardState = 'leaderboardLoading';
  renderLeaderboard();
  try {
    const result = await scoreRequest();
    if (generation === leaderboardReadGeneration) displayServerRecord(result);
  }
  catch {
    if (generation !== leaderboardReadGeneration) return;
    recordMessage = 'recordUnavailable';
    element('#record-status').textContent = t(recordMessage);
    element('#retry-record').hidden = false;
    leaderboardState = 'leaderboardUnavailable';
    renderLeaderboard();
  }
}

function qualifiesForLeaderboard(score: number, entries: LeaderboardEntry[]): boolean {
  return score > 0 && (entries.length < 10 || score > entries[entries.length - 1].score);
}

async function saveRecord(): Promise<void> {
  const generation = ++saveGeneration;
  const score = Math.max(best, savedScore ?? game.score);
  const roundScore = game.score;
  saveMessage = 'saving';
  element('#save-status').textContent = t(saveMessage);
  element('#retry-save').hidden = true;
  try {
    const result = await scoreRequest({ score });
    if (generation !== saveGeneration) return;
    leaderboardReadGeneration++;
    displayServerRecord(result);
    saveMessage = 'saved';
    element('#save-status').textContent = t(saveMessage);
    savedScore = null;
    if (!leaderboardDismissed && game.phase === 'results' && qualifiesForLeaderboard(roundScore, result.leaderboard)) {
      element('#leaderboard-form').hidden = false;
    }
  } catch {
    if (generation !== saveGeneration) return;
    savedScore = score;
    saveMessage = 'saveFailed';
    element('#save-status').textContent = t(saveMessage);
    element('#retry-save').hidden = false;
  }
}

function showLeaderboardMessage(message: MessageKey | null): void {
  leaderboardMessage = message;
  element('#leaderboard-submit-status').textContent = message ? t(message) : '';
}

async function submitLeaderboard(): Promise<void> {
  const input = element<HTMLInputElement>('#leaderboard-name');
  const name = input.value.normalize('NFC').trim();
  if (!name || name.length > 20 || /[\u0000-\u001f\u007f-\u009f]/.test(name)) {
    showLeaderboardMessage('leaderboardNameInvalid');
    input.focus();
    return;
  }
  const generation = saveGeneration;
  const button = element<HTMLButtonElement>('#submit-score');
  button.disabled = true;
  showLeaderboardMessage('leaderboardSaving');
  try {
    if (!submissionId) {
      submissionId = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
      submissionName = name;
      input.readOnly = true;
    }
    if (!submissionName || !submissionId) throw new Error('Missing leaderboard submission details.');
    const result = await scoreRequest({ score: game.score, name: submissionName, submissionId });
    if (generation !== saveGeneration) return;
    leaderboardReadGeneration++;
    displayServerRecord(result);
    leaderboardDismissed = true;
    element('#leaderboard-form').hidden = true;
    showLeaderboardMessage(result.qualified ? 'leaderboardSaved' : 'leaderboardMissed');
  } catch {
    if (generation === saveGeneration) showLeaderboardMessage('leaderboardSaveFailed');
  } finally {
    if (generation === saveGeneration) button.disabled = false;
  }
}

function select(item: Item): void {
  game.select(item);
  document.querySelectorAll<HTMLButtonElement>('[data-item]').forEach((button, index) => {
    const active = button.dataset.item === item;
    button.classList.toggle('selected', active);
    button.setAttribute('aria-pressed', String(active));
    const candidate = ITEMS[index].id;
    button.setAttribute('aria-label', `${t(itemKeys[candidate].tag)}: ${t(itemKeys[candidate].name)}`);
    const check = button.querySelector('.item-check');
    if (check) check.textContent = active ? '✓' : String(index + 1);
  });
  element<HTMLImageElement>('#held-item img').src = `/art/${item}.svg`;
  element('#item-description').textContent = t(itemKeys[item].description);
}

function localize(): void {
  document.documentElement.lang = getLocale();
  document.title = t('pageTitle');
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('pageDescription'));
  document.querySelectorAll<HTMLElement>('[data-i18n], [data-i18n-html], [data-i18n-aria]').forEach((node) => {
    const plain = node.dataset.i18n;
    const html = node.dataset.i18nHtml;
    const aria = node.dataset.i18nAria;
    if (plain && isMessageKey(plain)) node.textContent = t(plain);
    if (html && isMessageKey(html)) node.innerHTML = t(html);
    if (aria && isMessageKey(aria)) node.setAttribute('aria-label', t(aria));
  });
  document.querySelectorAll<HTMLElement>('[data-locale]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.locale === getLocale()));
  });
  element('#start').innerHTML = artworkReady ? `${t('start')}${icon('arrow')}` : t('loading');
  element('#record-status').textContent = t(recordMessage);
  if (saveMessage) element('#save-status').textContent = t(saveMessage);
  if (leaderboardMessage) element('#leaderboard-submit-status').textContent = t(leaderboardMessage);
  renderLeaderboard();
  if (noticeMessage) element('#storage-notice').textContent = t(noticeMessage);
  element('#result-title').textContent = t(resultHeading);
  element('#result-message').textContent = game.hits === 0 ? t('resultNoHitsDescription') : t('resultDescription', { count: game.stolen });
  renderRank();
  element('#sound').innerHTML = `${icon(sound ? 'sound' : 'muted')}<span>${t(sound ? 'soundOn' : 'soundOff')}</span>`;
  element('#sound').setAttribute('aria-label', t(sound ? 'turnSoundOff' : 'turnSoundOn'));
  select(game.item);
  lastUI = '';
  renderUI();
}

document.querySelectorAll<HTMLButtonElement>('[data-locale]').forEach((button) => {
  button.addEventListener('click', () => {
    const value = button.dataset.locale;
    if (value !== 'en' && value !== 'cs') return;
    setLocale(value);
    try { localStorage.setItem('orchard-language', value); }
    catch { storageNotice('storageUnavailable'); }
    localize();
  });
});

function beep(hit = false): void {
  if (!sound || !audio) return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = hit ? 'sine' : 'triangle';
  oscillator.frequency.setValueAtTime(hit ? 620 : 230, audio.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(hit ? 1120 : 90, audio.currentTime + 0.12);
  gain.gain.setValueAtTime(0.06, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.16);
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + 0.17);
}

function playImpact(item: Item): void {
  if (!sound || !audio) return;
  if (item === 'apple' || item === 'icecream' || item === 'snowball') { beep(true); return; }
  const now = audio.currentTime;
  if (item === 'poop') {
    const length = Math.ceil(audio.sampleRate * 0.16);
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 1.5;
    const noise = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const volume = audio.createGain();
    noise.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.value = 1400;
    volume.gain.setValueAtTime(0.18, now);
    volume.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    noise.connect(filter);
    filter.connect(volume);
    volume.connect(audio.destination);
    noise.start(now);
    noise.stop(now + 0.16);
    const thump = audio.createOscillator();
    const thumpVolume = audio.createGain();
    thump.frequency.setValueAtTime(190, now);
    thump.frequency.exponentialRampToValueAtTime(65, now + 0.13);
    thumpVolume.gain.setValueAtTime(0.1, now);
    thumpVolume.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    thump.connect(thumpVolume);
    thumpVolume.connect(audio.destination);
    thump.start(now);
    thump.stop(now + 0.14);
  } else {
    for (const [frequency, duration] of [[930, 0.42], [1510, 0.26], [2620, 0.14]]) {
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.type = 'sine';
      tone.frequency.setValueAtTime(frequency, now);
      volume.gain.setValueAtTime(0.055, now);
      volume.gain.exponentialRampToValueAtTime(0.001, now + duration);
      tone.connect(volume);
      volume.connect(audio.destination);
      tone.start(now);
      tone.stop(now + duration);
    }
  }
}

// A punchier A-blues groove, generated locally to avoid music downloads or licensing.
const MUSIC_MELODY: (number | null)[] = [
  0, null, 0, 3, 5, null, 7, 10,
  7, null, 5, 3, 0, null, 10, 7,
  3, null, 5, 6, 7, null, 10, 7,
  5, null, 3, 0, 10, 7, 3, null,
];
const MUSIC_BASS = [110, 87.31, 98, 82.41];
const MUSIC_STEP = 60 / 128 / 2;
let musicGain: GainNode | undefined;
let musicTimer: number | undefined;
let musicStep = 0;
let musicNextTime = 0;

function musicNote(frequency: number, start: number, duration: number, type: OscillatorType, volume: number): void {
  if (!audio || !musicGain) return;
  const tone = audio.createOscillator();
  const envelope = audio.createGain();
  tone.type = type;
  tone.frequency.setValueAtTime(frequency, start);
  envelope.gain.setValueAtTime(volume, start);
  envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
  tone.connect(envelope);
  envelope.connect(musicGain);
  tone.start(start);
  tone.stop(start + duration);
}

function scheduleMusic(): void {
  if (!audio) return;
  while (musicNextTime < audio.currentTime + 0.3) {
    const note = MUSIC_MELODY[musicStep % MUSIC_MELODY.length];
    if (note !== null) musicNote(440 * 2 ** (note / 12), musicNextTime, MUSIC_STEP * 0.45, 'square', 0.16);
    if (musicStep % 2 === 0) musicNote(MUSIC_BASS[Math.floor(musicStep / 8) % MUSIC_BASS.length], musicNextTime, MUSIC_STEP * 1.65, 'triangle', 0.7);
    musicStep++;
    musicNextTime += MUSIC_STEP;
  }
}

function updateMusic(): void {
  const play = sound && audio !== undefined && audio.state === 'running' && !document.hidden && game.phase !== 'paused';
  if (play && musicTimer === undefined && audio) {
    if (!musicGain) {
      musicGain = audio.createGain();
      musicGain.gain.value = 0.05;
      musicGain.connect(audio.destination);
    }
    musicNextTime = audio.currentTime + 0.05;
    scheduleMusic();
    musicTimer = window.setInterval(scheduleMusic, 100);
  } else if (!play && musicTimer !== undefined) {
    window.clearInterval(musicTimer);
    musicTimer = undefined;
  }
}

function begin(): void {
  saveGeneration++;
  submissionId = null;
  submissionName = null;
  leaderboardDismissed = false;
  element('#leaderboard-form').hidden = true;
  const nameInput = element<HTMLInputElement>('#leaderboard-name');
  nameInput.value = '';
  nameInput.readOnly = false;
  element<HTMLButtonElement>('#submit-score').disabled = false;
  showLeaderboardMessage(null);
  game.start();
  void updateWeather();
  previousCombo = 0;
  lastHits = 0;
  lastFrame = performance.now();
  renderUI();
  canvas.focus({ preventScroll: true });
}

element('#start').addEventListener('click', begin);
element('#restart').addEventListener('click', begin);
element('#pause').addEventListener('click', () => { game.pause(); renderUI(); element('#resume').focus(); });
element('#resume').addEventListener('click', () => { game.resume(); lastFrame = performance.now(); renderUI(); canvas.focus({ preventScroll: true }); });
element('#retry-record').addEventListener('click', () => { void loadRecord(); });
element('#retry-save').addEventListener('click', () => { void saveRecord(); });
element('#leaderboard-form').addEventListener('submit', (event) => {
  event.preventDefault();
  void submitLeaderboard();
});
element('#skip-score').addEventListener('click', () => {
  leaderboardDismissed = true;
  element('#leaderboard-form').hidden = true;
  showLeaderboardMessage(null);
});
element('#retry-leaderboard').addEventListener('click', () => { void loadRecord(); });
document.querySelectorAll<HTMLButtonElement>('[data-item]').forEach((button) => {
  button.addEventListener('click', () => {
    const item = ITEMS.find((entry) => entry.id === button.dataset.item);
    if (item) select(item.id);
  });
});
element('#sound').addEventListener('click', () => {
  void (async () => {
    try {
      const AudioConstructor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioConstructor) throw new Error('Web Audio is not available.');
      if (!audio) audio = new AudioConstructor();
      if (audio.state === 'suspended') await audio.resume();
      sound = !sound;
      const button = element('#sound');
      button.innerHTML = `${icon(sound ? 'sound' : 'muted')}<span>${t(sound ? 'soundOn' : 'soundOff')}</span>`;
      button.setAttribute('aria-label', t(sound ? 'turnSoundOff' : 'turnSoundOn'));
      button.setAttribute('aria-pressed', String(sound));
      beep(true);
    } catch { storageNotice('audioUnavailable'); }
  })();
});

function openHelp(): void {
  helpPaused = game.phase === 'playing';
  game.pause();
  renderUI();
  dialog.showModal();
}
element('#help').addEventListener('click', openHelp);
element('#close-help').addEventListener('click', () => dialog.close());
element('#got-it').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  if (helpPaused) { game.resume(); lastFrame = performance.now(); }
  helpPaused = false;
  renderUI();
});
function openLeaderboard(): void {
  leaderboardPaused = game.phase === 'playing';
  game.pause();
  renderUI();
  leaderboardDialog.showModal();
  void loadRecord();
}
element('#show-leaderboard').addEventListener('click', openLeaderboard);
element('#results-leaderboard').addEventListener('click', openLeaderboard);
element('#intro-leaderboard').addEventListener('click', openLeaderboard);
element('#close-leaderboard').addEventListener('click', () => leaderboardDialog.close());
leaderboardDialog.addEventListener('close', () => {
  if (leaderboardPaused) { game.resume(); lastFrame = performance.now(); }
  leaderboardPaused = false;
  renderUI();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { game.pause(); aiming = false; pointerId = null; renderUI(); }
  lastFrame = performance.now();
});
window.addEventListener('blur', () => { game.pause(); aiming = false; pointerId = null; renderUI(); });
window.addEventListener('keydown', (event) => {
  if (dialog.open || leaderboardDialog.open || event.target instanceof HTMLInputElement) return;
  const choice = ITEMS[Number(event.key) - 1];
  if (choice) select(choice.id);
  if (event.key.toLowerCase() === 'p' && (game.phase === 'playing' || game.phase === 'paused')) {
    event.preventDefault();
    if (game.phase === 'playing') game.pause(); else game.resume();
    lastFrame = performance.now();
    renderUI();
  }
  if (event.code === 'Space' && document.activeElement === canvas) {
    event.preventDefault();
    shoot(aim.x, aim.y);
  }
});

function pointerPosition(event: PointerEvent): { x: number; y: number } {
  const rect = stage.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
  };
}
function shoot(x: number, y: number): void {
  if (game.throwAt(x, y)) {
    beep();
    element('#held-item').classList.remove('tossing');
    // Restart the short first-person hand animation for each accepted throw.
    void element('#held-item').offsetWidth;
    element('#held-item').classList.add('tossing');
  }
}
stage.addEventListener('pointerdown', (event) => {
  if (game.phase !== 'playing' || (event.target instanceof Element && event.target.closest('.hud, .modal-overlay'))) return;
  if (!event.isPrimary || event.button !== 0 || pointerId !== null) return;
  event.preventDefault();
  pointerId = event.pointerId;
  aim = pointerPosition(event);
  aiming = true;
  stage.setPointerCapture(event.pointerId);
});
stage.addEventListener('pointermove', (event) => {
  if (pointerId === event.pointerId || event.pointerType === 'mouse') aim = pointerPosition(event);
});
stage.addEventListener('pointerup', (event) => {
  if (event.pointerId !== pointerId) return;
  aim = pointerPosition(event);
  aiming = false;
  pointerId = null;
  if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
  shoot(aim.x, aim.y);
});
stage.addEventListener('pointercancel', () => { aiming = false; pointerId = null; });
stage.addEventListener('lostpointercapture', () => { aiming = false; pointerId = null; });

function resize(): void {
  const rect = stage.getBoundingClientRect();
  width = rect.width;
  height = rect.height;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
new ResizeObserver(resize).observe(stage);

// Tree artwork geometry mirrors the .landscape backgrounds in style.css.
const TREE_LAYOUTS: Record<string, { height: number; x: number; y: number }> = {
  mountains: { height: 0.91, x: 0.7, y: 0.65 },
  seaside: { height: 0.84, x: 0.35, y: 0.82 },
  meadow: { height: 0.89, x: 0.8, y: 0.73 },
  twilight: { height: 0.94, x: 0.58, y: 0.7 },
  beach: { height: 0.92, x: 0.68, y: 0.78 },
};
const narrowStage = window.matchMedia('(max-width: 520px)');
game.treeSlots = (sceneId) => {
  if (!width || !height) return [];
  let trunkX: number;
  let groundY: number;
  let spread: number;
  if (sceneId === 'orchard') {
    const scale = Math.max(width / 1600, height / 1000);
    trunkX = (width - 1600 * scale) * (narrowStage.matches ? 0.63 : 0.5) + 1030 * scale;
    groundY = (height - 1000 * scale) / 2 + 742 * scale;
    spread = 150 * scale;
  } else {
    const layout = TREE_LAYOUTS[sceneId];
    if (!layout) return [];
    const scale = height * layout.height / 700;
    trunkX = (width - 600 * scale) * layout.x + 312 * scale;
    groundY = (height - 700 * scale) * layout.y + 660 * scale;
    spread = 120 * scale;
  }
  const size = Math.min(width * 0.2, height * 0.23, 144);
  const y = Math.min(0.9, Math.max(0.1, (groundY - size * 0.4) / height));
  return [trunkX - spread, trunkX + spread]
    .map((x) => [Math.min(0.92, Math.max(0.08, x / width)), y] as const);
};

function drawImage(name: string, x: number, y: number, size: number, rotation = 0, alpha = 1): void {
  const image = images.get(name);
  if (!image) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.drawImage(image, -size / 2, -size / 2, size, size);
  ctx.restore();
}

function renderTargets(time: number): void {
  const existing = new Set<number>();
  for (const target of game.targets) {
    existing.add(target.id);
    const appear = Math.min(1, target.age / 0.17, (target.lifetime - target.age) / 0.22);
    const baseSize = Math.min(width * 0.2, height * 0.23, 144);
    const flying = isFlyingSpecies(target.species);
    const size = baseSize * (flying ? 0.92 : 1);
    const bob = reducedMotion.matches ? 0 : Math.sin(time * (flying ? 9 : 3) + target.id) * (flying ? 5 : 2);
    const x = target.x * width;
    const y = target.y * height + bob + (1 - appear) * 24;
    const shadowWidth = size * 0.3;
    ctx.fillStyle = 'rgba(32, 54, 29, .18)';
    ctx.beginPath();
    ctx.ellipse(x, target.y * height + size * 0.4, shadowWidth, size * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
    drawImage(target.species, x, y, size * (0.8 + appear * 0.2), 0, appear);
    const urgency = 1 - target.age / target.lifetime;
    ctx.fillStyle = 'rgba(37, 61, 39, .25)';
    ctx.beginPath();
    ctx.roundRect(x - 18, y + size / 2 + 5, 36, 3, 2);
    ctx.fill();
    ctx.fillStyle = urgency < 0.3 ? '#ed7950' : '#f7edb4';
    ctx.beginPath();
    ctx.roundRect(x - 18, y + size / 2 + 5, 36 * urgency, 3, 2);
    ctx.fill();

    let button = targetButtons.querySelector<HTMLButtonElement>(`[data-target="${target.id}"]`);
    if (!button) {
      button = document.createElement('button');
      button.className = 'target-button';
      button.dataset.target = String(target.id);
      button.addEventListener('click', (event) => {
        if (event.detail === 0) {
          const current = game.targets.find((candidate) => candidate.id === target.id);
          if (current) shoot(current.x + (isFlyingSpecies(current.species) ? current.direction * 0.065 * FLIGHT_SECONDS : 0), current.y);
        }
      });
      targetButtons.append(button);
    }
    button.setAttribute('aria-label', t(targetKeys[target.species]));
    button.style.left = `${x}px`;
    button.style.top = `${y}px`;
    button.style.width = `${Math.max(48, size * 0.85)}px`;
    button.style.height = `${Math.max(48, size * 0.85)}px`;
    button.disabled = game.phase !== 'playing';
  }
  targetButtons.querySelectorAll<HTMLButtonElement>('[data-target]').forEach((button) => {
    if (!existing.has(Number(button.dataset.target))) button.remove();
  });
}

function drawNewAnimalReaction(reaction: Reaction, x: number, y: number, size: number, rotation: number, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = ({
    apple: '#ffda65', can: '#c6ddd3', poop: '#e1cf9b',
    icecream: '#ff9fc5', snowball: '#b8eaff', horseshoe: '#f5bb67',
  } satisfies Record<Item, string>)[reaction.item];
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let point = 0; point < 24; point++) {
    const angle = point * Math.PI / 12;
    const radius = size * (point % 2 ? 0.39 : 0.53);
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius;
    if (point === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  drawImage(reaction.species, x, y, size * 0.88, rotation, alpha);
  if (reaction.item !== 'apple') {
    drawImage(reaction.item, x, y - size * 0.29, size * 0.42, rotation - 0.2, alpha);
    return;
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rotation);
  const top = size * (reaction.species === 'crocodile' ? -0.2 : -0.16);
  ctx.fillStyle = '#263d36';
  ctx.strokeStyle = '#fff5d8';
  ctx.lineWidth = Math.max(2, size * 0.022);
  for (const left of [-0.29, 0.03]) {
    ctx.beginPath();
    ctx.roundRect(size * left, top, size * 0.26, size * 0.14, size * 0.03);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-size * 0.03, top + size * 0.05);
  ctx.lineTo(size * 0.03, top + size * 0.05);
  ctx.stroke();
  ctx.restore();
}

function render(time: number): void {
  ctx.clearRect(0, 0, width, height);
  if (weather && ['rain', 'snow', 'storm'].includes(weather.condition)) {
    const snowy = weather.condition === 'snow';
    const animationTime = reducedMotion.matches ? 0 : time;
    ctx.save();
    ctx.strokeStyle = 'rgba(230, 242, 240, .5)';
    ctx.fillStyle = 'rgba(249, 249, 240, .8)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 32; i++) {
      const x = ((i * 193.7 + animationTime * (snowy ? 12 : 40)) % (width + 30)) - 15;
      const y = (i * 91.3 + animationTime * (snowy ? 32 : 350)) % height;
      ctx.beginPath();
      if (snowy) { ctx.arc(x, y, 2 + i % 2, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 15); ctx.stroke(); }
    }
    ctx.restore();
  }
  if (game.phase === 'ready') {
    const bob = reducedMotion.matches ? 0 : Math.sin(time * 2) * 4;
    const catSize = Math.min(width * 0.22, 175);
    const birdSize = Math.min(width * 0.18, 135);
    drawImage('cat', width * 0.77, height * (width <= 520 ? 0.39 : 0.62) + bob, catSize, -0.07);
    drawImage('bird', width * 0.67, height * (width <= 520 ? 0.22 : 0.29) - bob, birdSize, 0.1);
  } else {
    renderTargets(time);
  }
  for (const reaction of game.reactions) {
    const progress = reaction.age / 1.25;
    const alpha = Math.min(1, (1 - progress) * 4);
    const size = Math.min(width * 0.25, 176) * (1 + Math.sin(progress * Math.PI) * 0.08);
    const x = reaction.x * width;
    const y = reaction.y * height - progress * (reducedMotion.matches ? 0 : 38);
    const rotation = reducedMotion.matches ? 0 : Math.sin(progress * 12) * 0.08;
    if (reaction.species === 'cat' || reaction.species === 'bird') {
      const reactionArt = `${reaction.species}-${reaction.item === 'apple' ? 'hit' : reaction.item}`;
      const hasSpecificArt = images.has(reactionArt);
      drawImage(hasSpecificArt ? reactionArt : `${reaction.species}-hit`, x, y, size, rotation, alpha);
      if (reaction.item !== 'apple' && !hasSpecificArt) {
        drawImage(reaction.item, x, y - size * 0.29, size * 0.42, rotation - 0.2, alpha);
      }
    } else {
      drawNewAnimalReaction(reaction, x, y, size, rotation, alpha);
    }
  }
  for (const shot of game.shots) {
    const progress = shot.age / FLIGHT_SECONDS;
    const x = width * 0.55 + (shot.x * width - width * 0.55) * progress;
    const y = height * 1.05 + (shot.y * height - height * 1.05) * progress - Math.sin(progress * Math.PI) * height * 0.2;
    drawImage(shot.item, x, y, (1 - progress * 0.68) * 110, progress * Math.PI * 2);
  }
  if (game.phase === 'playing') {
    const x = aim.x * width;
    const y = aim.y * height;
    ctx.save();
    ctx.strokeStyle = aiming ? '#fff3b4' : 'rgba(255, 251, 221, .65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, aiming ? 17 : 10, 0, Math.PI * 2);
    ctx.moveTo(x - 23, y); ctx.lineTo(x - 12, y);
    ctx.moveTo(x + 12, y); ctx.lineTo(x + 23, y);
    ctx.moveTo(x, y - 23); ctx.lineTo(x, y - 12);
    ctx.moveTo(x, y + 12); ctx.lineTo(x, y + 23);
    ctx.stroke();
    ctx.restore();
  }
}

function renderUI(): void {
  const key = [game.phase, Math.ceil(game.remaining), game.score, best, game.combo, game.throws, game.feedback].join('|');
  if (key === lastUI) return;
  lastUI = key;
  element('#score').textContent = format(game.score);
  element('#best').textContent = format(best);
  const seconds = Math.ceil(game.remaining);
  element('#timer').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  element('.timer-stat').classList.toggle('urgent', seconds <= 10 && game.phase === 'playing');
  element('#intro').hidden = game.phase !== 'ready';
  element('#demo-label').hidden = game.phase !== 'ready';
  element('#play-hint').hidden = game.phase !== 'playing' || game.throws > 0;
  element('#pause-overlay').hidden = game.phase !== 'paused';
  element('#results').hidden = game.phase !== 'results';
  element<HTMLButtonElement>('#pause').disabled = game.phase !== 'playing';
  const reaction = game.reactions.at(-1);
  const hit = game.feedback.endsWith('Tagged');
  const caption = reaction && hit
    ? reaction.item === 'apple' ? t(reaction.caption) : funnyMessage(reaction.item, reaction.id)
    : '';
  element('#feedback').textContent = `${t(game.feedback, { points: game.feedbackPoints })}${caption ? ` · ${caption}` : ''}`;
  element('#held-item').hidden = game.phase === 'results' || game.phase === 'paused';
  stage.classList.toggle('is-playing', game.phase !== 'ready');
  stage.classList.toggle('has-results', game.phase === 'results');
  stage.dataset.paused = String(game.phase === 'paused' || game.phase === 'results');
  document.body.classList.toggle('round-active', game.phase !== 'ready');
  if (game.phase !== uiPhase) resize();
  const scene = SCENES[Math.max(0, game.sceneIndex)];
  stage.dataset.scene = scene.id;
  element('#scene-location').hidden = game.phase === 'paused' || game.phase === 'results';
  element('#scene-location').textContent = `${t(scene.name)} · ${weatherSummary()}`;
  element('#weather-summary').textContent = weatherSummary();
  element('#weather-icon').textContent = !weather ? '☁' : !weather.isDay ? '☾' : weather.condition === 'clear' ? '☀' : weather.condition === 'snow' ? '❄' : '☁';
  const combo = element('#combo');
  combo.hidden = game.combo < 2 || game.phase !== 'playing';
  if (game.combo > previousCombo && game.combo >= 2) comboMessageIndex++;
  previousCombo = game.combo;
  element('#combo-count').textContent = `${t('streak', { count: game.combo })}${game.combo >= 4 ? ` · ${t('multiplier', { count: Math.min(4, 1 + Math.floor((game.combo - 1) / 3)) })}` : ''}`;
  element('#combo-message').textContent = funnyMessage('combo', Math.max(0, comboMessageIndex));
  if (game.hits > lastHits && reaction) playImpact(reaction.item);
  lastHits = game.hits;
  if (game.phase === 'results' && uiPhase !== 'results') {
    const newBest = game.score > best;
    persistBest();
    element('#best').textContent = format(best);
    resultHeading = newBest ? 'resultNewBest' : game.hits === 0 ? 'resultNoHits' : 'resultHeading';
    element('#result-title').textContent = t(resultHeading);
    element('#result-message').textContent = game.hits === 0 ? t('resultNoHitsDescription') : t('resultDescription', { count: game.stolen });
    element('#result-score').textContent = game.score.toLocaleString(getLocale() === 'cs' ? 'cs-CZ' : 'en-US');
    element('#result-hits').textContent = String(game.hits);
    element('#result-accuracy').textContent = `${game.throws ? Math.round(game.hits / game.throws * 100) : 0}%`;
    element('#result-combo').textContent = String(game.bestCombo);
    resultRank = rateRound(game);
    renderRank();
    savedScore = game.score;
    void saveRecord();
    element('#restart').focus({ preventScroll: true });
  }
  uiPhase = game.phase;
}

function frame(): void {
  const timestamp = performance.now();
  let delta = lastFrame ? Math.min(Math.max(0, (timestamp - lastFrame) / 1000), game.remaining) : 0;
  lastFrame = timestamp;
  if (game.phase === 'playing' || game.phase === 'ready') visualTime += delta;
  // Fixed steps preserve flight/collision behavior without slowing the round on low-FPS phones.
  while (delta > 0 && game.phase === 'playing') {
    const step = Math.min(delta, 0.05);
    game.update(step);
    delta -= step;
  }
  render(visualTime);
  renderUI();
  updateMusic();
  requestAnimationFrame(frame);
}

async function boot(): Promise<void> {
  try {
    await Promise.all(['apple', 'can', 'poop', 'icecream', 'snowball', 'horseshoe', 'cat', 'bird', 'monkey', 'bat', 'crocodile', 'mouse', 'cat-hit', 'bird-hit', 'cat-poop', 'bird-poop', 'cat-can', 'bird-can'].map(async (name) => {
      const image = new Image();
      image.src = `/art/${name}.svg`;
      await image.decode();
      images.set(name, image);
    }));
    artworkReady = true;
    element<HTMLButtonElement>('#start').disabled = false;
    element('#start').innerHTML = `${t('start')}${icon('arrow')}`;
    resize();
    renderUI();
    requestAnimationFrame(frame);
  } catch {
    element('#start').textContent = t('artworkFailed');
    storageNotice('artworkFailedDescription');
  }
  void loadRecord();
  void updateWeather();
}
localize();
void boot();
window.setInterval(() => { if (!document.hidden) void updateWeather(); }, 10 * 60 * 1000);
