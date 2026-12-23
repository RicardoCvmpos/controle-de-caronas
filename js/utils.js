/* Controle de Caronas - Utilitários de data, dinheiro e feriados */
(function (root) {
  'use strict';

  var Caronas = (root.Caronas = root.Caronas || {});

  var MONTH_NAMES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  var MONTH_SHORT = [
    'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
    'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'
  ];

  var WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function currentMonthISO() {
    return todayISO().slice(0, 7);
  }

  function parseDate(dateStr) {
    var parts = String(dateStr || '').split('-');
    return {
      year: parseInt(parts[0], 10),
      month: parseInt(parts[1], 10),
      day: parseInt(parts[2], 10)
    };
  }

  function isValidDateISO(dateStr) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return false;
    var p = parseDate(dateStr);
    if (p.month < 1 || p.month > 12 || p.day < 1 || p.day > 31) return false;
    var dt = new Date(Date.UTC(p.year, p.month - 1, p.day));
    return (
      dt.getUTCFullYear() === p.year &&
      dt.getUTCMonth() === p.month - 1 &&
      dt.getUTCDate() === p.day
    );
  }

  function isValidMonthISO(monthStr) {
    if (!/^\d{4}-\d{2}$/.test(String(monthStr || ''))) return false;
    var m = parseInt(monthStr.slice(5, 7), 10);
    return m >= 1 && m <= 12;
  }

  function formatDateISO(year, month, day) {
    return year + '-' + pad2(month) + '-' + pad2(day);
  }

  function formatDateBR(dateStr) {
    if (!isValidDateISO(dateStr)) return '';
    var p = parseDate(dateStr);
    return pad2(p.day) + '/' + pad2(p.month) + '/' + p.year;
  }

  function formatDayMonthBR(dateStr) {
    if (!isValidDateISO(dateStr)) return '';
    var p = parseDate(dateStr);
    return pad2(p.day) + '/' + pad2(p.month);
  }

  function formatMonthYearBR(monthStr) {
    if (!isValidMonthISO(monthStr)) return '';
    var y = monthStr.slice(0, 4);
    var m = parseInt(monthStr.slice(5, 7), 10);
    return MONTH_NAMES[m - 1] + '/' + y;
  }

  function formatMonthShortBR(monthStr) {
    if (!isValidMonthISO(monthStr)) return '';
    var y = monthStr.slice(0, 4);
    var m = parseInt(monthStr.slice(5, 7), 10);
    return MONTH_SHORT[m - 1] + '/' + y;
  }

  function addDays(dateStr, delta) {
    var p = parseDate(dateStr);
    var dt = new Date(Date.UTC(p.year, p.month - 1, p.day + delta));
    return formatDateISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }

  function addMonths(monthStr, delta) {
    var y = parseInt(monthStr.slice(0, 4), 10);
    var m = parseInt(monthStr.slice(5, 7), 10) - 1;
    var total = y * 12 + m + delta;
    var newYear = Math.floor(total / 12);
    var newMonth = (total % 12 + 12) % 12;
    return newYear + '-' + pad2(newMonth + 1);
  }

  function getDaysCountInMonth(monthStr) {
    var y = parseInt(monthStr.slice(0, 4), 10);
    var m = parseInt(monthStr.slice(5, 7), 10);
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }

  function getDaysInMonth(monthStr) {
    var count = getDaysCountInMonth(monthStr);
    var list = [];
    for (var d = 1; d <= count; d++) {
      list.push(monthStr + '-' + pad2(d));
    }
    return list;
  }

  function getLastDayOfMonth(monthStr) {
    return monthStr + '-' + pad2(getDaysCountInMonth(monthStr));
  }

  function getWeekday(dateStr) {
    var p = parseDate(dateStr);
    return new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
  }

  function isWeekend(dateStr) {
    var wd = getWeekday(dateStr);
    return wd === 0 || wd === 6;
  }

  function daysBetween(dateA, dateB) {
    var a = parseDate(dateA);
    var b = parseDate(dateB);
    var tA = Date.UTC(a.year, a.month - 1, a.day);
    var tB = Date.UTC(b.year, b.month - 1, b.day);
    return Math.round((tB - tA) / 86400000);
  }

  /* Algoritmo Gregoriano de Meeus/Jones/Butcher para a Páscoa */
  function getEasterDate(year) {
    var a = year % 19;
    var b = Math.floor(year / 100);
    var c = year % 100;
    var d = Math.floor(b / 4);
    var e = b % 4;
    var f = Math.floor((b + 8) / 25);
    var g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4);
    var k = c % 4;
    var l = (32 + 2 * e + 2 * i - h - k) % 7;
    var m = Math.floor((a + 11 * h + 22 * l) / 451);
    var month = Math.floor((h + l - 7 * m + 114) / 31);
    var day = ((h + l - 7 * m + 114) % 31) + 1;
    return formatDateISO(year, month, day);
  }

  var _officialCache = {};
  var _bankingCache = {};

  function getOfficialHolidays(year) {
    if (_officialCache[year]) return _officialCache[year];
    var easter = getEasterDate(year);
    var goodFriday = addDays(easter, -2);
    var map = {};
    map[year + '-01-01'] = 'Confraternização Universal';
    map[goodFriday] = 'Sexta-feira Santa';
    map[year + '-04-21'] = 'Tiradentes';
    map[year + '-05-01'] = 'Dia do Trabalho';
    map[year + '-09-07'] = 'Independência do Brasil';
    map[year + '-10-12'] = 'Nossa Senhora Aparecida';
    map[year + '-11-02'] = 'Finados';
    map[year + '-11-15'] = 'Proclamação da República';
    map[year + '-11-20'] = 'Consciência Negra';
    map[year + '-12-25'] = 'Natal';
    _officialCache[year] = map;
    return map;
  }

  /* Feriados bancários que entram só no cálculo do vencimento (não descontam sozinhos no calendário) */
  function getBankingOnlyHolidays(year) {
    if (_bankingCache[year]) return _bankingCache[year];
    var easter = getEasterDate(year);
    var map = {};
    map[addDays(easter, -47)] = 'Carnaval';
    map[addDays(easter, 60)] = 'Corpus Christi';
    _bankingCache[year] = map;
    return map;
  }

  function getOfficialHolidayName(dateStr) {
    var year = parseInt(dateStr.slice(0, 4), 10);
    return getOfficialHolidays(year)[dateStr] || null;
  }

  function getBankingOnlyHolidayName(dateStr) {
    var year = parseInt(dateStr.slice(0, 4), 10);
    return getBankingOnlyHolidays(year)[dateStr] || null;
  }

  /* Dia útil para vencimento: seg-sex, sem feriado nacional oficial, sem Carnaval (terça) e sem Corpus Christi */
  function isDueDateBusinessDay(dateStr) {
    if (isWeekend(dateStr)) return false;
    if (getOfficialHolidayName(dateStr)) return false;
    if (getBankingOnlyHolidayName(dateStr)) return false;
    return true;
  }

  /* Vencimento: 5º dia útil do mês seguinte ao mês de referência */
  function getDueDateForMonth(refMonth) {
    var nextMonth = addMonths(refMonth, 1);
    var days = getDaysInMonth(nextMonth);
    var count = 0;
    for (var i = 0; i < days.length; i++) {
      if (isDueDateBusinessDay(days[i])) {
        count++;
        if (count === 5) return days[i];
      }
    }
    return days[days.length - 1];
  }

  function formatDecimalBR(cents) {
    var value = Math.round(Number(cents) || 0);
    var negative = value < 0;
    var abs = Math.abs(value);
    var reais = Math.floor(abs / 100);
    var dec = pad2(abs % 100);
    var reaisStr = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (negative ? '-' : '') + reaisStr + ',' + dec;
  }

  function formatBRL(cents) {
    var value = Math.round(Number(cents) || 0);
    var negative = value < 0;
    return (negative ? '-R$ ' : 'R$ ') + formatDecimalBR(Math.abs(value));
  }

  function parseBRLToCents(input) {
    if (typeof input === 'number' && isFinite(input)) {
      return Math.round(input * 100);
    }
    var raw = String(input || '').trim();
    if (!raw) return null;
    raw = raw.replace(/R\$/gi, '').replace(/\s+/g, '');
    if (!raw) return null;

    var negative = false;
    if (raw.charAt(0) === '-') {
      negative = true;
      raw = raw.slice(1);
    }

    var normalized;
    if (raw.indexOf(',') !== -1 && raw.indexOf('.') !== -1) {
      /* Ex.: 1.234,56 ou 1,234.56 — o último separador é o decimal */
      if (raw.lastIndexOf(',') > raw.lastIndexOf('.')) {
        normalized = raw.replace(/\./g, '').replace(',', '.');
      } else {
        normalized = raw.replace(/,/g, '');
      }
    } else if (raw.indexOf(',') !== -1) {
      normalized = raw.replace(',', '.');
    } else {
      normalized = raw;
    }

    if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
      return null;
    }
    var num = parseFloat(normalized);
    if (!isFinite(num)) return null;
    var cents = Math.round(num * 100);
    return negative ? -cents : cents;
  }

  function generateId(prefix) {
    var rand = Math.random().toString(36).slice(2, 8);
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + rand;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDateTimeBR(isoStr) {
    if (!isoStr) return '';
    var d = new Date(isoStr);
    if (isNaN(d.getTime())) return '';
    return (
      pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() +
      ' às ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes())
    );
  }

  Caronas.utils = {
    MONTH_NAMES: MONTH_NAMES,
    MONTH_SHORT: MONTH_SHORT,
    WEEKDAY_SHORT: WEEKDAY_SHORT,
    pad2: pad2,
    todayISO: todayISO,
    currentMonthISO: currentMonthISO,
    parseDate: parseDate,
    isValidDateISO: isValidDateISO,
    isValidMonthISO: isValidMonthISO,
    formatDateISO: formatDateISO,
    formatDateBR: formatDateBR,
    formatDayMonthBR: formatDayMonthBR,
    formatMonthYearBR: formatMonthYearBR,
    formatMonthShortBR: formatMonthShortBR,
    addDays: addDays,
    addMonths: addMonths,
    getDaysCountInMonth: getDaysCountInMonth,
    getDaysInMonth: getDaysInMonth,
    getLastDayOfMonth: getLastDayOfMonth,
    getWeekday: getWeekday,
    isWeekend: isWeekend,
    daysBetween: daysBetween,
    getEasterDate: getEasterDate,
    getOfficialHolidays: getOfficialHolidays,
    getBankingOnlyHolidays: getBankingOnlyHolidays,
    getOfficialHolidayName: getOfficialHolidayName,
    getBankingOnlyHolidayName: getBankingOnlyHolidayName,
    isDueDateBusinessDay: isDueDateBusinessDay,
    getDueDateForMonth: getDueDateForMonth,
    formatDecimalBR: formatDecimalBR,
    formatBRL: formatBRL,
    parseBRLToCents: parseBRLToCents,
    generateId: generateId,
    escapeHtml: escapeHtml,
    formatDateTimeBR: formatDateTimeBR
  };
})(typeof window !== 'undefined' ? window : globalThis);
