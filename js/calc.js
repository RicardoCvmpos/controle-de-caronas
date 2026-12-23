/* Controle de Caronas - Motor de regras de negócio */
(function (root) {
  'use strict';

  var Caronas = (root.Caronas = root.Caronas || {});
  var utils = Caronas.utils;

  var STATUS_LABELS = {
    pago: 'Pago',
    parcial: 'Parcial',
    pendente: 'Pendente',
    atrasado: 'Atrasado',
    credito: 'Crédito',
    sem_movimento: 'Sem movimento'
  };

  var METHOD_LABELS = {
    pix: 'Pix',
    dinheiro: 'Dinheiro',
    outro: 'Outro'
  };

  function getStatusLabel(status) {
    return STATUS_LABELS[status] || status;
  }

  function getMethodLabel(method) {
    return METHOD_LABELS[method] || method;
  }

  function getSortedRates(data) {
    var list = (data && data.settings && Array.isArray(data.settings.dailyRates))
      ? data.settings.dailyRates.slice()
      : [];
    return list.sort(function (a, b) {
      return a.effectiveFrom.localeCompare(b.effectiveFrom);
    });
  }

  function getRateForMonth(data, refMonth) {
    var sorted = getSortedRates(data);
    var active = null;
    for (var i = 0; i < sorted.length; i++) {
      if (sorted[i].effectiveFrom <= refMonth) {
        active = sorted[i];
      } else {
        break;
      }
    }
    return active;
  }

  function getDayInfo(data, dateStr) {
    var weekend = utils.isWeekend(dateStr);
    var officialHoliday = utils.getOfficialHolidayName(dateStr);
    var bankingHoliday = utils.getBankingOnlyHolidayName(dateStr);
    var override = (data && data.calendarOverrides && data.calendarOverrides[dateStr]) || null;

    var isDayOff = false;
    var dayOffReason = '';
    var isOfficialOverriddenToWork = false;

    if (override && typeof override.holiday === 'boolean') {
      isDayOff = override.holiday;
      if (isDayOff) {
        dayOffReason = override.reason || officialHoliday || bankingHoliday || 'Dia sem carona';
      } else if (officialHoliday) {
        isOfficialOverriddenToWork = true;
      }
    } else if (officialHoliday) {
      isDayOff = true;
      dayOffReason = officialHoliday;
    }

    var isWorkDay = !weekend && !isDayOff;

    return {
      dateStr: dateStr,
      isWeekend: weekend,
      officialHoliday: officialHoliday,
      bankingHoliday: bankingHoliday,
      override: override,
      isDayOff: isDayOff,
      isWorkDay: isWorkDay,
      dayOffReason: dayOffReason,
      isOfficialOverriddenToWork: isOfficialOverriddenToWork
    };
  }

  function isPassengerActiveOnDate(passenger, dateStr) {
    if (!passenger || !Array.isArray(passenger.periods)) return false;
    for (var i = 0; i < passenger.periods.length; i++) {
      var per = passenger.periods[i];
      if (!per || !per.start) continue;
      if (dateStr >= per.start && (!per.end || dateStr <= per.end)) {
        return true;
      }
    }
    return false;
  }

  function isPassengerCurrentlyActive(passenger, todayStr) {
    var ref = todayStr || utils.todayISO();
    if (!passenger || !Array.isArray(passenger.periods)) return false;
    for (var i = 0; i < passenger.periods.length; i++) {
      var per = passenger.periods[i];
      if (!per || !per.start) continue;
      if (!per.end || per.end >= ref) {
        return true;
      }
    }
    return false;
  }

  function getLatestPeriod(passenger) {
    if (!passenger || !Array.isArray(passenger.periods) || passenger.periods.length === 0) {
      return null;
    }
    var sorted = passenger.periods.slice().sort(function (a, b) {
      return a.start.localeCompare(b.start);
    });
    return sorted[sorted.length - 1];
  }

  function hasPassengerHistory(data, passenger, todayStr) {
    if (!passenger) return false;
    var ref = todayStr || utils.todayISO();

    var hasPayment = (data.payments || []).some(function (pay) {
      return pay.passengerId === passenger.id;
    });
    if (hasPayment) return true;

    var absences = data.absences || {};
    var absDates = Object.keys(absences);
    for (var i = 0; i < absDates.length; i++) {
      if (Array.isArray(absences[absDates[i]]) && absences[absDates[i]].indexOf(passenger.id) !== -1) {
        return true;
      }
    }

    var periods = Array.isArray(passenger.periods) ? passenger.periods : [];
    if (periods.length > 1) return true;
    for (var j = 0; j < periods.length; j++) {
      var per = periods[j];
      if (per.end && per.end < ref) return true;
      if (per.start && per.start < ref) {
        var limit = per.end && per.end < ref ? per.end : utils.addDays(ref, -1);
        var cur = per.start;
        while (cur <= limit) {
          if (getDayInfo(data, cur).isWorkDay) {
            return true;
          }
          cur = utils.addDays(cur, 1);
        }
      }
    }
    return false;
  }

  function getPassengerMonthStats(data, passenger, refMonth, todayStr) {
    var today = todayStr || utils.todayISO();
    var days = utils.getDaysInMonth(refMonth);
    var rateObj = getRateForMonth(data, refMonth);
    var rateCents = rateObj ? rateObj.amountCents : 0;
    var rateMissing = !rateObj;

    var usedDaysAll = [];
    var usedDaysUpToToday = [];
    var usedDaysFuture = [];
    var absentDays = [];
    var absentDaysUpToToday = [];
    var daysOff = [];
    var absencesMap = (data && data.absences) || {};

    for (var i = 0; i < days.length; i++) {
      var d = days[i];
      if (!isPassengerActiveOnDate(passenger, d)) continue;
      var info = getDayInfo(data, d);
      if (info.isWeekend) continue;

      if (info.isDayOff) {
        daysOff.push({ date: d, reason: info.dayOffReason });
        continue;
      }

      var absList = absencesMap[d];
      var isAbsent = Array.isArray(absList) && absList.indexOf(passenger.id) !== -1;
      if (isAbsent) {
        absentDays.push(d);
        if (d <= today) absentDaysUpToToday.push(d);
        continue;
      }

      usedDaysAll.push(d);
      if (d <= today) {
        usedDaysUpToToday.push(d);
      } else {
        usedDaysFuture.push(d);
      }
    }

    return {
      refMonth: refMonth,
      rateCents: rateCents,
      rateMissing: rateMissing,
      rateEffectiveFrom: rateObj ? rateObj.effectiveFrom : null,
      usedDaysAll: usedDaysAll,
      usedDaysUpToToday: usedDaysUpToToday,
      usedDaysFuture: usedDaysFuture,
      absentDays: absentDays,
      absentDaysUpToToday: absentDaysUpToToday,
      daysOff: daysOff,
      totalDueUpToToday: usedDaysUpToToday.length * rateCents,
      totalDueForecast: usedDaysAll.length * rateCents
    };
  }

  function getPassengerEarliestMonth(data, passenger) {
    var earliest = null;
    if (passenger && Array.isArray(passenger.periods)) {
      passenger.periods.forEach(function (per) {
        if (per && utils.isValidDateISO(per.start)) {
          var m = per.start.slice(0, 7);
          if (!earliest || m < earliest) earliest = m;
        }
      });
    }
    (data.payments || []).forEach(function (pay) {
      if (pay.passengerId === passenger.id && utils.isValidMonthISO(pay.refMonth)) {
        if (!earliest || pay.refMonth < earliest) earliest = pay.refMonth;
      }
    });
    return earliest;
  }

  function getPassengerLatestRelevantMonth(data, passenger, targetMonth, todayStr) {
    var latest = targetMonth;
    var todayMonth = (todayStr || utils.todayISO()).slice(0, 7);
    if (todayMonth > latest) latest = todayMonth;
    (data.payments || []).forEach(function (pay) {
      if (pay.passengerId === passenger.id && pay.refMonth > latest) {
        latest = pay.refMonth;
      }
    });
    return latest;
  }

  function getPassengerSettlementHistory(data, passenger, targetMonth, todayStr) {
    var today = todayStr || utils.todayISO();
    var earliest = getPassengerEarliestMonth(data, passenger);
    var map = {};
    if (!earliest) return map;

    var latest = getPassengerLatestRelevantMonth(data, passenger, targetMonth, today);
    var paymentsByMonth = {};
    (data.payments || []).forEach(function (pay) {
      if (pay.passengerId !== passenger.id) return;
      if (!paymentsByMonth[pay.refMonth]) {
        paymentsByMonth[pay.refMonth] = [];
      }
      paymentsByMonth[pay.refMonth].push(pay);
    });

    var carryCreditCents = 0;
    var cursor = earliest;
    var guard = 0;

    while (cursor <= latest && guard < 600) {
      guard++;
      var stats = getPassengerMonthStats(data, passenger, cursor, today);
      var monthPayments = paymentsByMonth[cursor] || [];
      var paidCents = 0;
      for (var i = 0; i < monthPayments.length; i++) {
        paidCents += monthPayments[i].amountCents;
      }

      var dueCents = stats.totalDueForecast;
      var creditInCents = carryCreditCents;
      var availableCents = creditInCents + paidCents;
      var creditAppliedCents = dueCents > 0 ? Math.min(creditInCents, dueCents) : 0;
      var remainingCents = Math.max(0, dueCents - availableCents);
      var creditOutCents = Math.max(0, availableCents - dueCents);
      var dueDate = utils.getDueDateForMonth(cursor);
      var isOverdue = today > dueDate;
      var isOngoing = cursor === today.slice(0, 7) && today < utils.getLastDayOfMonth(cursor);
      var isFutureMonth = cursor > today.slice(0, 7);

      var status;
      if (dueCents === 0) {
        if (paidCents > 0 || creditInCents > 0) {
          status = 'credito';
        } else {
          status = 'sem_movimento';
        }
      } else if (remainingCents === 0) {
        status = 'pago';
      } else if (isOverdue) {
        status = 'atrasado';
      } else if (availableCents > 0) {
        status = 'parcial';
      } else {
        status = 'pendente';
      }

      map[cursor] = {
        passengerId: passenger.id,
        passengerName: passenger.name,
        passengerNotes: passenger.notes || '',
        isCurrentlyActive: isPassengerCurrentlyActive(passenger, today),
        refMonth: cursor,
        rateCents: stats.rateCents,
        rateMissing: stats.rateMissing,
        usedDays: stats.usedDaysAll,
        usedDaysUpToToday: stats.usedDaysUpToToday,
        usedDaysFuture: stats.usedDaysFuture,
        usedDaysCount: stats.usedDaysAll.length,
        usedDaysUpToTodayCount: stats.usedDaysUpToToday.length,
        absentDays: stats.absentDays,
        absentDaysUpToToday: stats.absentDaysUpToToday,
        absentDaysCount: stats.absentDays.length,
        daysOff: stats.daysOff,
        dueCents: dueCents,
        dueUpToTodayCents: stats.totalDueUpToToday,
        creditInCents: creditInCents,
        creditAppliedCents: creditAppliedCents,
        paidCents: paidCents,
        remainingCents: remainingCents,
        creditOutCents: creditOutCents,
        dueDate: dueDate,
        isOverdue: isOverdue,
        isOngoing: isOngoing,
        isFutureMonth: isFutureMonth,
        status: status,
        statusLabel: getStatusLabel(status),
        payments: monthPayments.slice().sort(function (a, b) {
          return b.date.localeCompare(a.date);
        })
      };

      carryCreditCents = creditOutCents;
      cursor = utils.addMonths(cursor, 1);
    }

    return map;
  }

  function getPassengerSettlementForMonth(data, passenger, refMonth, todayStr) {
    var today = todayStr || utils.todayISO();
    var history = getPassengerSettlementHistory(data, passenger, refMonth, today);
    if (history[refMonth]) return history[refMonth];

    var stats = getPassengerMonthStats(data, passenger, refMonth, today);
    var dueDate = utils.getDueDateForMonth(refMonth);
    return {
      passengerId: passenger.id,
      passengerName: passenger.name,
      passengerNotes: passenger.notes || '',
      isCurrentlyActive: isPassengerCurrentlyActive(passenger, today),
      refMonth: refMonth,
      rateCents: stats.rateCents,
      rateMissing: stats.rateMissing,
      usedDays: [],
      usedDaysUpToToday: [],
      usedDaysFuture: [],
      usedDaysCount: 0,
      usedDaysUpToTodayCount: 0,
      absentDays: [],
      absentDaysUpToToday: [],
      absentDaysCount: 0,
      daysOff: [],
      dueCents: 0,
      dueUpToTodayCents: 0,
      creditInCents: 0,
      creditAppliedCents: 0,
      paidCents: 0,
      remainingCents: 0,
      creditOutCents: 0,
      dueDate: dueDate,
      isOverdue: false,
      isOngoing: refMonth === today.slice(0, 7) && today < utils.getLastDayOfMonth(refMonth),
      isFutureMonth: refMonth > today.slice(0, 7),
      status: 'sem_movimento',
      statusLabel: getStatusLabel('sem_movimento'),
      payments: []
    };
  }

  function getPassengerLatestCredit(data, passenger, todayStr) {
    var today = todayStr || utils.todayISO();
    var todayMonth = today.slice(0, 7);
    var history = getPassengerSettlementHistory(data, passenger, todayMonth, today);
    var months = Object.keys(history).sort();
    if (months.length === 0) return 0;
    var lastMonth = months[months.length - 1];
    return history[lastMonth].creditOutCents || 0;
  }

  function getMonthSettlements(data, refMonth, todayStr) {
    var today = todayStr || utils.todayISO();
    var passengers = (data && Array.isArray(data.passengers)) ? data.passengers : [];
    var rows = [];

    var expectedForecastCents = 0;
    var expectedUpToTodayCents = 0;
    var paidForMonthCents = 0;
    var creditAppliedCents = 0;
    var remainingCents = 0;
    var creditOutTotalCents = 0;

    passengers.forEach(function (p) {
      var s = getPassengerSettlementForMonth(data, p, refMonth, today);
      var hasActivity =
        s.usedDaysCount > 0 ||
        s.absentDaysCount > 0 ||
        s.paidCents > 0 ||
        s.creditInCents > 0;
      if (!hasActivity) return;

      rows.push(s);
      expectedForecastCents += s.dueCents;
      expectedUpToTodayCents += s.dueUpToTodayCents;
      paidForMonthCents += s.paidCents;
      creditAppliedCents += s.creditAppliedCents;
      remainingCents += s.remainingCents;
      creditOutTotalCents += s.creditOutCents;
    });

    rows.sort(function (a, b) {
      return a.passengerName.localeCompare(b.passengerName, 'pt-BR');
    });

    var rateObj = getRateForMonth(data, refMonth);
    return {
      refMonth: refMonth,
      dueDate: utils.getDueDateForMonth(refMonth),
      rateCents: rateObj ? rateObj.amountCents : 0,
      rateMissing: !rateObj,
      rows: rows,
      expectedForecastCents: expectedForecastCents,
      expectedUpToTodayCents: expectedUpToTodayCents,
      paidForMonthCents: paidForMonthCents,
      creditAppliedCents: creditAppliedCents,
      remainingCents: remainingCents,
      creditOutTotalCents: creditOutTotalCents
    };
  }

  function getCalendarMonthData(data, refMonth, todayStr) {
    var today = todayStr || utils.todayISO();
    var days = utils.getDaysInMonth(refMonth);
    var passengers = (data && Array.isArray(data.passengers)) ? data.passengers : [];
    var absencesMap = (data && data.absences) || {};
    var rateObj = getRateForMonth(data, refMonth);
    var rateCents = rateObj ? rateObj.amountCents : 0;

    var totalUpToTodayCount = 0;
    var totalForecastCount = 0;
    var totalAbsencesCount = 0;

    var dayItems = days.map(function (dateStr) {
      var info = getDayInfo(data, dateStr);
      var present = [];
      var absent = [];
      var activeCount = 0;

      if (!info.isWeekend) {
        var absList = absencesMap[dateStr] || [];
        for (var i = 0; i < passengers.length; i++) {
          var p = passengers[i];
          if (!isPassengerActiveOnDate(p, dateStr)) continue;
          activeCount++;
          if (info.isDayOff) continue;
          if (absList.indexOf(p.id) !== -1) {
            absent.push(p);
            totalAbsencesCount++;
          } else {
            present.push(p);
            totalForecastCount++;
            if (dateStr <= today) {
              totalUpToTodayCount++;
            }
          }
        }
      }

      return {
        dateStr: dateStr,
        dayNum: parseInt(dateStr.slice(8, 10), 10),
        weekday: utils.getWeekday(dateStr),
        isToday: dateStr === today,
        isFuture: dateStr > today,
        isWeekend: info.isWeekend,
        isDayOff: info.isDayOff,
        dayOffReason: info.dayOffReason,
        officialHoliday: info.officialHoliday,
        bankingHoliday: info.bankingHoliday,
        isOfficialOverriddenToWork: info.isOfficialOverriddenToWork,
        activeCount: activeCount,
        present: present,
        absent: absent
      };
    });

    return {
      refMonth: refMonth,
      firstWeekday: dayItems.length > 0 ? dayItems[0].weekday : 0,
      days: dayItems,
      rateCents: rateCents,
      rateMissing: !rateObj,
      dueDate: utils.getDueDateForMonth(refMonth),
      totalUpToTodayCount: totalUpToTodayCount,
      totalForecastCount: totalForecastCount,
      totalAbsencesCount: totalAbsencesCount,
      totalUpToTodayCents: totalUpToTodayCount * rateCents,
      totalForecastCents: totalForecastCount * rateCents
    };
  }

  /* Totais de caixa: soma sempre pela DATA DO PAGAMENTO (regra 9) */
  function getCashFlowTotals(data, refMonth, yearStr) {
    var payments = (data && Array.isArray(data.payments)) ? data.payments : [];
    var targetYear = yearStr || refMonth.slice(0, 4);

    var receivedInMonthCents = 0;
    var receivedInMonthOtherRefCents = 0;
    var receivedInYearCents = 0;
    var monthlyBuckets = [];
    for (var m = 1; m <= 12; m++) {
      var mKey = targetYear + '-' + utils.pad2(m);
      monthlyBuckets.push({
        month: mKey,
        label: utils.MONTH_SHORT[m - 1],
        amountCents: 0,
        count: 0
      });
    }

    var yearPayments = [];

    payments.forEach(function (pay) {
      var payMonth = pay.date.slice(0, 7);
      var payYear = pay.date.slice(0, 4);

      if (payMonth === refMonth) {
        receivedInMonthCents += pay.amountCents;
        if (pay.refMonth !== refMonth) {
          receivedInMonthOtherRefCents += pay.amountCents;
        }
      }

      if (payYear === targetYear) {
        receivedInYearCents += pay.amountCents;
        var idx = parseInt(pay.date.slice(5, 7), 10) - 1;
        if (monthlyBuckets[idx]) {
          monthlyBuckets[idx].amountCents += pay.amountCents;
          monthlyBuckets[idx].count++;
        }
        yearPayments.push(pay);
      }
    });

    yearPayments.sort(function (a, b) {
      return b.date.localeCompare(a.date);
    });

    return {
      refMonth: refMonth,
      year: targetYear,
      receivedInMonthCents: receivedInMonthCents,
      receivedInMonthOtherRefCents: receivedInMonthOtherRefCents,
      receivedInYearCents: receivedInYearCents,
      monthlyBuckets: monthlyBuckets,
      yearPayments: yearPayments
    };
  }

  function generateReportText(data, settlement, todayStr) {
    var today = todayStr || utils.todayISO();
    var monthLabel = utils.formatMonthYearBR(settlement.refMonth);
    var lines = [];

    lines.push('Controle de Caronas — ' + monthLabel);
    lines.push('Passageiro(a): ' + settlement.passengerName);

    if (settlement.isOngoing) {
      lines.push('');
      lines.push('Aviso: relatório parcial até ' + utils.formatDateBR(today) + ' (o mês ainda está em andamento).');
    }

    lines.push('');
    if (settlement.isOngoing) {
      var upToList = settlement.usedDaysUpToToday.map(utils.formatDayMonthBR).join(', ');
      lines.push(
        'Dias usados até hoje (' + settlement.usedDaysUpToTodayCount + '): ' +
        (upToList || 'nenhum')
      );
      if (settlement.usedDaysFuture.length > 0) {
        var futList = settlement.usedDaysFuture.map(utils.formatDayMonthBR).join(', ');
        lines.push(
          'Dias previstos até o fim do mês (' + settlement.usedDaysFuture.length + '): ' + futList
        );
      }
    } else {
      var allList = settlement.usedDays.map(utils.formatDayMonthBR).join(', ');
      lines.push(
        'Dias usados (' + settlement.usedDaysCount + '): ' +
        (allList || 'nenhum')
      );
    }

    if (settlement.absentDays.length > 0) {
      var absList = settlement.absentDays.map(utils.formatDayMonthBR).join(', ');
      lines.push('Faltas (' + settlement.absentDays.length + '): ' + absList);
    } else {
      lines.push('Faltas: nenhuma');
    }

    if (settlement.daysOff && settlement.daysOff.length > 0) {
      var offList = settlement.daysOff.map(function (item) {
        return utils.formatDayMonthBR(item.date) + (item.reason ? ' (' + item.reason + ')' : '');
      }).join(', ');
      lines.push('Feriados / dias sem carona (' + settlement.daysOff.length + '): ' + offList);
    }

    lines.push('');
    lines.push('Diária: ' + utils.formatBRL(settlement.rateCents));
    if (settlement.isOngoing) {
      lines.push('Total até hoje: ' + utils.formatBRL(settlement.dueUpToTodayCents));
      lines.push('Previsão do mês completo (' + settlement.usedDaysCount + ' dias): ' + utils.formatBRL(settlement.dueCents));
    } else {
      lines.push('Total do mês: ' + utils.formatBRL(settlement.dueCents));
    }

    if (settlement.creditInCents > 0) {
      lines.push('Crédito do mês anterior: -' + utils.formatBRL(settlement.creditInCents));
    }
    if (settlement.paidCents > 0) {
      lines.push('Já pago: -' + utils.formatBRL(settlement.paidCents));
    }

    if (settlement.creditOutCents > 0) {
      lines.push('Situação: Pago (sobra de ' + utils.formatBRL(settlement.creditOutCents) + ' vira crédito para o próximo mês)');
    } else if (settlement.dueCents === 0 && settlement.creditInCents === 0 && settlement.paidCents === 0) {
      lines.push('Situação: Sem cobrança neste mês');
    } else if (settlement.remainingCents === 0) {
      lines.push('Situação: Pago');
    } else {
      var labelRest = settlement.isOngoing ? 'Restante pela previsão do mês: ' : 'Restante a pagar: ';
      lines.push(labelRest + utils.formatBRL(settlement.remainingCents));
      lines.push('Status: ' + settlement.statusLabel);
    }

    lines.push('Vencimento: ' + utils.formatDateBR(settlement.dueDate));

    var pixKey = data && data.settings && data.settings.pixKey ? data.settings.pixKey.trim() : '';
    if (pixKey) {
      lines.push('');
      lines.push('Chave Pix: ' + pixKey);
    }

    return lines.join('\n');
  }

  Caronas.calc = {
    STATUS_LABELS: STATUS_LABELS,
    METHOD_LABELS: METHOD_LABELS,
    getStatusLabel: getStatusLabel,
    getMethodLabel: getMethodLabel,
    getSortedRates: getSortedRates,
    getRateForMonth: getRateForMonth,
    getDayInfo: getDayInfo,
    isPassengerActiveOnDate: isPassengerActiveOnDate,
    isPassengerCurrentlyActive: isPassengerCurrentlyActive,
    getLatestPeriod: getLatestPeriod,
    hasPassengerHistory: hasPassengerHistory,
    getPassengerMonthStats: getPassengerMonthStats,
    getPassengerSettlementHistory: getPassengerSettlementHistory,
    getPassengerSettlementForMonth: getPassengerSettlementForMonth,
    getPassengerLatestCredit: getPassengerLatestCredit,
    getMonthSettlements: getMonthSettlements,
    getCalendarMonthData: getCalendarMonthData,
    getCashFlowTotals: getCashFlowTotals,
    generateReportText: generateReportText
  };
})(typeof window !== 'undefined' ? window : globalThis);
