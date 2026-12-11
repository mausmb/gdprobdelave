'use strict';

const express = require('express');
const rosSkupni = require('@ros/skupni');
const zvop2Service = require('../services/zvop2ReportService');

function createZvop2Routes({ resolveUserGdprFlags } = {}) {
  const router = express.Router();

  async function ensureModePrivilege(req, cfg) {
    const user = req.session?.user;
    const flags = typeof resolveUserGdprFlags === 'function'
      ? await resolveUserGdprFlags(user)
      : (user?.gdprFlags || {});

    if (cfg.privilegeKey === 'GDPRZVOP2ZIS' && !flags.canZvop2Zis) {
      const err = new Error('Nimate dodeljene pravice GDPRZVOP2ZIS za dostop do poročila ZIS.');
      err.status = 403;
      throw err;
    }
    if (cfg.privilegeKey === 'GDPRZVOP2' && !flags.canZvop2) {
      const err = new Error('Nimate dodeljene pravice GDPRZVOP2 za dostop do ZVOP-2 poročil.');
      err.status = 403;
      throw err;
    }
    return flags;
  }

  router.get('/', (_req, res) => res.redirect('/zvop2/his'));

  // Glavni pogled: /zvop2/his, /zvop2/zis, /zvop2/osebe
  router.get('/:mode', async (req, res, next) => {
    try {
      const cfg = zvop2Service.getReportModeConfig(req.params.mode);
      if (!cfg) return next();
      await ensureModePrivilege(req, cfg);

      const datumOd = req.query.datumOd;
      const datumDo = req.query.datumDo;
      const runSearch = req.query.run === '1' || req.query.filterBy !== undefined || req.query.q !== undefined;
      const filterBy = String(req.query.filterBy || '').trim().toLowerCase();
      const searchText = String(req.query.q ?? '').trim();

      const dash = await zvop2Service.loadPeriodDashboard(cfg.mode, {
        datumOd,
        datumDo,
        user: req.session?.user,
        skipAuditLog: runSearch && req.query.skipDashLog === '1'
      });

      let detail = {
        rows: [],
        totalMatching: 0,
        truncated: false,
        searched: false,
        error: null
      };

      if (runSearch) {
        try {
          const sr = await zvop2Service.searchDetailRecords(cfg.mode, {
            datumOd: dash.period.datumOdEu,
            datumDo: dash.period.datumDoEu,
            filterBy,
            searchText,
            user: req.session?.user
          });
          detail = {
            rows: sr.rows,
            totalMatching: sr.totalMatching,
            truncated: sr.truncated,
            searched: true,
            error: null
          };
        } catch (searchErr) {
          detail.searched = true;
          detail.error = searchErr.message;
        }
      }

      return res.render('zvop2/reportView', {
        title: `${cfg.title} — ROS GDPR Obdelave`,
        cfg,
        period: dash.period,
        totalInteractions: dash.totalInteractions,
        perSubject: dash.perSubject,
        perVpisal: dash.perVpisal,
        perIzvor: dash.perIzvor,
        perEksterni: dash.perEksterni,
        filters: {
          datumOd: dash.period.datumOdEu,
          datumDo: dash.period.datumDoEu,
          filterBy,
          q: searchText
        },
        detail,
        formatEuDateTime: zvop2Service.formatEuDateTime
      });
    } catch (err) {
      return next(err);
    }
  });

  // Varovani vpogled v kartico Gosta ali Osebe / Operaterja (JSON, z obveznim vpisom v KRONOLOGIJA 1919 + GDPR_GOST/GDPR_OSEBA)
  router.get('/:mode/inspect', async (req, res, next) => {
    try {
      const cfg = zvop2Service.getReportModeConfig(req.params.mode);
      if (!cfg) {
        return res.status(404).json({ ok: false, error: 'Neznan ZVOP-2 modul.' });
      }
      await ensureModePrivilege(req, cfg);

      const card = await zvop2Service.inspectSubjectOrOperator(cfg.mode, {
        targetKind: req.query.kind,
        targetId: req.query.id,
        datumOd: req.query.datumOd,
        datumDo: req.query.datumDo,
        user: req.session?.user
      });

      return res.json({ ok: true, ...card });
    } catch (err) {
      if (err.status === 400 || err.status === 403) {
        return res.status(err.status).json({ ok: false, error: err.message });
      }
      return next(err);
    }
  });

  // Izvoz katerekoli ZVOP-2 tabele v .xlsx ali EE8MSWIN1250 .csv (z revizijskim zapisom!)
  router.get('/:mode/export', async (req, res, next) => {
    try {
      const cfg = zvop2Service.getReportModeConfig(req.params.mode);
      if (!cfg) return next();
      await ensureModePrivilege(req, cfg);

      const payload = await zvop2Service.prepareExportDataset(cfg.mode, {
        gridKey: req.query.grid || 'detail',
        format: req.query.format || 'csv',
        datumOd: req.query.datumOd,
        datumDo: req.query.datumDo,
        filterBy: req.query.filterBy || '',
        searchText: req.query.q || '',
        user: req.session?.user
      });

      if (payload.format === 'xlsx') {
        const buf = await rosSkupni.exportService.buildXlsxBuffer({
          sheetName: payload.sheetName,
          headers: payload.headers,
          rows: payload.rows
        });
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${payload.fileName}"`);
        return res.send(buf);
      }

      const csvBuf = rosSkupni.exportService.buildCsvWin1250Buffer({
        headers: payload.headers,
        rows: payload.rows,
        separator: ';'
      });
      res.setHeader('Content-Type', 'text/csv; charset=windows-1250');
      res.setHeader('Content-Disposition', `attachment; filename="${payload.fileName}"`);
      return res.send(csvBuf);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = {
  createZvop2Routes
};
