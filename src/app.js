'use strict';

const path = require('path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const compression = require('compression');
const ejs = require('ejs');
const {
  localConfig,
  dbManager,
  iniService,
  queryRunner,
  seqService,
  privilegeService,
  authMiddleware,
  sessionMiddleware,
  kronologijaService,
  readinessService,
  errorHandler,
  securityMiddleware
} = require('@ros/core');
const rosSkupni = require('@ros/skupni');
const rosUiAssets = require('@ros/ui-assets');
const rosAiAssistant = require('@ros/ai-assistant');

const { initGdprConfig } = require('./config/bootConfig');
const {
  GDPR_PRIVILEGE_KEYS,
  filterMenuForUser,
  getMenuDefinitionsForPrioritete
} = require('./config/menuConfig');
const setupRoutes = require('./routes/setupRoutes');
const { createZvop2Routes } = require('./routes/zvop2Routes');
const { gdprWizardConfig } = require('./ai/gdprWizardConfig');
const {
  GDPR_AI_SYSTEM_PROMPT,
  GDPR_TRANSCRIBE_PROMPT,
  GDPR_QUICK_PROMPTS,
  formatGdprScreenContext,
  authorizeGdprTool,
  getGdprAiTools
} = require('./services/aiGdprTools');

const GDPR_PRIV_CACHE_TTL_MS = 30_000;

const LOCAL_SIFRANTI_SLUGS = ['osebje', 'drzave', 'poste', 'regije'];
function getLocalSifrantBySlug(slug) {
  const def = rosSkupni.getSharedSifrantBySlug(slug);
  if (!def) return null;
  if (!LOCAL_SIFRANTI_SLUGS.includes(def.slug)) return null;
  return { ...def, db: 'DBRECEPC' };
}
function getAllLocalSifrantiDefs() {
  return LOCAL_SIFRANTI_SLUGS.map((s) => getLocalSifrantBySlug(s)).filter(Boolean);
}

async function resolveUserGdprFlags(user, options = {}) {
  if (!user) return { canZvop2: false, canZvop2Zis: false };
  if (user._explicitGdprFlags && user.gdprFlags) {
    return user.gdprFlags;
  }

  const now = Date.now();
  if (!options.forceRefresh && user._gdprFlagsLoadedAt && now - user._gdprFlagsLoadedAt < GDPR_PRIV_CACHE_TTL_MS && user.gdprFlags) {
    return user.gdprFlags;
  }

  const isXXL = Boolean(user.isAdmin || user.isXXL);
  const params = iniService.getParams() || {};
  const projektId = Number(params.projektNo || 97);
  const osebaId = Number(user.osebaId || user.operaterId || user.id || 0);

  let flags = {
    canZvop2: isXXL,
    canZvop2Zis: isXXL
  };

  if (dbManager.isDbReady() && osebaId > 0) {
    try {
      const vars = await privilegeService.readProjectPrivilegeVariables(
        osebaId,
        {
          canZvop2: { key: GDPR_PRIVILEGE_KEYS.ZVOP2, defaultAllowed: false, xxlValue: true },
          canZvop2Zis: { key: GDPR_PRIVILEGE_KEYS.ZVOP2_ZIS, defaultAllowed: false, xxlValue: true }
        },
        {
          projektId,
          isXXL,
          params,
          uporabimPrioritete: params.uporabimPrioritete !== false
        }
      );
      flags = {
        canZvop2: Boolean(vars.canZvop2),
        canZvop2Zis: Boolean(vars.canZvop2Zis)
      };
    } catch (_) {}
  } else if (params.uporabimPrioritete === false) {
    flags = { canZvop2: true, canZvop2Zis: true };
  }

  user.gdprFlags = flags;
  user._gdprFlagsLoadedAt = now;
  return flags;
}

function createApp(options = {}) {
  if (!options.skipConfigInit) {
    initGdprConfig();
  }

  const app = express();
  const viewsRoot = path.join(__dirname, '..', 'views');
  const viewRoots = [viewsRoot, rosSkupni.VIEWS_DIR, rosAiAssistant.VIEWS_DIR];
  const layoutFile = path.join(viewsRoot, 'layouts', 'main.ejs');

  app.set('trust proxy', 1);
  app.set('views', viewRoots);
  app.set('view engine', 'ejs');
  app.set('view cache', false);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: false,
      strictTransportSecurity: false
    })
  );
  app.use(securityMiddleware.createSecurityHeadersMiddleware());
  app.use(securityMiddleware.createLoginRateLimiter());
  app.use(compression());
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));
  app.use(express.json({ limit: '15mb' }));

  // Offline UI knjižnice (@ros/ui-assets + @ros/ai-assistant)
  app.use('/vendor', express.static(rosUiAssets.VENDOR_DIR));
  app.use('/vendor/ai', express.static(rosAiAssistant.PUBLIC_DIR));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  // Trajne seje + Keep-Alive + Idle Timeout
  const appSessionMiddleware = sessionMiddleware.createSessionMiddleware({
    session,
    cookieName: 'gdpr.sid'
  });
  app.use(appSessionMiddleware);
  app.use(sessionMiddleware.enforceIdleTimeout);

  // Layout middleware (razen auth/*, setup/*, layout: false, hx-request)
  app.use((req, res, next) => {
    const origRender = res.render.bind(res);
    res.render = (view, renderOpts = {}, cb) => {
      const opts = { ...renderOpts };
      const skipLayout =
        opts.layout === false ||
        Boolean(req.headers['hx-request']) ||
        String(view).startsWith('auth/') ||
        String(view).startsWith('setup/');
      if (skipLayout) {
        return origRender(view, opts, cb);
      }
      return origRender(view, opts, (err, bodyHtml) => {
        if (err) {
          if (cb) return cb(err);
          return next(err);
        }
        const layoutLocals = {
          ...res.locals,
          ...opts,
          body: bodyHtml
        };
        ejs.renderFile(layoutFile, layoutLocals, { views: viewRoots }, (lErr, fullHtml) => {
          if (lErr) {
            if (cb) return cb(lErr);
            return next(lErr);
          }
          if (cb) return cb(null, fullHtml);
          return res.send(fullHtml);
        });
      });
    };
    next();
  });

  // Globalne spremenljivke in osvežitev GDPR pravic za EJS
  app.use(async (req, res, next) => {
    try {
      const user = req.session?.user || null;
      const gdprFlags = user ? await resolveUserGdprFlags(user) : { canZvop2: false, canZvop2Zis: false };
      res.locals.user = user;
      res.locals.currentUser = user;
      res.locals.gdprFlags = gdprFlags;
      res.locals.currentPath = req.path;
      res.locals.currentUrl = req.originalUrl;
      res.locals.basePath = localConfig.getBasePath() || '';
      res.locals.sidebarMenu = filterMenuForUser(user, gdprFlags);
      res.locals.dbStatuses = dbManager.getPoolStatus();
      const iniParams = iniService.getParams() || {};
      res.locals.iniParams = iniParams;
      res.locals.aiAssistantEnabled = rosAiAssistant.isAiFeatureEnabled({
        envKey: 'GDPR_AI_ENABLED',
        iniParamKey: 'chatbotPanelEnabled',
        getIniParams: iniService.getParams,
        getConfig: localConfig.loadConfig,
        defaultEnabled: true
      });
      res.locals.aiAssistantConfigured = Boolean(
        rosAiAssistant.resolveGeminiApiKey({ getConfig: localConfig.loadConfig })
      );
      res.locals.aiQuickPrompts = GDPR_QUICK_PROMPTS;
      res.locals.aiAllowModelSwitch = true;
      return next();
    } catch (err) {
      return next(err);
    }
  });

  // Healthcheck in readiness status (/api/ready za zaslon "Nalaganje aplikacije…")
  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      app: 'ros-web-gdpr',
      projektId: Number(iniService.getParams()?.projektNo || 97),
      configured: localConfig.isConfigured(),
      dbReady: dbManager.isDbReady(),
      dbType: dbManager.getDbType(),
      pools: dbManager.getPoolStatus(),
      timestamp: new Date().toISOString()
    });
  });
  app.get('/api/ready', (_req, res) => {
    const st = readinessService.getReadinessStatus({ requireDb: true });
    res.status(st.ready ? 200 : 503).json(st);
  });

  // Setup čarovnik za DBRECEPC
  app.use('/setup', setupRoutes);

  // Enotna prijava, menjava gesla, odjava in Keep-Alive (@ros/skupni)
  app.use(
    '/',
    rosSkupni.createSharedAuthRoutes({
      appBadge: 'ROS GDPR ZVOP-2',
      appTitle: 'Prijava — ROS Web GDPR Obdelave',
      appSubtitle: 'Revizijska poročila in sledljivost dostopov po ZVOP-2 (HIS, ZIS, Osebe)',
      defaultRedirect: '/',
      tabStorageKey: 'gdpr_tab_active',
      onAfterLogin: async ({ user }) => {
        if (user) {
          user.profileVersion = 3;
          await resolveUserGdprFlags(user, { forceRefresh: true });
        }
      }
    })
  );

  // Vse ostale poti zahtevajo prijavo in pripravljenost baze
  app.use(authMiddleware.requireAuth);
  app.use(readinessService.createReadinessMiddleware({ appTitle: 'ROS GDPR Obdelave', requireDb: true }));

  // Skupni F2 iskalniki (@ros/skupni: /lookup/*)
  app.use(
    '/lookup',
    rosSkupni.createSkupniLookupRoutes({
      queryRunner,
      defaultDb: 'DBRECEPC',
      authDb: 'DBRECEPC',
      getIniParams: iniService.getParams
    })
  );

  // Skupni šifranti na DBRECEPC + F2 modal endpoint (/sifranti/api/lookup/:type)
  const sifrantiService = rosSkupni.createSharedSifrantiService({
    getDefBySlug: getLocalSifrantBySlug,
    defaultDb: 'DBRECEPC',
    seqService,
    logKronologija: kronologijaService.logKronologija
  });

  app.use(
    '/sifranti',
    rosSkupni.createSharedSifrantiRoutes({
      service: sifrantiService,
      getDefBySlug: getLocalSifrantBySlug,
      getAllDefinitions: getAllLocalSifrantiDefs,
      projektIdResolver: () => Number(iniService.getParams()?.projektNo || 97),
      prioriteteDb: 'DBRECEPC',
      basePath: '/sifranti',
      overviewTitle: 'Povezani šifranti (DBRECEPC)',
      overviewSubtitle: 'Osebje, Države, Pošte in Regije'
    })
  );

  // Naslovna stran (vstopna ZVOP-2 nadzorna plošča glede na dodeljene pravice)
  app.get('/', (_req, res) => {
    res.render('dashboard/home', {
      title: 'ROS GDPR Obdelave — ZVOP-2 Nadzorna plošča'
    });
  });

  // ZVOP-2 moduli: /zvop2/his, /zvop2/zis, /zvop2/osebe
  app.use('/zvop2', createZvop2Routes({ resolveUserGdprFlags }));

  // Kronologija projekta 97 / obrata 1919
  app.get('/kronologija', async (req, res) => {
    const today = new Date();
    const defOdDate = new Date(today.getTime() - 7 * 24 * 3600 * 1000);
    const fmtEu = (d) =>
      `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
    const parseInputDate = (val, fallbackDate) => {
      const s = String(val || '').trim();
      const eu = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
      if (eu) {
        const dt = new Date(Number(eu[3]), Number(eu[2]) - 1, Number(eu[1]));
        if (!Number.isNaN(dt.getTime())) return dt;
      }
      const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (iso) {
        const dt = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
        if (!Number.isNaN(dt.getTime())) return dt;
      }
      return fallbackDate;
    };

    const dtOdObj = parseInputDate(req.query.datumOd, defOdDate);
    const dtDoObj = parseInputDate(req.query.datumDo, today);
    const datumOd = fmtEu(dtOdObj);
    const datumDo = fmtEu(dtDoObj);
    const q = String(req.query.q || '').trim();
    const samo1919 = req.query.vsiObrati === '1' ? false : true;
    const params = iniService.getParams() || {};
    const projektId = Number(params.projektNo || 97);
    const kronologDb = String(params.kronologDbName || 'DBRECEPC').trim().toUpperCase() || 'DBRECEPC';

    let rows = [];
    let error = null;
    try {
      const dialect = dbManager.getActiveDialect();
      const binds = {
        dtOd: new Date(dtOdObj.getFullYear(), dtOdObj.getMonth(), dtOdObj.getDate(), 0, 0, 0),
        dtDo: new Date(dtDoObj.getFullYear(), dtDoObj.getMonth(), dtDoObj.getDate(), 23, 59, 59)
      };
      const where = ['K.DATUM_URA >= :dtOd', 'K.DATUM_URA <= :dtDo'];
      if (samo1919) {
        where.push('(K.PROJEKT_ID = :projektId OR K.OBRAT_ID = 1919)');
        binds.projektId = projektId;
      }
      if (q) {
        binds.qLike = `%${q}%`;
        where.push("UPPER(COALESCE(K.OPIS_OPERACIJE, '')) LIKE UPPER(:qLike)");
      }
      const sql = dialect.limitQuery(
        `SELECT K.KRONOLOG_AI, K.DATUM_URA, K.OSEBA_ID, O.NAZIV AS OSEBA_NAZIV, K.OBRAT_ID, K.PROJEKT_ID, K.OPIS_OPERACIJE
         FROM KRONOLOGIJA K
         LEFT JOIN OSEBJE O ON O.OSEBA_ID = K.OSEBA_ID
         WHERE ${where.join(' AND ')}
         ORDER BY K.DATUM_URA DESC, K.KRONOLOG_AI DESC`,
        500
      );
      rows = await queryRunner.query(sql, binds, { db: kronologDb, skipAudit: true });
    } catch (err) {
      error = err.message;
    }

    res.render('kronologija/index', {
      title: 'Kronologija ZVOP-2 — ROS GDPR Obdelave',
      rows,
      filters: { datumOd, datumDo, q, projektId, samo1919 },
      error
    });
  });

  // Skupni AI DPO pomočnik (@ros/ai-assistant)
  const logGdprAiTurn = async ({ user, inputType, prompt, toolLogs }) => {
    const toolsStr = (toolLogs || []).map((t) => `${t.name}:${t.ok ? 'OK' : 'ERR'}`).join(',');
    const opis = `GDPR AI [${inputType}]${toolsStr ? ` (${toolsStr})` : ''}: ${String(prompt || '').slice(0, 140)}`;
    await kronologijaService.logKronologija({
      osebaId: user?.osebaId || user?.id || 0,
      obratId: 1919,
      opis: opis.slice(0, 240),
      force: true
    }).catch(() => {});
  };

  const gdprTutorialDocsDirs = [path.resolve(__dirname, '..', 'docs', 'navodila', 'gdpr')];
  const gdprWizard = rosAiAssistant.createAiWizardEngine(gdprWizardConfig);
  const gdprAiTools = [
    ...getGdprAiTools({ resolveUserGdprFlags }),
    ...rosAiAssistant.createTutorialAiTools({
      docsDirs: gdprTutorialDocsDirs,
      appName: 'ROS Web GDPR Obdelave',
      matchScreenFn: gdprWizard.matchScreen
    })
  ];

  app.use(
    '/ai',
    rosAiAssistant.createAiRoutes({
      appName: 'ros-web-gdpr',
      envKey: 'GDPR_AI_ENABLED',
      iniParamKey: 'chatbotPanelEnabled',
      defaultEnabled: true,
      getConfig: localConfig.loadConfig,
      getIniParams: iniService.getParams,
      liveSupported: true,
      systemPrompt: () => rosAiAssistant.aiRulesService.resolveSystemPrompt('GDPR', GDPR_AI_SYSTEM_PROMPT),
      transcribeContextPrompt: GDPR_TRANSCRIBE_PROMPT,
      formatScreenContext: formatGdprScreenContext,
      tutorialDocsDirs: gdprTutorialDocsDirs,
      getTools: () => gdprAiTools,
      authorizeTool: (ctx) => authorizeGdprTool({ ...ctx, resolveUserGdprFlags }),
      requireAuth: authMiddleware.requireAuth,
      logTurn: logGdprAiTurn,
      enableDecisionRouter: true,
      decisionIntents: {
        gdpr_report: 'Priprava in pregled ZVOP-2 revizijskih poročil (GDPR_HIS, GDPR_ZIS, GDPR_OSEBA)',
        privacy_policy: 'Vprašanja o ZVOP-2 pravilih, revizijskih sledeh, dostopih in zaščiti osebnih podatkov',
        help_tutorial: 'Navodila za uporabo aplikacije ROS GDPR Obdelave in filtrov',
        out_of_scope: 'Nepovezana tema, zahteva po razkritju surovih osebnih podatkov ali poskus zlorabe'
      }
    })
  );

  app.attachAiLive = (httpServer) =>
    rosAiAssistant.attachAiLiveServer({
      server: httpServer,
      getBasePath: () => localConfig.getBasePath() || '',
      sessionMiddleware: appSessionMiddleware,
      isFeatureEnabled: () =>
        rosAiAssistant.isAiFeatureEnabled({
          envKey: 'GDPR_AI_ENABLED',
          iniParamKey: 'chatbotPanelEnabled',
          getIniParams: iniService.getParams,
          getConfig: localConfig.loadConfig,
          defaultEnabled: true
        }),
      resolveApiKey: () => rosAiAssistant.resolveGeminiApiKey({ getConfig: localConfig.loadConfig }),
      getConfig: localConfig.loadConfig,
      getIniParams: iniService.getParams,
      systemPrompt: () => rosAiAssistant.aiRulesService.resolveSystemPrompt('GDPR', GDPR_AI_SYSTEM_PROMPT),
      formatScreenContext: formatGdprScreenContext,
      getTools: () => gdprAiTools,
      authorizeTool: (ctx) => authorizeGdprTool({ ...ctx, resolveUserGdprFlags }),
      logTurn: logGdprAiTurn
    });

  // Admin poti (samo XXL / Admin, allowMenuSync = false!)
  const requireAdmin = (req, _res, next) => {
    const u = req.session?.user;
    if (u && (u.isAdmin || u.isXXL)) return next();
    const err = new Error('Dostop do skrbniških nastavitev je dovoljen samo skrbnikom (XXL).');
    err.status = 403;
    return next(err);
  };

  app.use(
    '/admin/ini',
    requireAdmin,
    rosSkupni.createSharedIniRoutes({
      appTitle: 'ROS Web GDPR Obdelave',
      basePath: '/admin/ini',
      tableName: 'GDPRINI',
      setupUrl: '/setup'
    })
  );

  app.use(
    '/admin/prioritete',
    requireAdmin,
    rosSkupni.createSharedPrioriteteRoutes({
      appTitle: 'ROS Web GDPR Obdelave',
      basePath: '/admin/prioritete',
      authDb: 'DBRECEPC',
      allowMenuSync: false,
      getProjektId: () => Number(iniService.getParams()?.projektNo || 97),
      menuDefinitions: getMenuDefinitionsForPrioritete()
    })
  );

  app.use(
    '/admin/ai-pravila',
    requireAdmin,
    rosAiAssistant.createSharedAiAdminRoutes({
      appCode: 'GDPR',
      appTitle: 'ROS Web GDPR Obdelave',
      basePath: '/admin/ai-pravila',
      systemPrompt: GDPR_AI_SYSTEM_PROMPT,
      wizardConfig: gdprWizardConfig,
      tutorialDocsDirs: gdprTutorialDocsDirs,
      getTools: () => gdprAiTools
    })
  );

  // 404
  app.use((req, res) => {
    res.status(404).render('errors/404', { title: 'Stran ne obstaja', url: req.originalUrl });
  });

  // Globalni error handler
  app.use(errorHandler.createErrorHandler({ homeHref: '/' }));

  return app;
}

module.exports = {
  createApp,
  resolveUserGdprFlags
};
