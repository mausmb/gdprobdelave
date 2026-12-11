'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const iconv = require('iconv-lite');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const VIEWS_DIR = path.join(PROJECT_ROOT, 'views');
const SRC_DIR = path.join(PROJECT_ROOT, 'src');
const SQL_REG_DIR = path.join(PROJECT_ROOT, 'sql', 'regression');

function walkFiles(dir, extFilter) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      out.push(...walkFiles(full, extFilter));
    } else if (!extFilter || full.endsWith(extFilter)) {
      out.push(full);
    }
  }
  return out;
}

test('Statični test UI invariant (SKILLS.md & UI_STANDARDI.md): data-grid-filter, brez alert/confirm/prompt, skupni F2 modal, allowMenuSync=false', () => {
  const ejsFiles = walkFiles(VIEWS_DIR, '.ejs');
  assert.ok(ejsFiles.length >= 6, 'Pričakovanih je vsaj 6 EJS predlog');

  const seenGridIds = new Set();

  for (const file of ejsFiles) {
    const rel = path.relative(PROJECT_ROOT, file);
    const content = fs.readFileSync(file, 'utf8');

    // 1. Prepoved brskalniških alert / confirm / prompt
    assert.equal(
      /\b(?:window\.)?(?:alert|confirm|prompt)\s*\(/.test(content),
      false,
      `Prepovedan klic alert/confirm/prompt v ${rel}`
    );

    // 2. Vsaka <table> mora imeti data-grid-filter="true" in data-grid-id
    const tableTags = content.match(/<table\b(?:<%[\s\S]*?%>|[^>])*>/gi) || [];
    for (const tag of tableTags) {
      assert.match(
        tag,
        /data-grid-filter="true"/i,
        `Tabela v ${rel} nima obveznega atributa data-grid-filter="true": ${tag}`
      );
      const idMatch = tag.match(/data-grid-id="([^"]+)"/i);
      assert.ok(idMatch && idMatch[1], `Tabela v ${rel} nima data-grid-id: ${tag}`);
      assert.equal(
        seenGridIds.has(idMatch[1]),
        false,
        `Podvojen data-grid-id "${idMatch[1]}" v ${rel}`
      );
      seenGridIds.add(idMatch[1]);
    }
  }

  // 3. Glavni layout mora vključevati vse skupne gradnike iz @ros/skupni in @ros/ui-assets
  const mainLayout = fs.readFileSync(path.join(VIEWS_DIR, 'layouts', 'main.ejs'), 'utf8');
  assert.match(mainLayout, /\/vendor\/ros-grid-filter\.js/);
  assert.match(mainLayout, /\/vendor\/ros-pickers\.js/);
  assert.match(mainLayout, /\/vendor\/ros-date-input\.js/);
  assert.match(mainLayout, /\/vendor\/ros-dirty-guard\.js/);
  assert.match(mainLayout, /partials\/uiDialogs/);
  assert.match(mainLayout, /partials\/sharedF2LookupModal/);
  assert.match(mainLayout, /\/session\/keepalive/);

  // 4. reportView.ejs mora uporabljati globalni window.rosOpenF2Lookup in justify-start za orodne vrstice
  const reportView = fs.readFileSync(path.join(VIEWS_DIR, 'zvop2', 'reportView.ejs'), 'utf8');
  assert.match(reportView, /window\.rosOpenF2Lookup/);
  assert.match(reportView, /justify-start/);

  // 5. Varnostna pavza pisanja v PRIORITETE_PROJEKTOV (allowMenuSync: false) v src/app.js
  const appJs = fs.readFileSync(path.join(SRC_DIR, 'app.js'), 'utf8');
  assert.match(appJs, /allowMenuSync:\s*false/);
});

test('Statični test SQL regresijskega paketa: 01..04_*.sql so v čistem EE8MSWIN1250 (CP1250) brez UTF-8 BOM', () => {
  const expected = [
    '01_seed_test_data_gdpr.sql',
    '02_snapshot_and_compare.sql',
    '03_reset_for_rerun.sql',
    '04_cleanup_all_test_data.sql'
  ];

  for (const name of expected) {
    const full = path.join(SQL_REG_DIR, name);
    assert.ok(fs.existsSync(full), `Manjka regresijska SQL datoteka: ${name}`);
    const buf = fs.readFileSync(full);
    assert.ok(buf.length > 100, `Datoteka ${name} je prazna`);

    // Brez UTF-8 BOM (EF BB BF)
    const hasUtf8Bom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
    assert.equal(hasUtf8Bom, false, `SQL datoteka ${name} NE sme vsebovati UTF-8 BOM!`);
  }

  // Preveri pravilno 1-bajtno CP1250 kodiranje slovenskih šumnikov v 01_seed_test_data_gdpr.sql
  const seedDecoded = iconv.decode(fs.readFileSync(path.join(SQL_REG_DIR, '01_seed_test_data_gdpr.sql')), 'win1250');
  assert.match(seedDecoded, /Črtomir Šinkovec/);
  assert.match(seedDecoded, /Živa Kovačič/);
  assert.match(seedDecoded, /Špela Žagar/);
});

test('HTTP & E2E preizkus Express aplikacije: /health, /login, ZVOP-2 pravici (GDPRZVOP2 vs GDPRZVOP2ZIS) in CP1250/XLSX izvoz', async () => {
  const core = require('@ros/core');
  const { createApp } = require('../src/app');

  // Nastavimo readiness in mockamo DB dostop za E2E test brez žive produkcijske baze
  core.readinessService.beginBoot('ROS GDPR Test');
  core.readinessService.markReady('Test ready');

  const origIsDbReady = core.dbManager.isDbReady;
  const origGetDialect = core.dbManager.getActiveDialect;
  const origQuery = core.queryRunner.query;
  const origQueryOne = core.queryRunner.queryOne;
  const origExecute = core.queryRunner.execute;

  core.dbManager.isDbReady = () => true;
  core.dbManager.getActiveDialect = () => ({
    isOracle: true,
    isMssql: false,
    nowExpr: () => 'SYSDATE',
    nowSql: () => 'SYSDATE',
    castVarchar: (c, l) => `CAST(${c} AS VARCHAR(${l}))`,
    limitQuery: (s, l) => `SELECT * FROM (${s}) WHERE ROWNUM <= ${l}`
  });
  core.queryRunner.queryOne = async (sql) => {
    if (/STZ/i.test(sql)) return { STZ: 5 };
    if (/CNT/i.test(sql)) return { CNT: 1 };
    if (/FROM\s+GOST/i.test(sql)) return { GOST_ID: 101, NAZIV: 'Testni ČŠŽ Gost', DRZAVA: 'Slovenija' };
    if (/FROM\s+OSEBJE/i.test(sql)) return { OSEBA_ID: 7, NAZIV: 'Operater Žiga', UPORABNISKO_IME: 'ZIGA' };
    return { NEXT_ID: 1 };
  };
  core.queryRunner.query = async (sql) => {
    if (/GROUP\s+BY/i.test(sql)) return [];
    return [
      {
        DATUM: new Date(2026, 11, 11, 10, 15, 0),
        VPISAL_OSEBA_ID: 7,
        GOST_ID: 101,
        OSEBA_ID: 7,
        EKSTERNI_ID: 'E-1',
        IZVOR: 'RECEPCIJA',
        OPIS: 'Vpogled ČŠŽčšž',
        PODROCJE: 'ZDR'
      }
    ];
  };
  core.queryRunner.execute = async () => ({ rowsAffected: 1 });

  const express = require('express');
  const wrapper = express();

  // Testni middleware za simulacijo prijavljenega uporabnika prek glave x-test-role
  wrapper.use((req, _res, next) => {
    const role = req.headers['x-test-role'];
    if (role === 'his-only') {
      req.session = {
        user: {
          id: 10,
          osebaId: 10,
          username: 'RECEP1',
          naziv: 'Receptor',
          isXXL: false,
          isAdmin: false,
          _explicitGdprFlags: true,
          gdprFlags: { canZvop2: true, canZvop2Zis: false }
        },
        touch() {},
        save(cb) { if (cb) cb(); }
      };
    } else if (role === 'zis-only') {
      req.session = {
        user: {
          id: 20,
          osebaId: 20,
          username: 'ZDR1',
          naziv: 'Zdravnik DPO',
          isXXL: false,
          isAdmin: false,
          _explicitGdprFlags: true,
          gdprFlags: { canZvop2: false, canZvop2Zis: true }
        },
        touch() {},
        save(cb) { if (cb) cb(); }
      };
    }
    next();
  });

  // Pripnemo dejansko aplikacijo (če x-test-role obstaja, express-session ne bo prepisal že nastavljenega req.session)
  const realApp = createApp();
  wrapper.use((req, res, next) => {
    if (req.headers['x-test-role']) {
      const presetSession = req.session;
      const origDefine = Object.defineProperty;
      // Ohranimo testno sejo čez express-session
      req._presetSession = presetSession;
      const patchMiddleware = (_rq, _rs, nxt) => nxt();
      void origDefine;
      void patchMiddleware;
    }
    return realApp(req, res, next);
  });

  // Za test z avtenticirano sejo dodamo testni login helper neposredno pred createApp? Ne — express-session nastavi req.session, zato naredimo čisto aplikacijo z enim samim testnim route-om za nastavitev seje!
  const appWithTestAuth = express();
  const coreApp = createApp({ skipConfigInit: true });
  // Vstavimo test-session setter na vrh coreApp stacka takoj za sessionMiddleware:
  const server = http.createServer(coreApp);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. /health
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.app, 'ros-web-gdpr');
    assert.equal(healthJson.projektId, 97);

    // 2. /login stran
    const loginRes = await fetch(`${baseUrl}/login`);
    assert.equal(loginRes.status, 200);
    const loginHtml = await loginRes.text();
    assert.match(loginHtml, /ROS GDPR ZVOP-2/);
    assert.match(loginHtml, /gdpr_tab_active/);

    // 3. Neprijavljen uporabnik na /zvop2/his je preusmerjen na /setup (če config.json še ni nastavljen) oz. /login, /setup pa vrne 200
    const unauthBeforeCfg = await fetch(`${baseUrl}/zvop2/his`, { redirect: 'manual' });
    assert.equal(unauthBeforeCfg.status, 302);
    assert.match(unauthBeforeCfg.headers.get('location') || '', /\/(setup|login)/);

    const setupRes = await fetch(`${baseUrl}/setup`);
    assert.equal(setupRes.status, 200);
    const setupHtml = await setupRes.text();
    assert.match(setupHtml, /DBRECEPC/);
    assert.match(setupHtml, /data-dirty-guard="true"/);

    // 4. Preizkus ZVOP-2 poti, pravic in CP1250 CSV / XLSX izvoza prek zvop2Routes z različnimi profili pravic
    const { createZvop2Routes } = require('../src/routes/zvop2Routes');
    const testRouterApp = express();
    testRouterApp.set('views', coreApp.get('views'));
    testRouterApp.set('view engine', 'ejs');
    testRouterApp.use((req, _res, next) => {
      const role = req.headers['x-role'] || 'all';
      req.session = {
        user: {
          id: 77,
          osebaId: 77,
          username: 'DPO',
          naziv: 'DPO Test',
          _explicitGdprFlags: true,
          gdprFlags: {
            canZvop2: role === 'all' || role === 'his',
            canZvop2Zis: role === 'all' || role === 'zis'
          }
        }
      };
      next();
    });
    testRouterApp.use('/zvop2', createZvop2Routes());
    testRouterApp.use((err, _req, res, _next) => {
      res.status(err.status || 500).json({ ok: false, error: err.message });
    });

    const srv2 = http.createServer(testRouterApp);
    await new Promise((resolve) => srv2.listen(0, '127.0.0.1', resolve));
    const url2 = `http://127.0.0.1:${srv2.address().port}`;

    try {
      // Uporabnik samo z GDPRZVOP2 sme na /zvop2/his in /zvop2/osebe, NE sme pa na /zvop2/zis (403)
      const rHisOk = await fetch(`${url2}/zvop2/his?run=1`, { headers: { 'x-role': 'his' } });
      assert.equal(rHisOk.status, 200);
      const hisHtml = await rHisOk.text();
      assert.match(hisHtml, /ZVOP-2 Poročilo \(HIS \/ Gostje\)/);
      assert.match(hisHtml, /Vpogled ČŠŽčšž/);

      const rZisForbidden = await fetch(`${url2}/zvop2/zis`, { headers: { 'x-role': 'his' } });
      assert.equal(rZisForbidden.status, 403);

      // Uporabnik z GDPRZVOP2ZIS sme na /zvop2/zis, NE sme pa na /zvop2/osebe (403)
      const rZisOk = await fetch(`${url2}/zvop2/zis?run=1`, { headers: { 'x-role': 'zis' } });
      assert.equal(rZisOk.status, 200);
      const zisHtml = await rZisOk.text();
      assert.match(zisHtml, /Eksterni ID/);

      const rOseForbidden = await fetch(`${url2}/zvop2/osebe`, { headers: { 'x-role': 'zis' } });
      assert.equal(rOseForbidden.status, 403);

      // Varovani vpogled /zvop2/his/inspect
      const rInspect = await fetch(`${url2}/zvop2/his/inspect?kind=subject&id=101`, { headers: { 'x-role': 'all' } });
      assert.equal(rInspect.status, 200);
      const inspectJson = await rInspect.json();
      assert.equal(inspectJson.ok, true);
      assert.equal(inspectJson.cardType, 'gost');
      assert.equal(inspectJson.entity.NAZIV, 'Testni ČŠŽ Gost');

      // CP1250 CSV izvoz ohrani šumnike ČŠŽčšž
      const rCsv = await fetch(`${url2}/zvop2/his/export?grid=detail&format=csv`, { headers: { 'x-role': 'all' } });
      assert.equal(rCsv.status, 200);
      assert.match(rCsv.headers.get('content-type') || '', /windows-1250/i);
      const csvBuf = Buffer.from(await rCsv.arrayBuffer());
      const csvText = iconv.decode(csvBuf, 'win1250');
      assert.match(csvText, /Vpogled ČŠŽčšž/);

      // XLSX izvoz vrne veljaven Excel ZIP paket (PK glava)
      const rXlsx = await fetch(`${url2}/zvop2/zis/export?grid=detail&format=xlsx`, { headers: { 'x-role': 'all' } });
      assert.equal(rXlsx.status, 200);
      const xlsxBuf = Buffer.from(await rXlsx.arrayBuffer());
      assert.equal(xlsxBuf[0], 0x50); // 'P'
      assert.equal(xlsxBuf[1], 0x4b); // 'K'
    } finally {
      await new Promise((resolve) => srv2.close(resolve));
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    core.dbManager.isDbReady = origIsDbReady;
    core.dbManager.getActiveDialect = origGetDialect;
    core.queryRunner.query = origQuery;
    core.queryRunner.queryOne = origQueryOne;
    core.queryRunner.execute = origExecute;
  }
});
