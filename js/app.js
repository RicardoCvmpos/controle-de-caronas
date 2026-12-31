/* Controle de Caronas - Interface e interações */
(function () {
  'use strict';

  var utils = window.Caronas.utils;
  var storage = window.Caronas.storage;
  var calc = window.Caronas.calc;

  var SUBTITLES = {
    calendario: 'Calendário e presença',
    acerto: 'Acerto mensal',
    passageiros: 'Passageiros e períodos',
    totais: 'Caixa e recebimentos',
    ajustes: 'Aparência, diária, Pix e backup'
  };

  var MODE_OPTIONS = [
    { id: 'claro', label: 'Claro' },
    { id: 'escuro', label: 'Escuro' },
    { id: 'auto', label: 'Automático' }
  ];

  var THEME_OPTIONS = [
    {
      id: 'verde-branco',
      label: 'Verde e branco',
      swatchA: '#1f6f52',
      swatchB: '#ffffff',
      metaLight: '#1f6f52',
      metaDark: '#191d1b'
    },
    {
      id: 'petroleo-ciano',
      label: 'Azul petróleo e ciano',
      swatchA: '#0b5d6c',
      swatchB: '#38cbe0',
      metaLight: '#0b5d6c',
      metaDark: '#132228'
    },
    {
      id: 'verde-lima',
      label: 'Verde escuro e lima',
      swatchA: '#215426',
      swatchB: '#a3e635',
      metaLight: '#215426',
      metaDark: '#182015'
    },
    {
      id: 'preto-amarelo',
      label: 'Preto e amarelo',
      swatchA: '#141412',
      swatchB: '#f2c200',
      metaLight: '#141412',
      metaDark: '#1a1a17'
    },
    {
      id: 'vermelho-preto',
      label: 'Vermelho e preto',
      swatchA: '#a11d28',
      swatchB: '#1a1616',
      metaLight: '#a11d28',
      metaDark: '#1c1819'
    }
  ];

  var state = {
    data: storage.loadData(),
    ui: storage.loadUIState(),
    appearance: storage.loadAppearance(),
    activeTab: 'calendario',
    selectedMonth: utils.currentMonthISO(),
    selectedYear: utils.currentMonthISO().slice(0, 4),
    openModalDate: null,
    toastTimer: null,
    waitingWorker: null
  };

  function getThemeMeta(themeId) {
    for (var i = 0; i < THEME_OPTIONS.length; i++) {
      if (THEME_OPTIONS[i].id === themeId) return THEME_OPTIONS[i];
    }
    return THEME_OPTIONS[0];
  }

  function resolveMode(mode) {
    if (mode === 'escuro') return 'dark';
    if (mode === 'auto') {
      var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      return prefersDark ? 'dark' : 'light';
    }
    return 'light';
  }

  function applyAppearance() {
    var resolved = resolveMode(state.appearance.mode);
    var meta = getThemeMeta(state.appearance.theme);
    document.documentElement.setAttribute('data-theme', meta.id);
    document.documentElement.setAttribute('data-mode', resolved);
    var metaEl = document.getElementById('meta-theme-color');
    if (metaEl) {
      metaEl.setAttribute('content', resolved === 'dark' ? meta.metaDark : meta.metaLight);
    }
  }

  function syncOpenDayHighlight() {
    var days = document.querySelectorAll('.cal-day.is-modal-open');
    for (var i = 0; i < days.length; i++) {
      days[i].classList.remove('is-modal-open');
    }
    if (!state.openModalDate) return;
    var active = document.querySelector('.cal-day[data-date="' + state.openModalDate + '"]');
    if (active) active.classList.add('is-modal-open');
  }

  /* Auxiliares de interface */
  function isStandaloneMode() {
    var mq = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
    return Boolean(mq || window.navigator.standalone === true);
  }

  function persist() {
    storage.saveData(state.data);
  }

  function showToast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () {
      el.hidden = true;
    }, 2800);
  }

  function openModal(title, htmlContent, onBind) {
    var backdrop = document.getElementById('modal-backdrop');
    var titleEl = document.getElementById('modal-title');
    var bodyEl = document.getElementById('modal-body');
    titleEl.textContent = title;
    bodyEl.innerHTML = htmlContent;
    backdrop.hidden = false;
    if (typeof onBind === 'function') {
      onBind(bodyEl);
    }
  }

  function closeModal() {
    var backdrop = document.getElementById('modal-backdrop');
    backdrop.hidden = true;
    document.getElementById('modal-body').innerHTML = '';
    if (state.openModalDate) {
      state.openModalDate = null;
      syncOpenDayHighlight();
    }
  }

  function shouldRemindBackup() {
    var hasRecords =
      state.data.passengers.length > 0 ||
      state.data.payments.length > 0 ||
      state.data.settings.dailyRates.length > 0;
    if (!hasRecords) return false;
    if (!state.data.settings.lastBackupAt) return true;
    var last = new Date(state.data.settings.lastBackupAt);
    if (isNaN(last.getTime())) return true;
    var diffDays = (Date.now() - last.getTime()) / 86400000;
    return diffDays >= 30;
  }

  function getBackupStatusText() {
    var iso = state.data.settings.lastBackupAt;
    if (!iso) return 'Nenhum backup exportado ainda.';
    var formatted = utils.formatDateTimeBR(iso);
    return formatted ? 'Último backup: ' + formatted : 'Último backup registrado.';
  }

  function getPassengerNameById(id) {
    for (var i = 0; i < state.data.passengers.length; i++) {
      if (state.data.passengers[i].id === id) return state.data.passengers[i].name;
    }
    return 'Passageiro removido';
  }

  function renderInstallBanner() {
    var banner = document.getElementById('install-banner');
    if (!banner) return;
    banner.hidden = isStandaloneMode() || Boolean(state.ui.installBannerDismissed);
  }

  function setTab(tabName) {
    state.activeTab = tabName;
    document.getElementById('header-subtitle').textContent = SUBTITLES[tabName] || '';

    var navBtns = document.querySelectorAll('.nav-btn');
    for (var i = 0; i < navBtns.length; i++) {
      var btn = navBtns[i];
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tabName);
    }

    var panels = document.querySelectorAll('.tab-panel');
    for (var j = 0; j < panels.length; j++) {
      panels[j].classList.toggle('active', panels[j].id === 'panel-' + tabName);
    }

    updateTodayButton();
    renderActiveTab();
  }

  function updateTodayButton() {
    var btn = document.getElementById('btn-header-today');
    if (!btn) return;
    var cur = utils.currentMonthISO();
    var show =
      (state.activeTab === 'calendario' || state.activeTab === 'acerto') &&
      state.selectedMonth !== cur;
    btn.hidden = !show;
  }

  function shiftMonth(delta) {
    state.selectedMonth = utils.addMonths(state.selectedMonth, delta);
    state.selectedYear = state.selectedMonth.slice(0, 4);
    updateTodayButton();
    renderActiveTab();
  }

  function renderActiveTab() {
    if (state.activeTab === 'calendario') renderCalendarTab();
    else if (state.activeTab === 'acerto') renderSettlementTab();
    else if (state.activeTab === 'passageiros') renderPassengersTab();
    else if (state.activeTab === 'totais') renderTotalsTab();
    else if (state.activeTab === 'ajustes') renderSettingsTab();
  }

  /* =========================================================
     ABA 1: CALENDÁRIO
     ========================================================= */
  function renderCalendarTab() {
    var panel = document.getElementById('panel-calendario');
    var today = utils.todayISO();
    var todayMonth = today.slice(0, 7);
    var cal = calc.getCalendarMonthData(state.data, state.selectedMonth, today);
    var isOngoing = state.selectedMonth === todayMonth && today < utils.getLastDayOfMonth(state.selectedMonth);
    var isFutureMonth = state.selectedMonth > todayMonth;

    var html = '';

    html += '<div class="month-bar">' +
      '<button type="button" class="month-nav-btn" data-action="prev-month" aria-label="Mês anterior">&lsaquo;</button>' +
      '<span class="month-bar-label">' + utils.escapeHtml(utils.formatMonthYearBR(state.selectedMonth)) + '</span>' +
      '<button type="button" class="month-nav-btn" data-action="next-month" aria-label="Próximo mês">&rsaquo;</button>' +
      '</div>';

    if (cal.rateMissing && state.data.passengers.length > 0) {
      html += '<div class="notice notice-warn notice-inline">' +
        '<div><strong>Diária ainda não definida</strong><p>Cadastre o valor da diária nos Ajustes para ver os totais em reais.</p></div>' +
        '<button type="button" class="btn btn-soft btn-sm" data-action="goto-ajustes">Ajustes</button>' +
        '</div>';
    }

    if (isOngoing) {
      html += '<div class="summary-grid">' +
        '<div class="summary-card highlight">' +
        '<div class="summary-label">Total até hoje</div>' +
        '<div class="summary-value">' + utils.formatBRL(cal.totalUpToTodayCents) + '</div>' +
        '<div class="summary-meta">' + cal.totalUpToTodayCount + (cal.totalUpToTodayCount === 1 ? ' carona' : ' caronas') + '</div>' +
        '</div>' +
        '<div class="summary-card">' +
        '<div class="summary-label">Previsão do mês</div>' +
        '<div class="summary-value">' + utils.formatBRL(cal.totalForecastCents) + '</div>' +
        '<div class="summary-meta">' + cal.totalForecastCount + (cal.totalForecastCount === 1 ? ' carona' : ' caronas') + '</div>' +
        '</div>' +
        '</div>';
    } else {
      html += '<div class="summary-grid cols-1">' +
        '<div class="summary-card highlight">' +
        '<div class="summary-label">' + (isFutureMonth ? 'Previsão do mês' : 'Total do mês') + '</div>' +
        '<div class="summary-value">' + utils.formatBRL(cal.totalForecastCents) + '</div>' +
        '<div class="summary-meta">' + cal.totalForecastCount + (cal.totalForecastCount === 1 ? ' carona' : ' caronas') +
        (cal.totalAbsencesCount > 0 ? ' · ' + cal.totalAbsencesCount + (cal.totalAbsencesCount === 1 ? ' falta' : ' faltas') : '') +
        '</div>' +
        '</div>' +
        '</div>';
    }

    html += '<div class="summary-strip">' +
      '<span>Diária: <strong>' + (cal.rateMissing ? 'não definida' : utils.formatBRL(cal.rateCents)) + '</strong></span>' +
      '<span>Vencimento: <strong>' + utils.formatDateBR(cal.dueDate) + '</strong></span>' +
      '</div>';

    html += '<div class="card calendar-card">';
    html += '<div class="calendar-weekdays">' +
      utils.WEEKDAY_SHORT.map(function (wd) { return '<span>' + wd + '</span>'; }).join('') +
      '</div>';

    html += '<div class="calendar-grid">';
    for (var blank = 0; blank < cal.firstWeekday; blank++) {
      html += '<div class="cal-empty"></div>';
    }

    cal.days.forEach(function (d) {
      var cls = ['cal-day'];
      if (d.isWeekend) cls.push('is-weekend');
      if (d.isDayOff && !d.isWeekend) cls.push('is-dayoff');
      if (d.isFuture) cls.push('is-future');
      if (d.isToday) cls.push('is-today');
      if (state.openModalDate === d.dateStr) cls.push('is-modal-open');

      var content = '<span class="cal-day-num">' + d.dayNum + '</span>';

      if (d.isDayOff && !d.isWeekend) {
        content += '<span class="cal-day-tag">Feriado</span>';
      } else if (!d.isWeekend && (d.present.length > 0 || d.absent.length > 0)) {
        var dots = [];
        var maxDots = 8;
        var pCount = 0;
        var aCount = 0;
        for (var i = 0; i < d.present.length; i++) {
          if (dots.length < maxDots) {
            dots.push('<span class="dot dot-present" title="' + utils.escapeHtml(d.present[i].name) + ' — foi"></span>');
          } else {
            pCount++;
          }
        }
        for (var j = 0; j < d.absent.length; j++) {
          if (dots.length < maxDots) {
            dots.push('<span class="dot dot-absent" title="' + utils.escapeHtml(d.absent[j].name) + ' — faltou"></span>');
          } else {
            aCount++;
          }
        }
        if (pCount + aCount > 0) {
          dots.push('<span class="dot-more">+' + (pCount + aCount) + '</span>');
        }
        content += '<div class="cal-dots">' + dots.join('') + '</div>';
      }

      var labelTitle = utils.formatDateBR(d.dateStr);
      if (d.dayOffReason) labelTitle += ' — ' + d.dayOffReason;

      html += '<button type="button" class="' + cls.join(' ') + '" data-action="open-day" data-date="' + d.dateStr + '" aria-label="' + utils.escapeHtml(labelTitle) + '">' +
        content +
        '</button>';
    });
    html += '</div>';

    html += '<div class="calendar-legend">' +
      '<span class="legend-item"><span class="dot dot-present"></span>Foi</span>' +
      '<span class="legend-item"><span class="dot dot-absent"></span>Faltou</span>' +
      '<span class="legend-item"><span class="legend-box legend-box-future"></span>Previsão futura</span>' +
      '<span class="legend-item"><span class="legend-box legend-box-off"></span>Feriado / sem carona</span>' +
      '</div>';
    html += '</div>';

    if (state.data.passengers.length === 0) {
      html += '<div class="card empty-state">' +
        '<h3>Nenhum passageiro cadastrado</h3>' +
        '<p>Comece definindo a diária nos Ajustes e cadastrando seus passageiros.</p>' +
        '<div class="btn-row" style="justify-content:center">' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="goto-passageiros">Cadastrar passageiro</button>' +
        '<button type="button" class="btn btn-soft btn-sm" data-action="goto-ajustes">Definir diária</button>' +
        '</div>' +
        '</div>';
    }

    panel.innerHTML = html;

    panel.querySelector('[data-action="prev-month"]').addEventListener('click', function () { shiftMonth(-1); });
    panel.querySelector('[data-action="next-month"]').addEventListener('click', function () { shiftMonth(1); });

    var dayBtns = panel.querySelectorAll('[data-action="open-day"]');
    for (var k = 0; k < dayBtns.length; k++) {
      dayBtns[k].addEventListener('click', function (ev) {
        openDayModal(ev.currentTarget.getAttribute('data-date'));
      });
    }

    var gotoAjustes = panel.querySelector('[data-action="goto-ajustes"]');
    if (gotoAjustes) gotoAjustes.addEventListener('click', function () { setTab('ajustes'); });
    var gotoPass = panel.querySelectorAll('[data-action="goto-passageiros"]');
    for (var m = 0; m < gotoPass.length; m++) {
      gotoPass[m].addEventListener('click', function () { setTab('passageiros'); });
    }
  }

  function openDayModal(dateStr) {
    state.openModalDate = dateStr;
    syncOpenDayHighlight();
    var today = utils.todayISO();
    var info = calc.getDayInfo(state.data, dateStr);
    var wdLabel = utils.WEEKDAY_SHORT[utils.getWeekday(dateStr)];
    var title = wdLabel + ', ' + utils.formatDateBR(dateStr);

    var html = '';

    if (info.isWeekend) {
      html += '<p class="inline-note">Fim de semana não conta carona e não entra na cobrança.</p>';
      openModal(title, html);
      return;
    }

    if (dateStr > today) {
      html += '<p class="inline-note">Este é um dia futuro. Você já pode marcar faltas ou dias sem carona com antecedência.</p>';
    }

    if (info.officialHoliday) {
      html += '<p class="inline-note"><strong>Feriado nacional:</strong> ' + utils.escapeHtml(info.officialHoliday) + '. ' +
        (info.isDayOff
          ? 'Já está descontado automaticamente no calendário.'
          : 'Você desmarcou este feriado — ele está contando como dia normal de carona. O vencimento continua usando o feriado oficial.') +
        '</p>';
    } else if (info.bankingHoliday) {
      html += '<p class="inline-note"><strong>' + utils.escapeHtml(info.bankingHoliday) + '</strong> (ponto facultativo). Não desconta sozinho no calendário — se você não foi neste dia, marque abaixo como dia sem carona.</p>';
    }

    html += '<div class="form-grid" style="margin-bottom:14px">';
    if (info.isDayOff) {
      html += '<div class="field"><label>Motivo registrado</label>' +
        '<input type="text" id="dayoff-reason" value="' + utils.escapeHtml(info.dayOffReason) + '" placeholder="Ex.: Feriado municipal, folga..."></div>';
      html += '<button type="button" class="btn btn-outline btn-block" id="btn-toggle-dayoff">Desmarcar feriado / dia sem carona (houve carona)</button>';
    } else {
      html += '<div class="field"><label>Motivo (opcional)</label>' +
        '<input type="text" id="dayoff-reason" value="' + utils.escapeHtml(info.bankingHoliday || '') + '" placeholder="Ex.: Carnaval, feriado municipal, não fui..."></div>';
      html += '<button type="button" class="btn btn-soft btn-block" id="btn-toggle-dayoff">Marcar dia inteiro sem carona / feriado</button>';
    }
    html += '</div>';

    var activePassengers = state.data.passengers.filter(function (p) {
      return calc.isPassengerActiveOnDate(p, dateStr);
    }).sort(function (a, b) {
      return a.name.localeCompare(b.name, 'pt-BR');
    });

    html += '<div class="divider"></div>';
    html += '<h3 class="card-title" style="margin-bottom:6px">Passageiros neste dia</h3>';

    if (info.isDayOff) {
      html += '<p class="hint-small">Nenhum passageiro será cobrado neste dia enquanto ele estiver marcado como sem carona.</p>';
    } else if (activePassengers.length === 0) {
      html += '<p class="hint-small">Nenhum passageiro ativo nesta data.</p>';
    } else {
      var absList = state.data.absences[dateStr] || [];
      activePassengers.forEach(function (p) {
        var isAbs = absList.indexOf(p.id) !== -1;
        html += '<div class="attendance-row">' +
          '<span class="attendance-name">' + utils.escapeHtml(p.name) + '</span>' +
          '<div class="toggle-pair">' +
          '<button type="button" class="toggle-btn ' + (!isAbs ? 'active-present' : '') + '" data-att="present" data-pid="' + p.id + '">Foi</button>' +
          '<button type="button" class="toggle-btn ' + (isAbs ? 'active-absent' : '') + '" data-att="absent" data-pid="' + p.id + '">Faltou</button>' +
          '</div>' +
          '</div>';
      });
    }

    openModal(title, html, function (bodyEl) {
      var toggleDayBtn = bodyEl.querySelector('#btn-toggle-dayoff');
      if (toggleDayBtn) {
        toggleDayBtn.addEventListener('click', function () {
          var reasonInput = bodyEl.querySelector('#dayoff-reason');
          var reason = reasonInput ? reasonInput.value.trim() : '';
          if (info.isDayOff) {
            if (info.officialHoliday) {
              state.data.calendarOverrides[dateStr] = { holiday: false, reason: '' };
            } else {
              delete state.data.calendarOverrides[dateStr];
            }
            showToast('Dia marcado como com carona');
          } else {
            state.data.calendarOverrides[dateStr] = {
              holiday: true,
              reason: reason || info.bankingHoliday || 'Dia sem carona'
            };
            showToast('Dia marcado sem carona');
          }
          persist();
          renderCalendarTab();
          openDayModal(dateStr);
        });
      }

      var attBtns = bodyEl.querySelectorAll('[data-att]');
      for (var i = 0; i < attBtns.length; i++) {
        attBtns[i].addEventListener('click', function (ev) {
          var pid = ev.currentTarget.getAttribute('data-pid');
          var mode = ev.currentTarget.getAttribute('data-att');
          var current = state.data.absences[dateStr] ? state.data.absences[dateStr].slice() : [];
          var idx = current.indexOf(pid);

          if (mode === 'absent' && idx === -1) {
            current.push(pid);
          } else if (mode === 'present' && idx !== -1) {
            current.splice(idx, 1);
          }

          if (current.length > 0) {
            state.data.absences[dateStr] = current;
          } else {
            delete state.data.absences[dateStr];
          }
          persist();
          renderCalendarTab();
          openDayModal(dateStr);
        });
      }
    });
  }

  /* =========================================================
     ABA 2: ACERTO
     ========================================================= */
  function renderSettlementTab() {
    var panel = document.getElementById('panel-acerto');
    var today = utils.todayISO();
    var monthData = calc.getMonthSettlements(state.data, state.selectedMonth, today);
    var isOngoing = state.selectedMonth === today.slice(0, 7) && today < utils.getLastDayOfMonth(state.selectedMonth);

    var html = '';

    html += '<div class="month-bar">' +
      '<button type="button" class="month-nav-btn" data-action="prev-month" aria-label="Mês anterior">&lsaquo;</button>' +
      '<span class="month-bar-label">' + utils.escapeHtml(utils.formatMonthYearBR(state.selectedMonth)) + '</span>' +
      '<button type="button" class="month-nav-btn" data-action="next-month" aria-label="Próximo mês">&rsaquo;</button>' +
      '</div>';

    if (shouldRemindBackup()) {
      html += '<div class="notice notice-warn notice-inline">' +
        '<div><strong>Lembrete de backup</strong><p>' + utils.escapeHtml(getBackupStatusText()) + ' Salve um backup ao fechar o mês.</p></div>' +
        '<button type="button" class="btn btn-soft btn-sm" data-action="quick-backup">Exportar</button>' +
        '</div>';
    }

    html += '<div class="summary-grid cols-3">' +
      '<div class="summary-card">' +
      '<div class="summary-label">' + (isOngoing ? 'Previsto no mês' : 'Esperado') + '</div>' +
      '<div class="summary-value">' + utils.formatBRL(monthData.expectedForecastCents) + '</div>' +
      (isOngoing ? '<div class="summary-meta">Até hoje: ' + utils.formatBRL(monthData.expectedUpToTodayCents) + '</div>' : '') +
      '</div>' +
      '<div class="summary-card">' +
      '<div class="summary-label">Pago p/ mês</div>' +
      '<div class="summary-value">' + utils.formatBRL(monthData.paidForMonthCents) + '</div>' +
      (monthData.creditAppliedCents > 0 ? '<div class="summary-meta">Crédito: ' + utils.formatBRL(monthData.creditAppliedCents) + '</div>' : '') +
      '</div>' +
      '<div class="summary-card">' +
      '<div class="summary-label">Falta receber</div>' +
      '<div class="summary-value">' + utils.formatBRL(monthData.remainingCents) + '</div>' +
      '<div class="summary-meta">Vence ' + utils.formatDateBR(monthData.dueDate) + '</div>' +
      '</div>' +
      '</div>';

    html += '<div class="btn-row" style="margin-bottom:12px">' +
      '<button type="button" class="btn btn-soft btn-sm" data-action="export-csv"' + (monthData.rows.length === 0 ? ' disabled' : '') + '>Exportar CSV do mês</button>' +
      '<button type="button" class="btn btn-outline btn-sm" data-action="new-payment-generic"' + (state.data.passengers.length === 0 ? ' disabled' : '') + '>+ Registrar pagamento</button>' +
      '</div>';

    if (monthData.rateMissing && monthData.rows.length > 0) {
      html += '<div class="notice notice-warn notice-inline">' +
        '<div><strong>Diária não definida para este mês</strong><p>Os valores aparecem como R$ 0,00 até você configurar a diária nos Ajustes.</p></div>' +
        '<button type="button" class="btn btn-soft btn-sm" data-action="goto-ajustes">Ajustes</button>' +
        '</div>';
    }

    if (monthData.rows.length === 0) {
      html += '<div class="card empty-state">' +
        '<h3>Sem acertos neste mês</h3>' +
        '<p>Nenhum passageiro teve carona, pagamento ou crédito neste mês de referência.</p>' +
        '</div>';
    } else {
      monthData.rows.forEach(function (r) {
        var badgeClass = 'badge-' + r.status;
        var headline;
        if (r.status === 'credito') {
          headline = utils.formatBRL(r.creditOutCents) + '<small>de crédito restante</small>';
        } else if (r.status === 'pago') {
          headline = utils.formatBRL(r.dueCents) + '<small>quitado</small>';
        } else {
          headline = utils.formatBRL(r.remainingCents) + '<small>' + (r.isOngoing ? 'falta pagar (previsão)' : 'falta pagar') + '</small>';
        }

        html += '<div class="card">';
        html += '<div class="settlement-top">' +
          '<div>' +
          '<h3 class="settlement-name">' + utils.escapeHtml(r.passengerName) + '</h3>' +
          '<p class="settlement-sub">' + r.usedDaysCount + (r.usedDaysCount === 1 ? ' dia' : ' dias') + ' × ' + utils.formatBRL(r.rateCents) +
          (r.absentDaysCount > 0 ? ' · ' + r.absentDaysCount + (r.absentDaysCount === 1 ? ' falta' : ' faltas') : '') +
          '</p>' +
          '</div>' +
          '<span class="badge ' + badgeClass + '">' + utils.escapeHtml(r.statusLabel) + '</span>' +
          '</div>';

        html += '<div class="settlement-amount">' + headline + '</div>';

        if (r.creditOutCents > 0 && r.status !== 'credito') {
          html += '<div class="credit-pill">Sobra de ' + utils.formatBRL(r.creditOutCents) + ' vai como crédito para ' + utils.escapeHtml(utils.formatMonthShortBR(utils.addMonths(r.refMonth, 1))) + '</div>';
        }

        html += '<ul class="detail-list">';
        if (r.isOngoing) {
          html += '<li><span>Total até hoje (' + r.usedDaysUpToTodayCount + ' dias)</span><strong>' + utils.formatBRL(r.dueUpToTodayCents) + '</strong></li>';
          html += '<li><span>Previsão do mês (' + r.usedDaysCount + ' dias)</span><strong>' + utils.formatBRL(r.dueCents) + '</strong></li>';
        } else {
          html += '<li><span>Total devido no mês</span><strong>' + utils.formatBRL(r.dueCents) + '</strong></li>';
        }
        if (r.creditInCents > 0) {
          html += '<li><span>Crédito vindo do mês anterior</span><strong>' + utils.formatBRL(r.creditInCents) + '</strong></li>';
        }
        html += '<li><span>Já pago para este mês</span><strong>' + utils.formatBRL(r.paidCents) + '</strong></li>';
        html += '<li><span>Vencimento (5º dia útil)</span><strong>' + utils.formatDateBR(r.dueDate) + '</strong></li>';
        html += '</ul>';

        if (r.payments.length > 0) {
          html += '<div class="mini-payments"><p class="mini-payments-title">Pagamentos lançados para este mês</p>';
          r.payments.forEach(function (pay) {
            html += '<div class="payment-row">' +
              '<div class="payment-info">' +
              '<strong>' + utils.formatBRL(pay.amountCents) + ' · ' + utils.escapeHtml(calc.getMethodLabel(pay.method)) + '</strong>' +
              '<span class="payment-meta">Pago em ' + utils.formatDateBR(pay.date) +
              (pay.date.slice(0, 7) < pay.refMonth ? ' (adiantado)' : '') +
              (pay.notes ? ' · ' + utils.escapeHtml(pay.notes) : '') +
              '</span></div>' +
              '<div class="payment-actions">' +
              '<button type="button" class="btn-ghost btn-sm" data-action="edit-pay" data-payid="' + pay.id + '">Editar</button>' +
              '<button type="button" class="btn-ghost btn-sm" data-action="del-pay" data-payid="' + pay.id + '" aria-label="Excluir pagamento">&times;</button>' +
              '</div></div>';
          });
          html += '</div>';
        }

        html += '<div class="btn-row">' +
          '<button type="button" class="btn btn-primary btn-sm" data-action="pay-passenger" data-pid="' + r.passengerId + '" data-suggested="' + r.remainingCents + '">Registrar pagamento</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-action="report-passenger" data-pid="' + r.passengerId + '">Relatório</button>' +
          '</div>';

        html += '</div>';
      });
    }

    panel.innerHTML = html;

    panel.querySelector('[data-action="prev-month"]').addEventListener('click', function () { shiftMonth(-1); });
    panel.querySelector('[data-action="next-month"]').addEventListener('click', function () { shiftMonth(1); });

    var qb = panel.querySelector('[data-action="quick-backup"]');
    if (qb) qb.addEventListener('click', triggerExportBackup);

    var ga = panel.querySelector('[data-action="goto-ajustes"]');
    if (ga) ga.addEventListener('click', function () { setTab('ajustes'); });

    var csvBtn = panel.querySelector('[data-action="export-csv"]');
    if (csvBtn) {
      csvBtn.addEventListener('click', function () {
        var csv = storage.buildSettlementCSV(monthData.rows, state.selectedMonth);
        storage.downloadTextFile('acerto-caronas-' + state.selectedMonth + '.csv', csv, 'text/csv;charset=utf-8');
        showToast('CSV do mês exportado');
      });
    }

    var newPayGen = panel.querySelector('[data-action="new-payment-generic"]');
    if (newPayGen) {
      newPayGen.addEventListener('click', function () {
        openPaymentModal({ refMonth: state.selectedMonth });
      });
    }

    var payBtns = panel.querySelectorAll('[data-action="pay-passenger"]');
    for (var i = 0; i < payBtns.length; i++) {
      payBtns[i].addEventListener('click', function (ev) {
        var pid = ev.currentTarget.getAttribute('data-pid');
        var sug = parseInt(ev.currentTarget.getAttribute('data-suggested'), 10) || 0;
        openPaymentModal({
          passengerId: pid,
          refMonth: state.selectedMonth,
          amountCents: sug > 0 ? sug : null
        });
      });
    }

    var repBtns = panel.querySelectorAll('[data-action="report-passenger"]');
    for (var j = 0; j < repBtns.length; j++) {
      repBtns[j].addEventListener('click', function (ev) {
        var pid = ev.currentTarget.getAttribute('data-pid');
        var row = monthData.rows.find(function (item) { return item.passengerId === pid; });
        if (row) openReportModal(row);
      });
    }

    bindPaymentActions(panel);
  }

  function bindPaymentActions(container) {
    var editBtns = container.querySelectorAll('[data-action="edit-pay"]');
    for (var i = 0; i < editBtns.length; i++) {
      editBtns[i].addEventListener('click', function (ev) {
        var payId = ev.currentTarget.getAttribute('data-payid');
        var pay = state.data.payments.find(function (p) { return p.id === payId; });
        if (pay) openPaymentModal({ existing: pay });
      });
    }

    var delBtns = container.querySelectorAll('[data-action="del-pay"]');
    for (var j = 0; j < delBtns.length; j++) {
      delBtns[j].addEventListener('click', function (ev) {
        var payId = ev.currentTarget.getAttribute('data-payid');
        if (!window.confirm('Excluir este pagamento?')) return;
        state.data.payments = state.data.payments.filter(function (p) { return p.id !== payId; });
        persist();
        showToast('Pagamento excluído');
        renderActiveTab();
      });
    }
  }

  function openPaymentModal(opts) {
    var existing = opts.existing || null;
    var pid = existing ? existing.passengerId : (opts.passengerId || (state.data.passengers[0] && state.data.passengers[0].id) || '');
    var refMonth = existing ? existing.refMonth : (opts.refMonth || state.selectedMonth);
    var date = existing ? existing.date : utils.todayISO();
    var method = existing ? existing.method : 'pix';
    var amountStr = existing
      ? utils.formatDecimalBR(existing.amountCents)
      : (opts.amountCents ? utils.formatDecimalBR(opts.amountCents) : '');
    var notes = existing ? (existing.notes || '') : '';

    var optionsHtml = state.data.passengers.slice()
      .sort(function (a, b) { return a.name.localeCompare(b.name, 'pt-BR'); })
      .map(function (p) {
        return '<option value="' + p.id + '"' + (p.id === pid ? ' selected' : '') + '>' + utils.escapeHtml(p.name) + '</option>';
      }).join('');

    var html = '<form class="form-grid" id="pay-form">' +
      '<div class="field"><label for="pay-passenger">Passageiro</label>' +
      '<select id="pay-passenger" required>' + optionsHtml + '</select></div>' +
      '<div class="form-row-2">' +
      '<div class="field"><label for="pay-amount">Valor (R$)</label>' +
      '<input id="pay-amount" type="text" inputmode="decimal" placeholder="0,00" value="' + utils.escapeHtml(amountStr) + '" required></div>' +
      '<div class="field"><label for="pay-method">Forma</label>' +
      '<select id="pay-method">' +
      '<option value="pix"' + (method === 'pix' ? ' selected' : '') + '>Pix</option>' +
      '<option value="dinheiro"' + (method === 'dinheiro' ? ' selected' : '') + '>Dinheiro</option>' +
      '<option value="outro"' + (method === 'outro' ? ' selected' : '') + '>Outro</option>' +
      '</select></div></div>' +
      '<div class="form-row-2">' +
      '<div class="field"><label for="pay-date">Data do pagamento</label>' +
      '<input id="pay-date" type="date" value="' + date + '" required></div>' +
      '<div class="field"><label for="pay-refmonth">Mês de referência</label>' +
      '<input id="pay-refmonth" type="month" value="' + refMonth + '" required></div></div>' +
      '<div class="field"><label for="pay-notes">Observação (opcional)</label>' +
      '<input id="pay-notes" type="text" value="' + utils.escapeHtml(notes) + '" placeholder="Ex.: adiantado, parcial..."></div>' +
      '<div class="form-error" id="pay-error" hidden></div>' +
      '<p class="hint-small">Nos Totais, o valor entra pela data do pagamento (caixa). No Acerto, entra no mês de referência escolhido.</p>' +
      '<button type="submit" class="btn btn-primary btn-block">' + (existing ? 'Salvar alterações' : 'Salvar pagamento') + '</button>' +
      '</form>';

    openModal(existing ? 'Editar pagamento' : 'Registrar pagamento', html, function (bodyEl) {
      bodyEl.querySelector('#pay-form').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var errEl = bodyEl.querySelector('#pay-error');
        var passengerId = bodyEl.querySelector('#pay-passenger').value;
        var amountCents = utils.parseBRLToCents(bodyEl.querySelector('#pay-amount').value);
        var payDate = bodyEl.querySelector('#pay-date').value;
        var payRefMonth = bodyEl.querySelector('#pay-refmonth').value;
        var payMethod = bodyEl.querySelector('#pay-method').value;
        var payNotes = bodyEl.querySelector('#pay-notes').value.trim();

        if (!passengerId || !amountCents || amountCents <= 0) {
          errEl.textContent = 'Informe um valor maior que zero (ex.: 150,00).';
          errEl.hidden = false;
          return;
        }
        if (!utils.isValidDateISO(payDate) || !utils.isValidMonthISO(payRefMonth)) {
          errEl.textContent = 'Confira a data do pagamento e o mês de referência.';
          errEl.hidden = false;
          return;
        }

        if (existing) {
          existing.passengerId = passengerId;
          existing.amountCents = amountCents;
          existing.date = payDate;
          existing.refMonth = payRefMonth;
          existing.method = payMethod;
          existing.notes = payNotes;
          showToast('Pagamento atualizado');
        } else {
          state.data.payments.push({
            id: utils.generateId('pay'),
            passengerId: passengerId,
            amountCents: amountCents,
            date: payDate,
            refMonth: payRefMonth,
            method: payMethod,
            notes: payNotes
          });
          showToast('Pagamento registrado');
        }

        persist();
        closeModal();
        renderActiveTab();
      });
    });
  }

  function openReportModal(settlement) {
    var text = calc.generateReportText(state.data, settlement, utils.todayISO());
    var canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

    var html = '<textarea class="report-preview" id="report-text" readonly>' + utils.escapeHtml(text) + '</textarea>' +
      '<div class="btn-row">' +
      (canShare ? '<button type="button" class="btn btn-primary" id="btn-share-report">Compartilhar</button>' : '') +
      '<button type="button" class="btn ' + (canShare ? 'btn-outline' : 'btn-primary') + '" id="btn-copy-report">Copiar texto</button>' +
      '</div>';

    openModal('Relatório — ' + settlement.passengerName, html, function (bodyEl) {
      var textEl = bodyEl.querySelector('#report-text');

      var copyBtn = bodyEl.querySelector('#btn-copy-report');
      copyBtn.addEventListener('click', function () {
        copyTextToClipboard(textEl.value).then(function (ok) {
          showToast(ok ? 'Relatório copiado' : 'Selecione o texto para copiar');
        });
      });

      var shareBtn = bodyEl.querySelector('#btn-share-report');
      if (shareBtn) {
        shareBtn.addEventListener('click', function () {
          navigator.share({
            title: 'Controle de Caronas — ' + utils.formatMonthYearBR(settlement.refMonth),
            text: textEl.value
          }).catch(function (err) {
            if (err && err.name === 'AbortError') return;
            copyTextToClipboard(textEl.value).then(function () {
              showToast('Compartilhamento indisponível. Texto copiado!');
            });
          });
        });
      }
    });
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () {
        return true;
      }).catch(function () {
        return fallbackCopy(text);
      });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }

  /* =========================================================
     ABA 3: PASSAGEIROS
     ========================================================= */
  function renderPassengersTab() {
    var panel = document.getElementById('panel-passageiros');
    var today = utils.todayISO();

    var sorted = state.data.passengers.slice().sort(function (a, b) {
      return a.name.localeCompare(b.name, 'pt-BR');
    });

    var active = sorted.filter(function (p) { return calc.isPassengerCurrentlyActive(p, today); });
    var inactive = sorted.filter(function (p) { return !calc.isPassengerCurrentlyActive(p, today); });

    var html = '<div class="btn-row" style="margin-bottom:12px">' +
      '<button type="button" class="btn btn-primary btn-block" id="btn-new-passenger">+ Novo passageiro</button>' +
      '</div>';

    if (sorted.length === 0) {
      html += '<div class="card empty-state">' +
        '<h3>Nenhum passageiro cadastrado</h3>' +
        '<p>Adicione o nome e a data de início de quem vai de carona com você.</p>' +
        '</div>';
    } else {
      html += '<h2 class="section-heading">Ativos (' + active.length + ')</h2>';
      if (active.length === 0) {
        html += '<p class="hint-small" style="margin:0 4px 12px">Nenhum passageiro ativo no momento.</p>';
      } else {
        active.forEach(function (p) {
          html += renderPassengerCard(p, true, today);
        });
      }

      if (inactive.length > 0) {
        html += '<h2 class="section-heading">Já pararam (' + inactive.length + ')</h2>';
        inactive.forEach(function (p) {
          html += renderPassengerCard(p, false, today);
        });
      }
    }

    panel.innerHTML = html;

    panel.querySelector('#btn-new-passenger').addEventListener('click', function () {
      openPassengerFormModal(null);
    });

    var editBtns = panel.querySelectorAll('[data-action="edit-passenger"]');
    for (var i = 0; i < editBtns.length; i++) {
      editBtns[i].addEventListener('click', function (ev) {
        var p = findPassenger(ev.currentTarget.getAttribute('data-pid'));
        if (p) openPassengerFormModal(p);
      });
    }

    var leaveBtns = panel.querySelectorAll('[data-action="leave-passenger"]');
    for (var j = 0; j < leaveBtns.length; j++) {
      leaveBtns[j].addEventListener('click', function (ev) {
        var p = findPassenger(ev.currentTarget.getAttribute('data-pid'));
        if (p) openLeaveModal(p);
      });
    }

    var returnBtns = panel.querySelectorAll('[data-action="return-passenger"]');
    for (var k = 0; k < returnBtns.length; k++) {
      returnBtns[k].addEventListener('click', function (ev) {
        var p = findPassenger(ev.currentTarget.getAttribute('data-pid'));
        if (p) openReturnModal(p);
      });
    }

    var histBtns = panel.querySelectorAll('[data-action="history-passenger"]');
    for (var m = 0; m < histBtns.length; m++) {
      histBtns[m].addEventListener('click', function (ev) {
        var p = findPassenger(ev.currentTarget.getAttribute('data-pid'));
        if (p) openPassengerHistoryModal(p);
      });
    }

    var delBtns = panel.querySelectorAll('[data-action="delete-passenger"]');
    for (var n = 0; n < delBtns.length; n++) {
      delBtns[n].addEventListener('click', function (ev) {
        var p = findPassenger(ev.currentTarget.getAttribute('data-pid'));
        if (!p) return;
        if (!window.confirm('Excluir "' + p.name + '" definitivamente?')) return;
        state.data.passengers = state.data.passengers.filter(function (item) { return item.id !== p.id; });
        persist();
        showToast('Passageiro excluído');
        renderPassengersTab();
      });
    }
  }

  function findPassenger(id) {
    return state.data.passengers.find(function (p) { return p.id === id; }) || null;
  }

  function renderPassengerCard(p, isActive, today) {
    var hasHist = calc.hasPassengerHistory(state.data, p, today);
    var credit = calc.getPassengerLatestCredit(state.data, p, today);

    var periodsHtml = p.periods.map(function (per) {
      return '<li>' + utils.formatDateBR(per.start) + ' até ' + (per.end ? utils.formatDateBR(per.end) : 'atual') + '</li>';
    }).join('');

    var html = '<div class="card">';
    html += '<div class="passenger-card-top">' +
      '<div>' +
      '<h3 class="passenger-name">' + utils.escapeHtml(p.name) + '</h3>' +
      (p.notes ? '<p class="passenger-notes">' + utils.escapeHtml(p.notes) + '</p>' : '') +
      '</div>' +
      '<span class="badge ' + (isActive ? 'badge-pago' : 'badge-muted') + '">' + (isActive ? 'Ativo' : 'Parou') + '</span>' +
      '</div>';

    if (credit > 0) {
      html += '<div class="credit-pill">Crédito acumulado: ' + utils.formatBRL(credit) + '</div>';
    }

    html += '<ul class="period-list">' + periodsHtml + '</ul>';

    html += '<div class="btn-row">' +
      '<button type="button" class="btn btn-soft btn-sm" data-action="edit-passenger" data-pid="' + p.id + '">Editar</button>' +
      '<button type="button" class="btn btn-soft btn-sm" data-action="history-passenger" data-pid="' + p.id + '">Histórico</button>' +
      (isActive
        ? '<button type="button" class="btn btn-outline btn-sm" data-action="leave-passenger" data-pid="' + p.id + '">Registrar saída</button>'
        : '<button type="button" class="btn btn-primary btn-sm" data-action="return-passenger" data-pid="' + p.id + '">Voltou a ir</button>') +
      (!hasHist
        ? '<button type="button" class="btn btn-danger-outline btn-sm" data-action="delete-passenger" data-pid="' + p.id + '">Excluir</button>'
        : '') +
      '</div>';

    if (hasHist) {
      html += '<p class="hint-small">Com histórico registrado: para encerrar, use "Registrar saída".</p>';
    }

    html += '</div>';
    return html;
  }

  function openPassengerFormModal(existing) {
    var name = existing ? existing.name : '';
    var notes = existing ? (existing.notes || '') : '';
    var periods = existing
      ? existing.periods.map(function (per) { return { id: per.id, start: per.start, end: per.end || '' }; })
      : [{ id: utils.generateId('per'), start: utils.todayISO(), end: '' }];

    var html = '<form class="form-grid" id="pass-form">' +
      '<div class="field"><label for="p-name">Nome</label>' +
      '<input id="p-name" type="text" value="' + utils.escapeHtml(name) + '" placeholder="Nome do passageiro" required></div>' +
      '<div class="field"><label for="p-notes">Observações (opcional)</label>' +
      '<textarea id="p-notes" placeholder="Ex.: ponto de embarque, horário...">' + utils.escapeHtml(notes) + '</textarea></div>' +
      '<div id="p-periods-wrap">';

    periods.forEach(function (per, idx) {
      html += '<div class="form-row-2" style="margin-bottom:8px" data-period-row="' + idx + '">' +
        '<div class="field"><label>Início' + (periods.length > 1 ? ' #' + (idx + 1) : '') + '</label>' +
        '<input type="date" class="per-start" data-pid="' + per.id + '" value="' + per.start + '" required></div>' +
        '<div class="field"><label>Saída (opcional)</label>' +
        '<input type="date" class="per-end" value="' + per.end + '"></div>' +
        '</div>';
    });

    html += '</div>' +
      '<div class="form-error" id="pass-error" hidden></div>' +
      '<button type="submit" class="btn btn-primary btn-block">' + (existing ? 'Salvar alterações' : 'Cadastrar passageiro') + '</button>' +
      '</form>';

    openModal(existing ? 'Editar passageiro' : 'Novo passageiro', html, function (bodyEl) {
      bodyEl.querySelector('#pass-form').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var errEl = bodyEl.querySelector('#pass-error');
        var newName = bodyEl.querySelector('#p-name').value.trim();
        var newNotes = bodyEl.querySelector('#p-notes').value.trim();

        if (!newName) {
          errEl.textContent = 'Informe o nome do passageiro.';
          errEl.hidden = false;
          return;
        }

        var rowEls = bodyEl.querySelectorAll('[data-period-row]');
        var newPeriods = [];
        for (var i = 0; i < rowEls.length; i++) {
          var sEl = rowEls[i].querySelector('.per-start');
          var eEl = rowEls[i].querySelector('.per-end');
          var sVal = sEl.value;
          var eVal = eEl.value || null;
          if (!utils.isValidDateISO(sVal)) {
            errEl.textContent = 'Informe uma data de início válida.';
            errEl.hidden = false;
            return;
          }
          if (eVal && (!utils.isValidDateISO(eVal) || eVal < sVal)) {
            errEl.textContent = 'A data de saída não pode ser antes do início.';
            errEl.hidden = false;
            return;
          }
          newPeriods.push({
            id: sEl.getAttribute('data-pid') || utils.generateId('per'),
            start: sVal,
            end: eVal
          });
        }

        newPeriods.sort(function (a, b) { return a.start.localeCompare(b.start); });

        if (existing) {
          existing.name = newName;
          existing.notes = newNotes;
          existing.periods = newPeriods;
          showToast('Passageiro atualizado');
        } else {
          state.data.passengers.push({
            id: utils.generateId('p'),
            name: newName,
            notes: newNotes,
            periods: newPeriods
          });
          showToast('Passageiro cadastrado');
        }

        persist();
        closeModal();
        renderPassengersTab();
      });
    });
  }

  function openLeaveModal(p) {
    var latest = calc.getLatestPeriod(p);
    var defaultEnd = utils.todayISO();
    if (latest && defaultEnd < latest.start) defaultEnd = latest.start;

    var html = '<form class="form-grid" id="leave-form">' +
      '<p class="inline-note">O histórico de <strong>' + utils.escapeHtml(p.name) + '</strong> continua salvo nos acertos anteriores. Se um dia voltar, use o botão "Voltou a ir".</p>' +
      '<div class="field"><label for="leave-date">Último dia de carona</label>' +
      '<input id="leave-date" type="date" value="' + defaultEnd + '" min="' + (latest ? latest.start : '') + '" required></div>' +
      '<div class="form-error" id="leave-error" hidden></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Registrar saída</button>' +
      '</form>';

    openModal('Registrar saída — ' + p.name, html, function (bodyEl) {
      bodyEl.querySelector('#leave-form').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var errEl = bodyEl.querySelector('#leave-error');
        var endVal = bodyEl.querySelector('#leave-date').value;
        if (!latest || !utils.isValidDateISO(endVal) || endVal < latest.start) {
          errEl.textContent = 'A saída não pode ser antes do início do período (' + (latest ? utils.formatDateBR(latest.start) : '') + ').';
          errEl.hidden = false;
          return;
        }
        latest.end = endVal;
        persist();
        closeModal();
        showToast('Saída registrada');
        renderPassengersTab();
      });
    });
  }

  function openReturnModal(p) {
    var latest = calc.getLatestPeriod(p);
    var defaultStart = utils.todayISO();
    if (latest && latest.end && defaultStart <= latest.end) {
      defaultStart = utils.addDays(latest.end, 1);
    }

    var html = '<form class="form-grid" id="return-form">' +
      '<p class="inline-note">Abre um novo período para <strong>' + utils.escapeHtml(p.name) + '</strong>, preservando todo o histórico antigo.</p>' +
      '<div class="field"><label for="return-date">Nova data de início</label>' +
      '<input id="return-date" type="date" value="' + defaultStart + '" required></div>' +
      '<div class="form-error" id="return-error" hidden></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Confirmar retorno</button>' +
      '</form>';

    openModal('Voltou a ir — ' + p.name, html, function (bodyEl) {
      bodyEl.querySelector('#return-form').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var errEl = bodyEl.querySelector('#return-error');
        var startVal = bodyEl.querySelector('#return-date').value;
        if (!utils.isValidDateISO(startVal)) {
          errEl.textContent = 'Informe uma data válida.';
          errEl.hidden = false;
          return;
        }
        if (latest && latest.end && startVal <= latest.end) {
          errEl.textContent = 'O novo início precisa ser depois da última saída (' + utils.formatDateBR(latest.end) + ').';
          errEl.hidden = false;
          return;
        }
        p.periods.push({
          id: utils.generateId('per'),
          start: startVal,
          end: null
        });
        p.periods.sort(function (a, b) { return a.start.localeCompare(b.start); });
        persist();
        closeModal();
        showToast('Novo período aberto');
        renderPassengersTab();
      });
    });
  }

  function openPassengerHistoryModal(p) {
    var today = utils.todayISO();
    var hist = calc.getPassengerSettlementHistory(state.data, p, today.slice(0, 7), today);
    var months = Object.keys(hist).sort().reverse();

    var html = '';
    if (months.length === 0) {
      html = '<p class="inline-note">Ainda não há meses registrados para este passageiro.</p>';
    } else {
      months.forEach(function (m) {
        var r = hist[m];
        if (r.dueCents === 0 && r.paidCents === 0 && r.creditInCents === 0) return;
        html += '<div class="card" style="box-shadow:none; margin-bottom:8px">' +
          '<div class="settlement-top" style="margin-bottom:4px">' +
          '<strong>' + utils.escapeHtml(utils.formatMonthYearBR(m)) + '</strong>' +
          '<span class="badge badge-' + r.status + '">' + utils.escapeHtml(r.statusLabel) + '</span>' +
          '</div>' +
          '<ul class="detail-list" style="margin-bottom:0">' +
          '<li><span>Dias usados</span><strong>' + r.usedDaysCount + ' (' + utils.formatBRL(r.dueCents) + ')</strong></li>' +
          (r.creditInCents > 0 ? '<li><span>Crédito vindo antes</span><strong>' + utils.formatBRL(r.creditInCents) + '</strong></li>' : '') +
          '<li><span>Pago p/ mês</span><strong>' + utils.formatBRL(r.paidCents) + '</strong></li>' +
          (r.remainingCents > 0 ? '<li><span>Restante</span><strong>' + utils.formatBRL(r.remainingCents) + '</strong></li>' : '') +
          (r.creditOutCents > 0 ? '<li><span>Crédito sobrando</span><strong>' + utils.formatBRL(r.creditOutCents) + '</strong></li>' : '') +
          '</ul></div>';
      });
    }

    openModal('Histórico — ' + p.name, html);
  }

  /* =========================================================
     ABA 4: TOTAIS (CAIXA + ACERTO)
     ========================================================= */
  function renderTotalsTab() {
    var panel = document.getElementById('panel-totais');
    var today = utils.todayISO();
    var monthSettlement = calc.getMonthSettlements(state.data, state.selectedMonth, today);
    var cash = calc.getCashFlowTotals(state.data, state.selectedMonth, state.selectedYear);
    var isOngoing = state.selectedMonth === today.slice(0, 7) && today < utils.getLastDayOfMonth(state.selectedMonth);

    var html = '';

    html += '<div class="month-bar">' +
      '<button type="button" class="month-nav-btn" data-action="prev-month" aria-label="Mês anterior">&lsaquo;</button>' +
      '<span class="month-bar-label">' + utils.escapeHtml(utils.formatMonthYearBR(state.selectedMonth)) + '</span>' +
      '<button type="button" class="month-nav-btn" data-action="next-month" aria-label="Próximo mês">&rsaquo;</button>' +
      '</div>';

    html += '<div class="summary-grid cols-3">' +
      '<div class="summary-card">' +
      '<div class="summary-label">Esperado (acerto)</div>' +
      '<div class="summary-value">' + utils.formatBRL(monthSettlement.expectedForecastCents) + '</div>' +
      (isOngoing ? '<div class="summary-meta">Até hoje: ' + utils.formatBRL(monthSettlement.expectedUpToTodayCents) + '</div>' : '') +
      '</div>' +
      '<div class="summary-card highlight">' +
      '<div class="summary-label">Recebido no mês</div>' +
      '<div class="summary-value">' + utils.formatBRL(cash.receivedInMonthCents) + '</div>' +
      '<div class="summary-meta">Data do pagamento</div>' +
      '</div>' +
      '<div class="summary-card">' +
      '<div class="summary-label">Pendente (acerto)</div>' +
      '<div class="summary-value">' + utils.formatBRL(monthSettlement.remainingCents) + '</div>' +
      '<div class="summary-meta">Ref. ' + utils.escapeHtml(utils.formatMonthShortBR(state.selectedMonth)) + '</div>' +
      '</div>' +
      '</div>';

    if (cash.receivedInMonthOtherRefCents > 0) {
      html += '<p class="inline-note">Em ' + utils.escapeHtml(utils.formatMonthShortBR(state.selectedMonth)) +
        ', <strong>' + utils.formatBRL(cash.receivedInMonthOtherRefCents) +
        '</strong> do recebido se refere a outros meses (ex.: adiantamentos ou meses anteriores).</p>';
    }

    html += '<div class="card">';
    html += '<div class="card-header">' +
      '<h3 class="card-title">Recebido em ' + state.selectedYear + ' (caixa)</h3>' +
      '<div style="display:flex; gap:4px">' +
      '<button type="button" class="btn-ghost btn-sm" data-action="prev-year" aria-label="Ano anterior">&lsaquo;</button>' +
      '<button type="button" class="btn-ghost btn-sm" data-action="next-year" aria-label="Próximo ano">&rsaquo;</button>' +
      '</div></div>';

    html += '<div class="settlement-amount" style="margin-bottom:14px">' + utils.formatBRL(cash.receivedInYearCents) + '</div>';

    var maxBucket = 0;
    cash.monthlyBuckets.forEach(function (b) {
      if (b.amountCents > maxBucket) maxBucket = b.amountCents;
    });

    html += '<div class="bars-list">';
    cash.monthlyBuckets.forEach(function (b) {
      var pct = maxBucket > 0 ? Math.round((b.amountCents / maxBucket) * 100) : 0;
      html += '<div class="bar-row">' +
        '<span class="bar-label">' + b.label + '</span>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%"></div></div>' +
        '<span class="bar-value">' + utils.formatBRL(b.amountCents) + '</span>' +
        '</div>';
    });
    html += '</div></div>';

    html += '<div class="card">';
    html += '<div class="card-header"><h3 class="card-title">Histórico de pagamentos (' + state.selectedYear + ')</h3></div>';
    if (cash.yearPayments.length === 0) {
      html += '<p class="hint-small">Nenhum pagamento registrado em ' + state.selectedYear + '.</p>';
    } else {
      cash.yearPayments.forEach(function (pay) {
        var isAdvance = pay.date.slice(0, 7) < pay.refMonth;
        html += '<div class="payment-row">' +
          '<div class="payment-info">' +
          '<strong>' + utils.escapeHtml(getPassengerNameById(pay.passengerId)) + ' · ' + utils.formatBRL(pay.amountCents) + '</strong>' +
          '<span class="payment-meta">Pago em ' + utils.formatDateBR(pay.date) +
          ' · ' + utils.escapeHtml(calc.getMethodLabel(pay.method)) +
          ' · Ref.: ' + utils.escapeHtml(utils.formatMonthShortBR(pay.refMonth)) +
          (isAdvance ? ' (adiantado)' : '') +
          '</span></div>' +
          '<div class="payment-actions">' +
          '<button type="button" class="btn-ghost btn-sm" data-action="edit-pay" data-payid="' + pay.id + '">Editar</button>' +
          '<button type="button" class="btn-ghost btn-sm" data-action="del-pay" data-payid="' + pay.id + '" aria-label="Excluir pagamento">&times;</button>' +
          '</div></div>';
      });
    }
    html += '</div>';

    panel.innerHTML = html;

    panel.querySelector('[data-action="prev-month"]').addEventListener('click', function () { shiftMonth(-1); });
    panel.querySelector('[data-action="next-month"]').addEventListener('click', function () { shiftMonth(1); });
    panel.querySelector('[data-action="prev-year"]').addEventListener('click', function () {
      state.selectedYear = String(parseInt(state.selectedYear, 10) - 1);
      renderTotalsTab();
    });
    panel.querySelector('[data-action="next-year"]').addEventListener('click', function () {
      state.selectedYear = String(parseInt(state.selectedYear, 10) + 1);
      renderTotalsTab();
    });
    bindPaymentActions(panel);
  }

  /* =========================================================
     ABA 5: AJUSTES (DIÁRIA, PIX, BACKUP)
     ========================================================= */
  function renderSettingsTab() {
    var panel = document.getElementById('panel-ajustes');
    var sortedRates = calc.getSortedRates(state.data).reverse();
    var currentMonth = utils.currentMonthISO();

    var html = '';

    /* Aparência */
    html += '<div class="card">' +
      '<h3 class="card-title" style="margin-bottom:6px">Aparência</h3>' +
      '<p class="hint-small" style="margin:0 0 12px">Escolha o modo e a paleta de cores do app. Essa preferência fica salva só neste aparelho, separada dos seus dados.</p>' +
      '<span class="appearance-label">Modo</span>' +
      '<div class="segmented-control" role="radiogroup" aria-label="Modo de exibição">';
    MODE_OPTIONS.forEach(function (opt) {
      var active = state.appearance.mode === opt.id;
      html += '<button type="button" class="segment-btn' + (active ? ' active' : '') + '" role="radio" aria-checked="' + (active ? 'true' : 'false') + '" data-action="set-mode" data-mode="' + opt.id + '">' +
        utils.escapeHtml(opt.label) +
        '</button>';
    });
    html += '</div>' +
      '<span class="appearance-label">Paleta de cores</span>' +
      '<div class="theme-grid" role="radiogroup" aria-label="Paleta de cores">';
    THEME_OPTIONS.forEach(function (opt) {
      var active = state.appearance.theme === opt.id;
      html += '<button type="button" class="theme-option' + (active ? ' active' : '') + '" role="radio" aria-checked="' + (active ? 'true' : 'false') + '" data-action="set-theme" data-theme="' + opt.id + '">' +
        '<span class="theme-swatch" aria-hidden="true">' +
        '<span style="background:' + opt.swatchA + '"></span>' +
        '<span style="background:' + opt.swatchB + '"></span>' +
        '</span>' +
        '<span class="theme-option-name">' + utils.escapeHtml(opt.label) + '</span>' +
        '</button>';
    });
    html += '</div></div>';

    /* Diária */
    html += '<div class="card">' +
      '<h3 class="card-title" style="margin-bottom:6px">Valor da diária</h3>' +
      '<p class="hint-small" style="margin:0 0 12px">Todos os passageiros pagam o mesmo valor por dia. Cada reajuste vale a partir do mês escolhido, sem alterar meses antigos.</p>' +
      '<form class="form-grid" id="rate-form">' +
      '<div class="form-row-2">' +
      '<div class="field"><label for="rate-amount">Valor (R$)</label>' +
      '<input id="rate-amount" type="text" inputmode="decimal" placeholder="Ex.: 15,00" required></div>' +
      '<div class="field"><label for="rate-month">Vale a partir do mês</label>' +
      '<input id="rate-month" type="month" value="' + currentMonth + '" required></div>' +
      '</div>' +
      '<div class="form-error" id="rate-error" hidden></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Salvar diária</button>' +
      '</form>';

    if (sortedRates.length > 0) {
      html += '<div class="divider"></div><p class="mini-payments-title">Histórico de valores</p>';
      sortedRates.forEach(function (rate) {
        html += '<div class="rate-row">' +
          '<div><strong>' + utils.formatBRL(rate.amountCents) + '</strong>' +
          '<div class="payment-meta">A partir de ' + utils.escapeHtml(utils.formatMonthYearBR(rate.effectiveFrom)) + '</div></div>' +
          '<button type="button" class="btn-ghost btn-sm" data-action="del-rate" data-rid="' + rate.id + '">Remover</button>' +
          '</div>';
      });
    }
    html += '</div>';

    /* Chave Pix */
    html += '<div class="card">' +
      '<h3 class="card-title" style="margin-bottom:6px">Chave Pix (opcional)</h3>' +
      '<p class="hint-small" style="margin:0 0 12px">Aparece no relatório enviado para cada passageiro.</p>' +
      '<form class="form-grid" id="pix-form">' +
      '<div class="field"><label for="pix-key">Chave Pix</label>' +
      '<input id="pix-key" type="text" value="' + utils.escapeHtml(state.data.settings.pixKey || '') + '" placeholder="CPF, telefone, e-mail ou chave aleatória"></div>' +
      '<button type="submit" class="btn btn-outline btn-block">Salvar chave Pix</button>' +
      '</form>' +
      '</div>';

    /* Backup e exportação */
    html += '<div class="card">' +
      '<h3 class="card-title" style="margin-bottom:6px">Backup dos dados</h3>' +
      '<p class="inline-note" style="margin-bottom:10px">' + utils.escapeHtml(getBackupStatusText()) +
      ' Apagar o ícone ou limpar os dados do Safari apaga tudo — salve um backup sempre que fechar o mês.</p>' +
      '<div class="btn-row">' +
      '<button type="button" class="btn btn-primary" id="btn-export-backup">Exportar backup (JSON)</button>' +
      '<button type="button" class="btn btn-outline" id="btn-import-backup">Importar backup</button>' +
      '</div>' +
      '<div style="margin-top:8px">' +
      '<button type="button" class="btn btn-soft btn-block" id="btn-export-csv-settings">Exportar CSV de ' + utils.escapeHtml(utils.formatMonthShortBR(state.selectedMonth)) + '</button>' +
      '</div>' +
      '</div>';

    /* Instalação no iPhone */
    html += '<div class="card">' +
      '<h3 class="card-title" style="margin-bottom:6px">Instalar no iPhone</h3>' +
      '<p class="hint-small" style="margin:0">Abra o link no <strong>Safari</strong>, toque em <strong>Compartilhar</strong> e escolha <strong>Adicionar à Tela de Início</strong>. Faça isso antes de começar a cadastrar dados. Depois de instalado, o app abre direto pelo ícone e funciona mesmo sem internet.</p>' +
      '</div>';

    /* Zona de reset */
    html += '<div class="card danger-zone">' +
      '<h3 class="card-title" style="margin-bottom:6px">Zerar aparelho</h3>' +
      '<p class="hint-small" style="margin:0 0 10px">Remove todos os passageiros, faltas, pagamentos e ajustes salvos neste aparelho.</p>' +
      '<button type="button" class="btn btn-danger-outline btn-sm" id="btn-reset-all">Apagar todos os dados</button>' +
      '</div>';

    panel.innerHTML = html;

    /* Seletores de aparência */
    var modeBtns = panel.querySelectorAll('[data-action="set-mode"]');
    for (var mb = 0; mb < modeBtns.length; mb++) {
      modeBtns[mb].addEventListener('click', function (ev) {
        var nextMode = ev.currentTarget.getAttribute('data-mode');
        state.appearance = storage.saveAppearance({
          mode: nextMode,
          theme: state.appearance.theme
        });
        applyAppearance();
        renderSettingsTab();
      });
    }

    var themeBtns = panel.querySelectorAll('[data-action="set-theme"]');
    for (var tb = 0; tb < themeBtns.length; tb++) {
      themeBtns[tb].addEventListener('click', function (ev) {
        var nextTheme = ev.currentTarget.getAttribute('data-theme');
        state.appearance = storage.saveAppearance({
          mode: state.appearance.mode,
          theme: nextTheme
        });
        applyAppearance();
        renderSettingsTab();
      });
    }

    /* Form diária */
    panel.querySelector('#rate-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var errEl = panel.querySelector('#rate-error');
      var cents = utils.parseBRLToCents(panel.querySelector('#rate-amount').value);
      var effMonth = panel.querySelector('#rate-month').value;

      if (cents === null || cents <= 0) {
        errEl.textContent = 'Informe um valor de diária válido maior que zero (ex.: 15,00).';
        errEl.hidden = false;
        return;
      }
      if (!utils.isValidMonthISO(effMonth)) {
        errEl.textContent = 'Escolha o mês a partir do qual essa diária vale.';
        errEl.hidden = false;
        return;
      }

      var existingIdx = state.data.settings.dailyRates.findIndex(function (item) {
        return item.effectiveFrom === effMonth;
      });
      if (existingIdx !== -1) {
        state.data.settings.dailyRates[existingIdx].amountCents = cents;
      } else {
        state.data.settings.dailyRates.push({
          id: utils.generateId('dr'),
          effectiveFrom: effMonth,
          amountCents: cents
        });
      }
      state.data.settings.dailyRates.sort(function (a, b) {
        return a.effectiveFrom.localeCompare(b.effectiveFrom);
      });

      persist();
      showToast('Diária salva');
      renderSettingsTab();
    });

    var delRates = panel.querySelectorAll('[data-action="del-rate"]');
    for (var i = 0; i < delRates.length; i++) {
      delRates[i].addEventListener('click', function (ev) {
        var rid = ev.currentTarget.getAttribute('data-rid');
        if (!window.confirm('Remover este valor do histórico de diárias?')) return;
        state.data.settings.dailyRates = state.data.settings.dailyRates.filter(function (r) { return r.id !== rid; });
        persist();
        showToast('Valor removido');
        renderSettingsTab();
      });
    }

    /* Form Pix */
    panel.querySelector('#pix-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      state.data.settings.pixKey = panel.querySelector('#pix-key').value.trim();
      persist();
      showToast('Chave Pix salva');
    });

    /* Backup */
    panel.querySelector('#btn-export-backup').addEventListener('click', triggerExportBackup);
    panel.querySelector('#btn-import-backup').addEventListener('click', function () {
      var input = document.getElementById('backup-file-input');
      input.value = '';
      input.click();
    });

    panel.querySelector('#btn-export-csv-settings').addEventListener('click', function () {
      var monthData = calc.getMonthSettlements(state.data, state.selectedMonth, utils.todayISO());
      var csv = storage.buildSettlementCSV(monthData.rows, state.selectedMonth);
      storage.downloadTextFile('acerto-caronas-' + state.selectedMonth + '.csv', csv, 'text/csv;charset=utf-8');
      showToast('CSV do mês exportado');
    });

    panel.querySelector('#btn-reset-all').addEventListener('click', function () {
      if (!window.confirm('Tem certeza? Isso apaga TODOS os dados salvos neste aparelho.')) return;
      if (!window.confirm('Última confirmação: deseja mesmo começar do zero?')) return;
      storage.clearAllData();
      state.data = storage.createEmptyData();
      showToast('Dados apagados');
      renderSettingsTab();
    });
  }

  function triggerExportBackup() {
    var result = storage.buildBackupJSON(state.data);
    state.data = result.updatedData;
    persist();
    var filename = 'backup-controle-caronas-' + utils.todayISO() + '.json';
    storage.downloadTextFile(filename, result.json, 'application/json;charset=utf-8');
    showToast('Backup exportado');
    renderActiveTab();
  }

  function handleImportFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var imported = storage.parseBackupJSON(String(reader.result || ''));
        var countMsg = imported.passengers.length + ' passageiro(s) e ' + imported.payments.length + ' pagamento(s)';
        if (!window.confirm('Importar backup com ' + countMsg + '? Isso vai substituir os dados atuais neste aparelho.')) {
          return;
        }
        state.data = imported;
        persist();
        showToast('Backup restaurado');
        renderActiveTab();
      } catch (err) {
        window.alert(err && err.message ? err.message : 'Não foi possível ler este arquivo de backup.');
      }
    };
    reader.onerror = function () {
      window.alert('Não foi possível abrir o arquivo selecionado.');
    };
    reader.readAsText(file, 'utf-8');
  }

  /* Service Worker */
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
      return;
    }

    var refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    navigator.serviceWorker.register('./sw.js', { scope: './' }).then(function (reg) {
      if (reg.waiting && navigator.serviceWorker.controller) {
        state.waitingWorker = reg.waiting;
        document.getElementById('update-banner').hidden = false;
      }

      reg.addEventListener('updatefound', function () {
        var newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', function () {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            state.waitingWorker = newWorker;
            document.getElementById('update-banner').hidden = false;
          }
        });
      });

      /* Verifica atualização quando a usuária volta para o app */
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') {
          reg.update().catch(function () {});
        }
      });
    }).catch(function (err) {
      console.warn('Service worker não registrado:', err);
    });
  }

  /* Inicialização */
  function init() {
    applyAppearance();

    if (window.matchMedia) {
      var darkMQ = window.matchMedia('(prefers-color-scheme: dark)');
      var onSystemChange = function () {
        if (state.appearance.mode === 'auto') {
          applyAppearance();
        }
      };
      if (typeof darkMQ.addEventListener === 'function') {
        darkMQ.addEventListener('change', onSystemChange);
      } else if (typeof darkMQ.addListener === 'function') {
        darkMQ.addListener(onSystemChange);
      }
    }

    var navBtns = document.querySelectorAll('.nav-btn');
    for (var i = 0; i < navBtns.length; i++) {
      navBtns[i].addEventListener('click', function (ev) {
        setTab(ev.currentTarget.getAttribute('data-tab'));
      });
    }

    document.getElementById('btn-header-today').addEventListener('click', function () {
      state.selectedMonth = utils.currentMonthISO();
      state.selectedYear = state.selectedMonth.slice(0, 4);
      updateTodayButton();
      renderActiveTab();
    });

    document.getElementById('btn-dismiss-install').addEventListener('click', function () {
      state.ui.installBannerDismissed = true;
      storage.saveUIState(state.ui);
      renderInstallBanner();
    });

    document.getElementById('btn-apply-update').addEventListener('click', function () {
      if (state.waitingWorker) {
        state.waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      } else {
        window.location.reload();
      }
    });

    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('modal-backdrop').addEventListener('click', function (ev) {
      if (ev.target === ev.currentTarget) closeModal();
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !document.getElementById('modal-backdrop').hidden) {
        closeModal();
      }
    });

    document.getElementById('backup-file-input').addEventListener('change', function (ev) {
      var file = ev.target.files && ev.target.files[0];
      handleImportFile(file);
    });

    renderInstallBanner();
    setTab('calendario');
    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
