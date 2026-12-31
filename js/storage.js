/* Controle de Caronas - Persistência local, migração e backup */
(function (root) {
  'use strict';

  var Caronas = (root.Caronas = root.Caronas || {});
  var utils = Caronas.utils;

  var DATA_KEY = 'controle-caronas:dados';
  var UI_KEY = 'controle-caronas:ui';
  var APPEARANCE_KEY = 'controle-caronas:aparencia';
  var APPEARANCE_MODES = ['claro', 'escuro', 'auto'];
  var APPEARANCE_THEMES = [
    'verde-branco',
    'petroleo-ciano',
    'verde-lima',
    'preto-amarelo',
    'vermelho-preto'
  ];
  var DEFAULT_APPEARANCE = {
    mode: 'claro',
    theme: 'verde-branco'
  };
  var SCHEMA_VERSION = 1;

  function createEmptyData() {
    return {
      schemaVersion: SCHEMA_VERSION,
      settings: {
        pixKey: '',
        dailyRates: [],
        lastBackupAt: null
      },
      passengers: [],
      calendarOverrides: {},
      absences: {},
      payments: []
    };
  }

  function sanitizeDailyRates(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter(function (item) {
        return (
          item &&
          utils.isValidMonthISO(item.effectiveFrom) &&
          Number.isFinite(Number(item.amountCents)) &&
          Number(item.amountCents) >= 0
        );
      })
      .map(function (item) {
        return {
          id: typeof item.id === 'string' && item.id ? item.id : utils.generateId('dr'),
          effectiveFrom: item.effectiveFrom,
          amountCents: Math.round(Number(item.amountCents))
        };
      })
      .sort(function (a, b) {
        return a.effectiveFrom.localeCompare(b.effectiveFrom);
      });
  }

  function sanitizePassengers(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter(function (p) {
        return p && typeof p.name === 'string' && p.name.trim().length > 0;
      })
      .map(function (p) {
        var periods = Array.isArray(p.periods) ? p.periods : [];
        var cleanPeriods = periods
          .filter(function (per) {
            return per && utils.isValidDateISO(per.start);
          })
          .map(function (per) {
            return {
              id: typeof per.id === 'string' && per.id ? per.id : utils.generateId('per'),
              start: per.start,
              end: per.end && utils.isValidDateISO(per.end) ? per.end : null
            };
          })
          .sort(function (a, b) {
            return a.start.localeCompare(b.start);
          });

        return {
          id: typeof p.id === 'string' && p.id ? p.id : utils.generateId('p'),
          name: p.name.trim(),
          notes: typeof p.notes === 'string' ? p.notes : '',
          periods: cleanPeriods
        };
      });
  }

  function sanitizeOverrides(obj) {
    var clean = {};
    if (!obj || typeof obj !== 'object') return clean;
    Object.keys(obj).forEach(function (dateStr) {
      if (!utils.isValidDateISO(dateStr)) return;
      var entry = obj[dateStr];
      if (!entry || typeof entry !== 'object') return;
      if (typeof entry.holiday !== 'boolean') return;
      clean[dateStr] = {
        holiday: entry.holiday,
        reason: typeof entry.reason === 'string' ? entry.reason.trim() : ''
      };
    });
    return clean;
  }

  function sanitizeAbsences(obj) {
    var clean = {};
    if (!obj || typeof obj !== 'object') return clean;
    Object.keys(obj).forEach(function (dateStr) {
      if (!utils.isValidDateISO(dateStr)) return;
      var list = obj[dateStr];
      if (!Array.isArray(list)) return;
      var unique = [];
      list.forEach(function (id) {
        if (typeof id === 'string' && id && unique.indexOf(id) === -1) {
          unique.push(id);
        }
      });
      if (unique.length > 0) {
        clean[dateStr] = unique;
      }
    });
    return clean;
  }

  function sanitizePayments(list) {
    if (!Array.isArray(list)) return [];
    var allowedMethods = ['pix', 'dinheiro', 'outro'];
    return list
      .filter(function (pay) {
        return (
          pay &&
          typeof pay.passengerId === 'string' &&
          pay.passengerId &&
          Number.isFinite(Number(pay.amountCents)) &&
          Number(pay.amountCents) > 0 &&
          utils.isValidDateISO(pay.date) &&
          utils.isValidMonthISO(pay.refMonth)
        );
      })
      .map(function (pay) {
        var method = allowedMethods.indexOf(pay.method) !== -1 ? pay.method : 'pix';
        return {
          id: typeof pay.id === 'string' && pay.id ? pay.id : utils.generateId('pay'),
          passengerId: pay.passengerId,
          amountCents: Math.round(Number(pay.amountCents)),
          date: pay.date,
          method: method,
          refMonth: pay.refMonth,
          notes: typeof pay.notes === 'string' ? pay.notes.trim() : ''
        };
      });
  }

  function migrateData(raw) {
    if (!raw || typeof raw !== 'object') {
      return createEmptyData();
    }
    var base = raw;
    if (raw.app === 'controle-caronas' && raw.data && typeof raw.data === 'object') {
      base = raw.data;
    }

    var settings = base.settings && typeof base.settings === 'object' ? base.settings : {};

    return {
      schemaVersion: SCHEMA_VERSION,
      settings: {
        pixKey: typeof settings.pixKey === 'string' ? settings.pixKey.trim() : '',
        dailyRates: sanitizeDailyRates(settings.dailyRates),
        lastBackupAt: typeof settings.lastBackupAt === 'string' ? settings.lastBackupAt : null
      },
      passengers: sanitizePassengers(base.passengers),
      calendarOverrides: sanitizeOverrides(base.calendarOverrides),
      absences: sanitizeAbsences(base.absences),
      payments: sanitizePayments(base.payments)
    };
  }

  function getLocalStorage() {
    try {
      if (typeof root !== 'undefined' && root.localStorage) {
        return root.localStorage;
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function loadData() {
    var ls = getLocalStorage();
    if (!ls) return createEmptyData();
    try {
      var text = ls.getItem(DATA_KEY);
      if (!text) return createEmptyData();
      var parsed = JSON.parse(text);
      return migrateData(parsed);
    } catch (err) {
      console.warn('Falha ao carregar dados locais:', err);
      return createEmptyData();
    }
  }

  function saveData(data) {
    var ls = getLocalStorage();
    if (!ls) return false;
    try {
      var payload = migrateData(data);
      ls.setItem(DATA_KEY, JSON.stringify(payload));
      return true;
    } catch (err) {
      console.error('Falha ao salvar dados locais:', err);
      return false;
    }
  }

  function clearAllData() {
    var ls = getLocalStorage();
    if (!ls) return;
    ls.removeItem(DATA_KEY);
  }

  function loadUIState() {
    var ls = getLocalStorage();
    var fallback = { installBannerDismissed: false };
    if (!ls) return fallback;
    try {
      var raw = ls.getItem(UI_KEY);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return {
        installBannerDismissed: Boolean(parsed && parsed.installBannerDismissed)
      };
    } catch (_) {
      return fallback;
    }
  }

  function saveUIState(state) {
    var ls = getLocalStorage();
    if (!ls) return;
    try {
      ls.setItem(UI_KEY, JSON.stringify({
        installBannerDismissed: Boolean(state && state.installBannerDismissed)
      }));
    } catch (_) {
      /* ignore */
    }
  }

  function sanitizeAppearance(raw) {
    var mode = raw && APPEARANCE_MODES.indexOf(raw.mode) !== -1 ? raw.mode : DEFAULT_APPEARANCE.mode;
    var theme = raw && APPEARANCE_THEMES.indexOf(raw.theme) !== -1 ? raw.theme : DEFAULT_APPEARANCE.theme;
    return { mode: mode, theme: theme };
  }

  function loadAppearance() {
    var ls = getLocalStorage();
    if (!ls) return sanitizeAppearance(null);
    try {
      var raw = ls.getItem(APPEARANCE_KEY);
      if (!raw) return sanitizeAppearance(null);
      return sanitizeAppearance(JSON.parse(raw));
    } catch (_) {
      return sanitizeAppearance(null);
    }
  }

  function saveAppearance(appearance) {
    var clean = sanitizeAppearance(appearance);
    var ls = getLocalStorage();
    if (!ls) return clean;
    try {
      ls.setItem(APPEARANCE_KEY, JSON.stringify(clean));
    } catch (_) {
      /* ignore */
    }
    return clean;
  }

  function buildBackupJSON(data) {
    var nowIso = new Date().toISOString();
    var cloned = migrateData(data);
    cloned.settings.lastBackupAt = nowIso;
    var envelope = {
      app: 'controle-caronas',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: nowIso,
      data: cloned
    };
    return {
      json: JSON.stringify(envelope, null, 2),
      exportedAt: nowIso,
      updatedData: cloned
    };
  }

  function parseBackupJSON(text) {
    var parsed;
    try {
      parsed = JSON.parse(String(text || ''));
    } catch (_) {
      throw new Error('O arquivo selecionado não é um JSON válido.');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('O conteúdo do backup está em um formato inesperado.');
    }
    var payload = parsed.app === 'controle-caronas' && parsed.data ? parsed.data : parsed;
    if (
      !('passengers' in payload) &&
      !('settings' in payload) &&
      !('payments' in payload)
    ) {
      throw new Error('Este arquivo não parece ser um backup do Controle de Caronas.');
    }
    if (typeof payload.schemaVersion === 'number' && payload.schemaVersion > SCHEMA_VERSION) {
      throw new Error('Este backup foi criado em uma versão mais nova do app.');
    }
    return migrateData(parsed);
  }

  function csvCell(val) {
    var str = String(val == null ? '' : val);
    if (/[;"\n\r]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function buildSettlementCSV(rows, refMonth) {
    var header = [
      'Mês de referência',
      'Passageiro',
      'Dias usados (mês)',
      'Dias até hoje',
      'Faltas',
      'Diária (R$)',
      'Total do mês (R$)',
      'Total até hoje (R$)',
      'Crédito anterior (R$)',
      'Pago p/ mês (R$)',
      'Restante (R$)',
      'Crédito p/ próximo (R$)',
      'Vencimento',
      'Status'
    ];
    var lines = [header.map(csvCell).join(';')];
    rows.forEach(function (r) {
      lines.push([
        refMonth,
        r.passengerName,
        r.usedDaysCount,
        r.usedDaysUpToTodayCount,
        r.absentDaysCount,
        utils.formatDecimalBR(r.rateCents),
        utils.formatDecimalBR(r.dueCents),
        utils.formatDecimalBR(r.dueUpToTodayCents),
        utils.formatDecimalBR(r.creditInCents),
        utils.formatDecimalBR(r.paidCents),
        utils.formatDecimalBR(r.remainingCents),
        utils.formatDecimalBR(r.creditOutCents),
        utils.formatDateBR(r.dueDate),
        r.statusLabel
      ].map(csvCell).join(';'));
    });
    /* BOM UTF-8 para abrir com acentos certos no Excel */
    return '\uFEFF' + lines.join('\r\n');
  }

  function downloadTextFile(filename, content, mimeType) {
    var blob = new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 150);
  }

  Caronas.storage = {
    DATA_KEY: DATA_KEY,
    UI_KEY: UI_KEY,
    APPEARANCE_KEY: APPEARANCE_KEY,
    APPEARANCE_MODES: APPEARANCE_MODES,
    APPEARANCE_THEMES: APPEARANCE_THEMES,
    DEFAULT_APPEARANCE: DEFAULT_APPEARANCE,
    SCHEMA_VERSION: SCHEMA_VERSION,
    createEmptyData: createEmptyData,
    migrateData: migrateData,
    loadData: loadData,
    saveData: saveData,
    clearAllData: clearAllData,
    loadUIState: loadUIState,
    saveUIState: saveUIState,
    loadAppearance: loadAppearance,
    saveAppearance: saveAppearance,
    buildBackupJSON: buildBackupJSON,
    parseBackupJSON: parseBackupJSON,
    buildSettlementCSV: buildSettlementCSV,
    downloadTextFile: downloadTextFile
  };
})(typeof window !== 'undefined' ? window : globalThis);
