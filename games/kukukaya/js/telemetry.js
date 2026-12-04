/**
 * Telemetria leve e desacoplada para eventos-chave do Kukukaya.
 * Mantém funcionamento 100% seguro em modo estático/offline, sem rede obrigatória.
 */

export const TELEMETRY_EVENTS = Object.freeze({
  ROOM_CREATED: 'room_created',
  ROUND_STARTED: 'round_started',
  ROUND_COMPLETED: 'round_completed',
  STORY_EXPORTED: 'story_exported'
});

const TELEMETRY_STORAGE_KEY = 'arcana_kukukaya_telemetry';
const MAX_BUFFER_SIZE = 50;

let activeTransport = null;
const memoryBuffer = [];

/**
 * Sanitiza os metadados para aceitar apenas valores primitivos seguros.
 * @param {Record<string, unknown>} payload
 * @returns {Record<string, string|number|boolean|null>}
 */
function sanitizePayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {};
  }
  const clean = {};
  for (const [key, value] of Object.entries(payload)) {
    if (
      value === null ||
      typeof value === 'string' ||
      typeof value === 'boolean' ||
      (typeof value === 'number' && Number.isFinite(value))
    ) {
      clean[key] = value;
    }
  }
  return clean;
}

function getSafeStorage() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function persistBuffer() {
  const storage = getSafeStorage();
  if (!storage || typeof storage.setItem !== 'function') return;
  try {
    storage.setItem(TELEMETRY_STORAGE_KEY, JSON.stringify(memoryBuffer));
  } catch {
    // Ignora falhas de cota ou modo privado sem quebrar o fluxo do jogo
  }
}

function dispatchTelemetryCustomEvent(entry) {
  try {
    if (
      typeof window !== 'undefined' &&
      typeof window.dispatchEvent === 'function' &&
      typeof CustomEvent === 'function'
    ) {
      window.dispatchEvent(new CustomEvent('arcana:telemetry', { detail: entry }));
    }
  } catch {
    // Ambiente sem DOM/CustomEvent completo segue normalmente
  }
}

/**
 * Configura um transporte externo opcional para encaminhar eventos.
 * Passe `null` para limpar o transporte ativo.
 * @param {((entry: { event: string, timestamp: string, payload: Record<string, unknown> }) => void) | null} transportFn
 */
export function setTelemetryTransport(transportFn) {
  activeTransport = typeof transportFn === 'function' ? transportFn : null;
}

/**
 * Registra um evento-chave no buffer circular, localStorage (quando disponível),
 * evento DOM `arcana:telemetry` e transporte externo isolado por try/catch.
 * @param {string} eventName
 * @param {Record<string, unknown>} [payload]
 */
export function trackEvent(eventName, payload = {}) {
  if (typeof eventName !== 'string' || !eventName.trim()) {
    return null;
  }

  const entry = {
    event: eventName.trim(),
    timestamp: new Date().toISOString(),
    payload: sanitizePayload(payload)
  };

  memoryBuffer.push(entry);
  if (memoryBuffer.length > MAX_BUFFER_SIZE) {
    memoryBuffer.splice(0, memoryBuffer.length - MAX_BUFFER_SIZE);
  }

  persistBuffer();
  dispatchTelemetryCustomEvent(entry);

  if (activeTransport) {
    try {
      activeTransport(entry);
    } catch {
      // Transporte externo nunca deve interromper o gameplay
    }
  }

  return entry;
}

/**
 * Retorna cópia dos eventos registrados no buffer circular em memória.
 */
export function getTelemetryBuffer() {
  return memoryBuffer.map(item => ({
    event: item.event,
    timestamp: item.timestamp,
    payload: { ...item.payload }
  }));
}

/**
 * Limpa o buffer circular em memória e a chave de telemetria no localStorage.
 */
export function clearTelemetryBuffer() {
  memoryBuffer.length = 0;
  const storage = getSafeStorage();
  if (storage && typeof storage.removeItem === 'function') {
    try {
      storage.removeItem(TELEMETRY_STORAGE_KEY);
    } catch {
      // Ignora erro de storage indisponível
    }
  }
}
