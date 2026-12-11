'use strict';

const { queryRunner, dbManager, iniService, kronologijaService, gdprService } = require('@ros/core');

/**
 * Konfiguracija 3 ZVOP-2 revizijskih modulov (100-% skladno z Delphi FormZvop2, FormZvop2Zis, FormZvop2Osebe).
 */
const REPORT_MODES = {
  his: {
    mode: 'his',
    slug: 'his',
    title: 'ZVOP-2 Poročilo (HIS / Gostje)',
    subtitle: 'Revizijska sled vpogledov in obdelav osebnih podatkov gostov v gostinsko-hotelskem sistemu (GDPR_HIS)',
    delphiFormName: 'frmZvop2',
    kronologPrefix: 'GDPR ZVOP2',
    privilegeKey: 'GDPRZVOP2',
    table: 'GDPR_HIS',
    subjectCol: 'GOST_ID',
    subjectLabel: 'Gost_Id',
    subjectHeader: 'Gost ID',
    subjectType: 'gost',
    cardButtonLabel: 'Gost/Oseba',
    hasEksterni: false,
    detailColumns: [
      { key: 'DATUM', label: 'Datum in ura', type: 'datetime' },
      { key: 'VPISAL_OSEBA_ID', label: 'Vpisal (ID)', type: 'int' },
      { key: 'GOST_ID', label: 'Gost ID', type: 'int' },
      { key: 'IZVOR', label: 'Izvor', type: 'text' },
      { key: 'OPIS', label: 'Opis operacije', type: 'text' }
    ],
    exportPrefixes: {
      perSubject: 'frmZvop2_ZVP2GOST',
      perVpisal: 'frmZvop2_ZVP2VPISAL',
      perIzvor: 'frmZvop2_ZVP2IZV',
      detail: 'frmZvop2_ZVP2AN'
    }
  },
  zis: {
    mode: 'zis',
    slug: 'zis',
    title: 'ZVOP-2 Poročilo ZIS (Zdravstvo)',
    subtitle: 'Revizijska sled vpogledov in obdelav v zdravstvenem informacijskem sistemu (GDPR_ZIS)',
    delphiFormName: 'frmZvop2Zis',
    kronologPrefix: 'GDPR ZVOP2 ZIS',
    privilegeKey: 'GDPRZVOP2ZIS',
    table: 'GDPR_ZIS',
    subjectCol: 'GOST_ID',
    subjectLabel: 'Gost_Id',
    subjectHeader: 'Gost ID',
    subjectType: 'gost',
    cardButtonLabel: 'Gost/Oseba',
    hasEksterni: true,
    detailColumns: [
      { key: 'DATUM', label: 'Datum in ura', type: 'datetime' },
      { key: 'VPISAL_OSEBA_ID', label: 'Vpisal (ID)', type: 'int' },
      { key: 'GOST_ID', label: 'Gost ID', type: 'int' },
      { key: 'EKSTERNI_ID', label: 'Eksterni ID', type: 'text' },
      { key: 'IZVOR', label: 'Izvor', type: 'text' },
      { key: 'OPIS', label: 'Opis operacije', type: 'text' },
      { key: 'PODROCJE', label: 'Področje', type: 'text' }
    ],
    exportPrefixes: {
      perSubject: 'frmZvop2Zis_ZVP2GOSTZIS',
      perVpisal: 'frmZvop2Zis_ZVP2VPISALZIS',
      perIzvor: 'frmZvop2Zis_ZVP2IZVZIS',
      perEksterni: 'frmZvop2Zis_ZVP2ZISEKST',
      detail: 'frmZvop2Zis_ZVP2ANZIS'
    }
  },
  osebe: {
    mode: 'osebe',
    slug: 'osebe',
    title: 'ZVOP-2 Poročilo osebe (Zaposleni / Operaterji)',
    subtitle: 'Revizijska sled vpogledov in obdelav podatkov zaposlenih in uporabnikov (GDPR_OSEBA)',
    delphiFormName: 'frmZvop2Osebe',
    kronologPrefix: 'GDPR ZVOP2 osebe',
    privilegeKey: 'GDPRZVOP2',
    table: 'GDPR_OSEBA',
    subjectCol: 'OSEBA_ID',
    subjectLabel: 'Oseba_Id',
    subjectHeader: 'Oseba ID',
    subjectType: 'oseba',
    cardButtonLabel: 'Oseba',
    hasEksterni: false,
    detailColumns: [
      { key: 'DATUM', label: 'Datum in ura', type: 'datetime' },
      { key: 'VPISAL_OSEBA_ID', label: 'Vpisal (ID)', type: 'int' },
      { key: 'OSEBA_ID', label: 'Oseba ID', type: 'int' },
      { key: 'IZVOR', label: 'Izvor', type: 'text' },
      { key: 'OPIS', label: 'Opis operacije', type: 'text' }
    ],
    exportPrefixes: {
      perSubject: 'frmZvop2Osebe_ZVP2OSEBE',
      perVpisal: 'frmZvop2Osebe_ZVP2VPISAL',
      perIzvor: 'frmZvop2Osebe_ZVP2IZV',
      detail: 'frmZvop2Osebe_ZVP2AN'
    }
  }
};

function getReportModeConfig(mode) {
  const key = String(mode || '').trim().toLowerCase();
  return REPORT_MODES[key] || null;
}

function formatEuDate(dateObj) {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

function formatEuDateTime(dateObj) {
  if (!dateObj) return '';
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (Number.isNaN(d.getTime())) return String(dateObj);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatCompactFileDate(dateObj = new Date()) {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}${pad(d.getMonth() + 1)}${d.getFullYear()}`;
}

/**
 * Parsira datum iz EU zapisa `dd.mm.yyyy` (ali ISO `yyyy-mm-dd`) v lokalni JS Date.
 * Privzeto kot v Delphiju FormCreate: dtOd = danes - 1 (00:00:01), dtDo = danes (23:59:59).
 */
function parseZvop2Period(rawOd, rawDo, now = new Date()) {
  const parseSingle = (raw, fallback) => {
    const s = String(raw || '').trim();
    const eu = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (eu) {
      const y = Number(eu[3]);
      const m = Number(eu[2]);
      const day = Number(eu[1]);
      const dt = new Date(y, m - 1, day);
      if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === day) {
        return dt;
      }
    }
    const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (iso) {
      const y = Number(iso[1]);
      const m = Number(iso[2]);
      const day = Number(iso[3]);
      const dt = new Date(y, m - 1, day);
      if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === day) {
        return dt;
      }
    }
    return fallback;
  };

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);

  let odBase = parseSingle(rawOd, yesterday);
  let doBase = parseSingle(rawDo, today);
  if (odBase.getTime() > doBase.getTime()) {
    const tmp = odBase;
    odBase = doBase;
    doBase = tmp;
  }

  // Enako kot Delphi: dtOd.Time := 00:00:01, dtDo.Time := 23:59:59
  const datOd = new Date(odBase.getFullYear(), odBase.getMonth(), odBase.getDate(), 0, 0, 1);
  const datDo = new Date(doBase.getFullYear(), doBase.getMonth(), doBase.getDate(), 23, 59, 59);

  return {
    datOd,
    datDo,
    datumOdEu: formatEuDate(datOd),
    datumDoEu: formatEuDate(datDo),
    dtOdText: formatEuDateTime(datOd),
    dtDoText: formatEuDateTime(datDo)
  };
}

function getAuditContext(deps = {}) {
  const ini = (deps.iniService || iniService).getParams?.() || {};
  return {
    projektNo: Number(ini.projektNo || 97),
    globalIzvor: String(ini.globalIzvor || 'GDPR').trim() || 'GDPR',
    maxDetailRows: Math.max(100, Number(ini.maxDetailRows || 5000) || 5000)
  };
}

async function writeKronologija1919(osebaId, opis, deps = {}) {
  const krono = deps.kronologijaService || kronologijaService;
  const { projektNo } = getAuditContext(deps);
  try {
    await krono.logKronologija({
      osebaId: Number(osebaId || 0),
      obratId: 1919,
      projektId: projektNo,
      opis,
      force: true
    });
  } catch (_) {}
}

/**
 * Naloži zgornjo nadzorno ploščo obdobja (btnOdpriClick v Delphiju):
 * - STZ (skupno število interakcij)
 * - perSubject (GOST_ID ali OSEBA_ID + STEVILO)
 * - perVpisal (VPISAL_OSEBA_ID + STEVILO)
 * - perIzvor (CAST(IZVOR AS VARCHAR(15)) + STEVILO)
 * - perEksterni (samo za ZIS: EKSTERNI_ID + STEVILO)
 */
async function loadPeriodDashboard(mode, { datumOd, datumDo, user, skipAuditLog = false } = {}, deps = {}) {
  const cfg = getReportModeConfig(mode);
  if (!cfg) throw new Error(`Neznan ZVOP-2 modul: ${mode}`);

  const qr = deps.queryRunner || queryRunner;
  const dialect = (deps.dbManager || dbManager).getActiveDialect();
  const period = parseZvop2Period(datumOd, datumDo);
  const binds = { datOd: period.datOd, datDo: period.datDo };
  const izvorExpr = dialect.castVarchar('IZVOR', 15);

  const queries = [
    qr.queryOne(
      `SELECT COUNT(*) AS STZ
       FROM ${cfg.table}
       WHERE DATUM >= :datOd AND DATUM <= :datDo`,
      binds,
      { db: 'DBRECEPC', skipAudit: true }
    ),
    qr.query(
      `SELECT ${cfg.subjectCol} AS SUBJECT_ID, ${cfg.subjectCol}, COUNT(${cfg.subjectCol}) AS STEVILO
       FROM ${cfg.table}
       WHERE DATUM >= :datOd AND DATUM <= :datDo
       GROUP BY ${cfg.subjectCol}
       ORDER BY COUNT(${cfg.subjectCol}) DESC`,
      binds,
      { db: 'DBRECEPC', skipAudit: true }
    ),
    qr.query(
      `SELECT G.VPISAL_OSEBA_ID, O.NAZIV AS VPISAL_NAZIV, COUNT(*) AS STEVILO
       FROM ${cfg.table} G
       LEFT JOIN OSEBJE O ON O.OSEBA_ID = G.VPISAL_OSEBA_ID
       WHERE G.DATUM >= :datOd AND G.DATUM <= :datDo
       GROUP BY G.VPISAL_OSEBA_ID, O.NAZIV
       ORDER BY COUNT(*) DESC`,
      binds,
      { db: 'DBRECEPC', skipAudit: true }
    ),
    qr.query(
      `SELECT ${izvorExpr} AS IZVOR, COUNT(${cfg.subjectCol}) AS STEVILO
       FROM ${cfg.table}
       WHERE DATUM >= :datOd AND DATUM <= :datDo
       GROUP BY ${izvorExpr}
       ORDER BY COUNT(${cfg.subjectCol}) DESC`,
      binds,
      { db: 'DBRECEPC', skipAudit: true }
    )
  ];

  if (cfg.hasEksterni) {
    queries.push(
      qr.query(
        `SELECT EKSTERNI_ID, COUNT(*) AS STEVILO
         FROM ${cfg.table}
         WHERE DATUM >= :datOd AND DATUM <= :datDo
         GROUP BY EKSTERNI_ID
         ORDER BY COUNT(EKSTERNI_ID) DESC`,
        binds,
        { db: 'DBRECEPC', skipAudit: true }
      )
    );
  }

  const [stzRow, perSubject, perVpisal, perIzvor, perEksterni = []] = await Promise.all(queries);

  if (!skipAuditLog) {
    const osebaId = Number(user?.osebaId || user?.id || 0);
    await writeKronologija1919(
      osebaId,
      `${cfg.kronologPrefix} pregled od: ${period.dtOdText} do: ${period.dtDoText}`,
      deps
    );
  }

  return {
    cfg,
    period,
    totalInteractions: Number(stzRow?.STZ || 0),
    perSubject,
    perVpisal,
    perIzvor,
    perEksterni
  };
}

/**
 * Sestavi WHERE pogoje za podrobno poizvedbo sqlPodatki (100-% skladno z Delphi PostaviIskanje):
 * - filterBy = 'subject' (Gost_Id / Oseba_Id):
 *     q === '-1' -> SUBJECT_COL IS NULL
 *     q !== ''   -> SUBJECT_COL = :subjectId (številčni ID)
 *     q === ''   -> brez dodatnega pogoja (vrne vse v obdobju)
 * - filterBy = 'vpisal' (Vpisal):
 *     q === '' ali q === '-1' -> VPISAL_OSEBA_ID IS NULL (Delphi: VPISAL_ID := -1)
 *     q !== ''                -> VPISAL_OSEBA_ID = :vpisalId
 * - filterBy = 'eksterni' (samo ZIS — Eksterni ID):
 *     q === '' ali q === '-1' -> EKSTERNI_ID IS NULL (Delphi: EKSTERNI_ID := '-1')
 *     q !== ''                -> EKSTERNI_ID = :eksterniId
 */
function buildDetailFilterClause(cfg, { filterBy = '', searchText = '' } = {}) {
  const mode = String(filterBy || '').trim().toLowerCase();
  const q = String(searchText ?? '').trim();
  const where = ['DATUM >= :datOd', 'DATUM <= :datDo'];
  const binds = {};

  if (mode === 'subject') {
    if (q === '-1') {
      where.push(`${cfg.subjectCol} IS NULL`);
    } else if (q !== '') {
      if (!/^-?\d+$/.test(q)) {
        const err = new Error(`Šifra (${cfg.subjectLabel}) mora biti cela številka.`);
        err.status = 400;
        throw err;
      }
      binds.subjectId = Number(q);
      where.push(`${cfg.subjectCol} = :subjectId`);
    }
  } else if (mode === 'vpisal') {
    if (q === '' || q === '-1') {
      where.push('VPISAL_OSEBA_ID IS NULL');
    } else {
      if (!/^-?\d+$/.test(q)) {
        const err = new Error('Šifra operaterja (Vpisal) mora biti cela številka (ali uporabite F2 iskalnik).');
        err.status = 400;
        throw err;
      }
      binds.vpisalId = Number(q);
      where.push('VPISAL_OSEBA_ID = :vpisalId');
    }
  } else if (mode === 'eksterni' && cfg.hasEksterni) {
    if (q === '' || q === '-1') {
      where.push('EKSTERNI_ID IS NULL');
    } else {
      binds.eksterniId = q;
      where.push('EKSTERNI_ID = :eksterniId');
    }
  }

  return { filterBy: mode, searchText: q, where, binds };
}

/**
 * Izvede podrobno iskanje v GDPR_HIS, GDPR_ZIS ali GDPR_OSEBA (PostaviIskanje v Delphiju).
 */
async function searchDetailRecords(
  mode,
  { datumOd, datumDo, filterBy = '', searchText = '', limit = null, user, skipAuditLog = false } = {},
  deps = {}
) {
  const cfg = getReportModeConfig(mode);
  if (!cfg) throw new Error(`Neznan ZVOP-2 modul: ${mode}`);

  const qr = deps.queryRunner || queryRunner;
  const dialect = (deps.dbManager || dbManager).getActiveDialect();
  const { maxDetailRows } = getAuditContext(deps);
  const period = parseZvop2Period(datumOd, datumDo);
  const filter = buildDetailFilterClause(cfg, { filterBy, searchText });

  const selectCols = cfg.detailColumns.map((c) => c.key).join(', ');
  const allBinds = {
    datOd: period.datOd,
    datDo: period.datDo,
    ...filter.binds
  };

  const baseSql = `SELECT ${selectCols}
    FROM ${cfg.table}
    WHERE ${filter.where.join(' AND ')}
    ORDER BY DATUM DESC`;

  const effectiveLimit = limit === 0 ? 0 : Number(limit || maxDetailRows);
  const finalSql = effectiveLimit > 0 ? dialect.limitQuery(baseSql, effectiveLimit) : baseSql;

  const [rows, countRow] = await Promise.all([
    qr.query(finalSql, allBinds, { db: 'DBRECEPC', skipAudit: true }),
    qr.queryOne(
      `SELECT COUNT(*) AS CNT FROM ${cfg.table} WHERE ${filter.where.join(' AND ')}`,
      allBinds,
      { db: 'DBRECEPC', skipAudit: true }
    )
  ]);

  if (!skipAuditLog) {
    const osebaId = Number(user?.osebaId || user?.id || 0);
    await writeKronologija1919(
      osebaId,
      `${cfg.kronologPrefix} od: ${period.dtOdText} do: ${period.dtDoText} iskanje po: ${filter.searchText}`,
      deps
    );
  }

  const totalMatching = Number(countRow?.CNT ?? rows.length);

  return {
    cfg,
    period,
    filterBy: filter.filterBy,
    searchText: filter.searchText,
    rows,
    totalMatching,
    truncated: totalMatching > rows.length
  };
}

/**
 * Varovani vpogled v osebne podatke Gosta ali Osebe / Operaterja (btnGostiClick v Delphiju).
 * Dosledno zapiše dvojno revizijsko sled:
 * - KRONOLOGIJA (OBRAT_ID = 1919, PROJEKT_ID = 97)
 * - GDPR_GOST (pri vpogledu v GOST_ID) oz. GDPR_OSEBA (pri vpogledu v OSEBA_ID ali VPISAL_OSEBA_ID — potrjen popravek ad 2!)
 */
async function inspectSubjectOrOperator(
  mode,
  { targetKind, targetId, datumOd, datumDo, user } = {},
  deps = {}
) {
  const cfg = getReportModeConfig(mode);
  if (!cfg) throw new Error(`Neznan ZVOP-2 modul: ${mode}`);

  const idNum = Number(targetId);
  if (!Number.isFinite(idNum) || idNum <= 0) {
    const err = new Error('Izbrani zapis nima veljavne številčne šifre za vpogled.');
    err.status = 400;
    throw err;
  }

  const qr = deps.queryRunner || queryRunner;
  const gdpr = deps.gdprService || gdprService;
  const period = parseZvop2Period(datumOd, datumDo);
  const { globalIzvor } = getAuditContext(deps);
  const operaterId = Number(user?.osebaId || user?.id || 0);
  const kind = String(targetKind || '').trim().toLowerCase();

  // 1) Vpogled v operaterja (Vpisal) ali v ciljno osebo v modulu 'osebe'
  if (kind === 'vpisal' || cfg.subjectType === 'oseba') {
    const oseba = await qr.queryOne(
      `SELECT OSEBA_ID, NAZIV, KNJIG_SIFRA, UPORABNISKO_IME, ODDELEK, EMAIL, V_UPORABI
       FROM OSEBJE
       WHERE OSEBA_ID = :osebaId`,
      { osebaId: idNum },
      { db: 'DBRECEPC', skipAudit: true }
    );

    const auditDesc = `Vpogled podatkov GDPR btnGostiClick ${cfg.delphiFormName}`;
    await gdpr.logGdprOseba(operaterId, idNum, auditDesc, globalIzvor, 1);
    await writeKronologija1919(
      operaterId,
      `${cfg.kronologPrefix} od: ${period.dtOdText} do: ${period.dtDoText} ${kind === 'vpisal' ? 'VPISAL_ID' : 'OSEBA_ID'}: ${idNum}`,
      deps
    );

    return {
      cardType: 'oseba',
      roleLabel: kind === 'vpisal' ? 'Operater vpogleda / spremembe (Vpisal)' : 'Zaposleni / Oseba',
      found: Boolean(oseba),
      entity: oseba || { OSEBA_ID: idNum }
    };
  }

  // 2) Vpogled v gosta (GOST LEFT OUTER JOIN DRZAVA — brez sqlRezerv po potrditvi ad 3 = NE)
  const gost = await qr.queryOne(
    `SELECT
       G.GOST_ID,
       G.NAZIV AS NAZIV,
       G.EMSO,
       G.DAT_ROJSTVA,
       G.ZZZSSTEV,
       D.NAZIV AS DRZAVA,
       G.SPOL,
       G.NAS_ULICA,
       G.NAS_POSTA,
       G.NAS_KRAJ,
       G.TEL,
       G.FAX,
       G.EMAIL
     FROM GOST G
     LEFT OUTER JOIN DRZAVA D ON G.DRZAVA_ID = D.DRZAVA_ID
     WHERE G.GOST_ID = :gostId`,
    { gostId: idNum },
    { db: 'DBRECEPC', skipAudit: true }
  );

  const auditDesc = `Vpogled podatkov GDPR btnGostiClick ${cfg.delphiFormName}`;
  await writeKronologija1919(
    operaterId,
    `${cfg.kronologPrefix} od: ${period.dtOdText} do: ${period.dtDoText} GOST_ID: ${idNum}`,
    deps
  );
  await gdpr.logGdprGost(operaterId, idNum, auditDesc, globalIzvor, 1);

  return {
    cardType: 'gost',
    roleLabel: 'Podatki gosta (ZVOP-2 vpogled)',
    found: Boolean(gost),
    entity: gost
      ? {
          ...gost,
          DAT_ROJSTVA_EU: gost.DAT_ROJSTVA ? formatEuDate(gost.DAT_ROJSTVA) : ''
        }
      : { GOST_ID: idNum }
  };
}

/**
 * Pripravi glave, vrstice, ime datoteke in zapiše obvezno ZVOP-2 revizijsko sled ob izvozu katerekoli tabele.
 */
async function prepareExportDataset(
  mode,
  { gridKey, format = 'csv', datumOd, datumDo, filterBy = '', searchText = '', user } = {},
  deps = {}
) {
  const cfg = getReportModeConfig(mode);
  if (!cfg) throw new Error(`Neznan ZVOP-2 modul: ${mode}`);

  const gdpr = deps.gdprService || gdprService;
  const { globalIzvor } = getAuditContext(deps);
  const operaterId = Number(user?.osebaId || user?.id || 0);
  const cleanGrid = String(gridKey || 'detail').trim();
  const ext = String(format || 'csv').toLowerCase() === 'xlsx' ? 'xlsx' : 'csv';
  const fileDate = formatCompactFileDate(new Date());

  let headers = [];
  let rows = [];
  let prefix = cfg.exportPrefixes.detail;
  let period;

  if (cleanGrid === 'detail') {
    const res = await searchDetailRecords(
      mode,
      { datumOd, datumDo, filterBy, searchText, limit: 0, user, skipAuditLog: true },
      deps
    );
    period = res.period;
    headers = cfg.detailColumns.map((c) => c.key);
    rows = res.rows.map((r) =>
      cfg.detailColumns.map((c) => (c.type === 'datetime' ? formatEuDateTime(r[c.key]) : (r[c.key] ?? '')))
    );
    prefix = cfg.exportPrefixes.detail;

    const exportMsg = `${cfg.kronologPrefix} EXPORT od: ${period.dtOdText} do: ${period.dtDoText} st:${rows.length}`;
    await writeKronologija1919(operaterId, exportMsg, deps);
    if (cfg.subjectType === 'oseba') {
      await gdpr.logGdprOseba(operaterId, 0, `Vpogled podatkov  ${exportMsg}`, globalIzvor, 1);
    } else {
      await gdpr.logGdprGost(operaterId, 0, `Vpogled podatkov  ${exportMsg}`, globalIzvor, 1);
    }
  } else {
    const dash = await loadPeriodDashboard(mode, { datumOd, datumDo, user, skipAuditLog: true }, deps);
    period = dash.period;

    if (cleanGrid === 'perSubject') {
      prefix = cfg.exportPrefixes.perSubject;
      headers = [cfg.subjectCol, 'STEVILO'];
      rows = dash.perSubject.map((r) => [r[cfg.subjectCol] ?? r.SUBJECT_ID ?? '', Number(r.STEVILO || 0)]);
    } else if (cleanGrid === 'perVpisal') {
      prefix = cfg.exportPrefixes.perVpisal;
      headers = ['VPISAL_OSEBA_ID', 'VPISAL_NAZIV', 'STEVILO'];
      rows = dash.perVpisal.map((r) => [r.VPISAL_OSEBA_ID ?? '', r.VPISAL_NAZIV ?? '', Number(r.STEVILO || 0)]);
    } else if (cleanGrid === 'perIzvor') {
      prefix = cfg.exportPrefixes.perIzvor;
      headers = ['IZVOR', 'STEVILO'];
      rows = dash.perIzvor.map((r) => [r.IZVOR ?? '', Number(r.STEVILO || 0)]);
    } else if (cleanGrid === 'perEksterni' && cfg.hasEksterni) {
      prefix = cfg.exportPrefixes.perEksterni;
      headers = ['EKSTERNI_ID', 'STEVILO'];
      rows = dash.perEksterni.map((r) => [r.EKSTERNI_ID ?? '', Number(r.STEVILO || 0)]);
      const ekstMsg = `GDPR ZVOP2 ZIS EXPORT EKSTERNIH ID od: ${period.dtOdText} do: ${period.dtDoText} st:${rows.length}`;
      await gdpr.logGdprGost(operaterId, 0, `Vpogled podatkov  ${ekstMsg}`, globalIzvor, 1);
    } else {
      const err = new Error(`Neznana tabela za izvoz: ${cleanGrid}`);
      err.status = 400;
      throw err;
    }

    await writeKronologija1919(
      operaterId,
      `${cfg.kronologPrefix} EXPORT (${cleanGrid}) od: ${period.dtOdText} do: ${period.dtDoText} st:${rows.length}`,
      deps
    );
  }

  const fileName = `${prefix}_${ext.toUpperCase()}_${fileDate}.${ext}`;

  return {
    fileName,
    sheetName: cfg.delphiFormName,
    headers,
    rows,
    format: ext
  };
}

module.exports = {
  REPORT_MODES,
  getReportModeConfig,
  formatEuDate,
  formatEuDateTime,
  parseZvop2Period,
  buildDetailFilterClause,
  loadPeriodDashboard,
  searchDetailRecords,
  inspectSubjectOrOperator,
  prepareExportDataset
};
