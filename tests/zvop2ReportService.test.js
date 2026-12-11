'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const zvop2Service = require('../src/services/zvop2ReportService');

function createMockDeps() {
  const executedQueries = [];
  const kronologijaLogs = [];
  const gdprGostLogs = [];
  const gdprOsebaLogs = [];

  const mockDialect = {
    isOracle: true,
    isMssql: false,
    castVarchar: (col, len) => `CAST(${col} AS VARCHAR(${len}))`,
    limitQuery: (sql, lim) => `SELECT * FROM (${sql}) WHERE ROWNUM <= ${lim}`
  };

  const queryRunner = {
    async queryOne(sql, binds) {
      executedQueries.push({ type: 'one', sql, binds });
      if (/COUNT\(\*\)\s+AS\s+STZ/i.test(sql)) {
        return { STZ: 42 };
      }
      if (/COUNT\(\*\)\s+AS\s+CNT/i.test(sql)) {
        return { CNT: 2 };
      }
      if (/FROM\s+GOST\s+G/i.test(sql)) {
        return {
          GOST_ID: binds.gostId,
          NAZIV: 'Črtomir Šinkovec',
          EMSO: '0101980500123',
          DAT_ROJSTVA: new Date(1980, 0, 1),
          ZZZSSTEV: '045123456',
          DRZAVA: 'Slovenija',
          SPOL: 'M',
          NAS_ULICA: 'Župančičeva 12',
          NAS_POSTA: '1000',
          NAS_KRAJ: 'Ljubljana',
          TEL: '041123456',
          FAX: '',
          EMAIL: 'crtomir@example.si'
        };
      }
      if (/FROM\s+OSEBJE/i.test(sql)) {
        return {
          OSEBA_ID: binds.osebaId,
          NAZIV: 'Špela Žagar',
          KNJIG_SIFRA: 'K10',
          UPORABNISKO_IME: 'SPELAZ',
          ODDELEK: 'Recepcija',
          EMAIL: 'spela@hotel.si',
          V_UPORABI: 1
        };
      }
      return null;
    },
    async query(sql, binds) {
      executedQueries.push({ type: 'many', sql, binds });
      if (/GROUP\s+BY\s+G\.VPISAL_OSEBA_ID/i.test(sql)) {
        return [
          { VPISAL_OSEBA_ID: 7, VPISAL_NAZIV: 'Špela Žagar', STEVILO: 30 },
          { VPISAL_OSEBA_ID: null, VPISAL_NAZIV: null, STEVILO: 12 }
        ];
      }
      if (/GROUP\s+BY\s+EKSTERNI_ID/i.test(sql)) {
        return [
          { EKSTERNI_ID: 'ZIS-900', STEVILO: 9 },
          { EKSTERNI_ID: null, STEVILO: 3 }
        ];
      }
      if (/GROUP\s+BY\s+CAST\(IZVOR/i.test(sql)) {
        return [{ IZVOR: 'RECEPCIJA', STEVILO: 42 }];
      }
      if (/GROUP\s+BY\s+(GOST_ID|OSEBA_ID)/i.test(sql)) {
        const col = /OSEBA_ID/i.test(sql) ? 'OSEBA_ID' : 'GOST_ID';
        return [{ SUBJECT_ID: 10001, [col]: 10001, STEVILO: 15 }];
      }
      return [
        {
          DATUM: new Date(2026, 11, 11, 14, 30, 0),
          VPISAL_OSEBA_ID: 7,
          GOST_ID: 10001,
          OSEBA_ID: 55,
          EKSTERNI_ID: 'ZIS-900',
          IZVOR: 'RECEPCIJA',
          OPIS: 'Vpogled podatkov ČŠŽ',
          PODROCJE: 'AMBULANTA'
        },
        {
          DATUM: new Date(2026, 11, 11, 12, 0, 0),
          VPISAL_OSEBA_ID: null,
          GOST_ID: 10002,
          OSEBA_ID: 56,
          EKSTERNI_ID: null,
          IZVOR: 'SISTEM',
          OPIS: 'Avtomatska obdelava',
          PODROCJE: 'LAB'
        }
      ];
    }
  };

  const dbManager = {
    getActiveDialect: () => mockDialect
  };

  const iniService = {
    getParams: () => ({
      projektNo: 97,
      globalIzvor: 'GDPR',
      maxDetailRows: 5000
    })
  };

  const kronologijaService = {
    async logKronologija(entry) {
      kronologijaLogs.push(entry);
      return true;
    }
  };

  const gdprService = {
    async logGdprGost(osebaId, gostId, opis, izvor, vo) {
      gdprGostLogs.push({ osebaId, gostId, opis, izvor, vo });
      return true;
    },
    async logGdprOseba(osebaId, zaOsebaId, opis, izvor, vo) {
      gdprOsebaLogs.push({ osebaId, zaOsebaId, opis, izvor, vo });
      return true;
    }
  };

  return {
    deps: { queryRunner, dbManager, iniService, kronologijaService, gdprService },
    executedQueries,
    kronologijaLogs,
    gdprGostLogs,
    gdprOsebaLogs
  };
}

test('parseZvop2Period podpira EU format dd.mm.yyyy, 00:00:01..23:59:59 in zamenjavo obrnjenih datumov', () => {
  const p = zvop2Service.parseZvop2Period('11.12.2026', '05.12.2026');
  assert.equal(p.datumOdEu, '05.12.2026');
  assert.equal(p.datumDoEu, '11.12.2026');
  assert.equal(p.datOd.getHours(), 0);
  assert.equal(p.datOd.getMinutes(), 0);
  assert.equal(p.datOd.getSeconds(), 1);
  assert.equal(p.datDo.getHours(), 23);
  assert.equal(p.datDo.getMinutes(), 59);
  assert.equal(p.datDo.getSeconds(), 59);
});

test('buildDetailFilterClause 100-% ohranja Delphi PostaviIskanje semantiko (vključno z -1 za NULL)', () => {
  const hisCfg = zvop2Service.getReportModeConfig('his');
  const zisCfg = zvop2Service.getReportModeConfig('zis');
  const oseCfg = zvop2Service.getReportModeConfig('osebe');

  // 1. Prazno iskalno polje ob vklopljenem Vpisal -> VPISAL_OSEBA_ID IS NULL (Delphi VPISAL_ID := -1)
  const fVpisalNull = zvop2Service.buildDetailFilterClause(hisCfg, { filterBy: 'vpisal', searchText: '' });
  assert.ok(fVpisalNull.where.includes('VPISAL_OSEBA_ID IS NULL'));

  // 2. Številčni Vpisal
  const fVpisalId = zvop2Service.buildDetailFilterClause(hisCfg, { filterBy: 'vpisal', searchText: '14' });
  assert.ok(fVpisalId.where.includes('VPISAL_OSEBA_ID = :vpisalId'));
  assert.equal(fVpisalId.binds.vpisalId, 14);

  // 3. Prazno polje ob vklopljenem Eksterni ID v ZIS -> EKSTERNI_ID IS NULL (Delphi EKSTERNI_ID := '-1')
  const fEkstNull = zvop2Service.buildDetailFilterClause(zisCfg, { filterBy: 'eksterni', searchText: '' });
  assert.ok(fEkstNull.where.includes('EKSTERNI_ID IS NULL'));

  const fEkstVal = zvop2Service.buildDetailFilterClause(zisCfg, { filterBy: 'eksterni', searchText: 'EXT-77' });
  assert.ok(fEkstVal.where.includes('EKSTERNI_ID = :eksterniId'));
  assert.equal(fEkstVal.binds.eksterniId, 'EXT-77');

  // 4. Oseba_Id filter v Poročilo osebe
  const fOseba = zvop2Service.buildDetailFilterClause(oseCfg, { filterBy: 'subject', searchText: '25' });
  assert.ok(fOseba.where.includes('OSEBA_ID = :subjectId'));
  assert.equal(fOseba.binds.subjectId, 25);

  // 5. Neveljavna neštevilčna šifra vrne čist status 400 (namesto EConvertError)
  assert.throws(
    () => zvop2Service.buildDetailFilterClause(hisCfg, { filterBy: 'subject', searchText: 'abc' }),
    (err) => err.status === 400
  );
});

test('inspectSubjectOrOperator zapiše pravilno dvojno revizijsko sled (ad 2: Osebe -> GDPR_OSEBA, ad 3: brez sqlRezerv)', async () => {
  const mock = createMockDeps();
  const user = { osebaId: 99, naziv: 'DPO Revizor' };

  // A) Vpogled v GOST v HIS -> KRONOLOGIJA (1919, projekt 97) + GDPR_GOST, brez GDPR_REZERVACIJA
  const gostCard = await zvop2Service.inspectSubjectOrOperator(
    'his',
    { targetKind: 'subject', targetId: 10001, datumOd: '10.12.2026', datumDo: '11.12.2026', user },
    mock.deps
  );
  assert.equal(gostCard.cardType, 'gost');
  assert.equal(gostCard.entity.NAZIV, 'Črtomir Šinkovec');
  assert.equal(gostCard.entity.DAT_ROJSTVA_EU, '01.01.1980');
  assert.equal(mock.gdprGostLogs.length, 1);
  assert.equal(mock.gdprGostLogs[0].gostId, 10001);
  assert.equal(mock.gdprGostLogs[0].izvor, 'GDPR');
  assert.equal(mock.kronologijaLogs.length, 1);
  assert.equal(mock.kronologijaLogs[0].obratId, 1919);
  assert.equal(mock.kronologijaLogs[0].projektId, 97);
  assert.equal(
    mock.executedQueries.some((q) => /GDPR_REZERVACIJA/i.test(q.sql)),
    false,
    'Po odločitvi ad 3 se poizvedba GDPR_REZERVACIJA ne izvaja'
  );

  // B) Vpogled v ciljno OSEBA_ID v modulu Poročilo osebe -> piše v GDPR_OSEBA (popravek ad 2!), NE v GDPR_GOST
  const osebaCard = await zvop2Service.inspectSubjectOrOperator(
    'osebe',
    { targetKind: 'subject', targetId: 55, datumOd: '10.12.2026', datumDo: '11.12.2026', user },
    mock.deps
  );
  assert.equal(osebaCard.cardType, 'oseba');
  assert.equal(osebaCard.entity.NAZIV, 'Špela Žagar');
  assert.equal(mock.gdprGostLogs.length, 1, 'Vpogled v osebo ne sme pisati v GDPR_GOST');
  assert.equal(mock.gdprOsebaLogs.length, 1, 'Vpogled v osebo mora pisati v GDPR_OSEBA');
  assert.equal(mock.gdprOsebaLogs[0].zaOsebaId, 55);
  assert.equal(mock.gdprOsebaLogs[0].osebaId, 99);
});

test('prepareExportDataset generira pravilne Delphi nazive datotek in zapiše revizijsko sled ob izvozu', async () => {
  const mock = createMockDeps();
  const user = { osebaId: 99 };

  const hisDetailExp = await zvop2Service.prepareExportDataset(
    'his',
    { gridKey: 'detail', format: 'csv', datumOd: '10.12.2026', datumDo: '11.12.2026', user },
    mock.deps
  );
  assert.match(hisDetailExp.fileName, /^frmZvop2_ZVP2AN_CSV_\d{8}\.csv$/);
  assert.deepEqual(hisDetailExp.headers, ['DATUM', 'VPISAL_OSEBA_ID', 'GOST_ID', 'IZVOR', 'OPIS']);
  assert.equal(mock.gdprGostLogs.length, 1);
  assert.equal(mock.gdprGostLogs[0].gostId, 0);

  const zisEkstExp = await zvop2Service.prepareExportDataset(
    'zis',
    { gridKey: 'perEksterni', format: 'xlsx', datumOd: '10.12.2026', datumDo: '11.12.2026', user },
    mock.deps
  );
  assert.match(zisEkstExp.fileName, /^frmZvop2Zis_ZVP2ZISEKST_XLSX_\d{8}\.xlsx$/);
  assert.deepEqual(zisEkstExp.headers, ['EKSTERNI_ID', 'STEVILO']);
  assert.equal(mock.gdprGostLogs.length, 2, 'Izvoz Eksterni ID v ZIS mora zabeležiti tudi GDPR_GOST (GOST_ID=0)');

  const osebeDetailExp = await zvop2Service.prepareExportDataset(
    'osebe',
    { gridKey: 'detail', format: 'csv', datumOd: '10.12.2026', datumDo: '11.12.2026', user },
    mock.deps
  );
  assert.match(osebeDetailExp.fileName, /^frmZvop2Osebe_ZVP2AN_CSV_\d{8}\.csv$/);
  assert.equal(mock.gdprOsebaLogs.length, 1);
  assert.equal(mock.gdprOsebaLogs[0].zaOsebaId, 0);
});
