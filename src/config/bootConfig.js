'use strict';

const path = require('path');
const { localConfig, initCore } = require('@ros/core');
const { GDPR_INI_CATALOG, mapGdprParams } = require('./gdprIniCatalog');

const GDPR_CONFIG_DIR = path.resolve(__dirname, '..', '..', 'config');

function initGdprConfig() {
  const paths = localConfig.configureAppConfig({
    configDir: GDPR_CONFIG_DIR,
    configPath: path.join(GDPR_CONFIG_DIR, 'config.json'),
    templatePath: path.join(GDPR_CONFIG_DIR, 'config.template.json'),
    defaultPort: 3035
  });

  initCore({
    authDb: 'DBRECEPC',
    dataDb: 'DBRECEPC',
    prioriteteDb: 'DBRECEPC',
    iniTable: 'GDPRINI',
    iniSeq: 'SEQ_GDPRINI_ID',
    setupIdKey: 'gdprSetupId',
    kronologijaTable: 'KRONOLOGIJA',
    kronologijaSeq: 'KRONOLOG_AI',
    kronologijaProjektId: 97,
    kronologijaObratId: 1919,
    defaultProjektId: 97,
    defaultObratId: 1919,
    defaultIniCatalog: GDPR_INI_CATALOG,
    paramsMapper: mapGdprParams,
    allowedSequences: [
      'SEQ_GDPRINI_ID',
      'KRONOLOG_AI',
      'AIKRONOLOG',
      'GDPR_AI',
      'OSEBA_ID',
      'DRZAVA_ID',
      'REGIJA_ID'
    ]
  });

  return paths;
}

module.exports = {
  GDPR_CONFIG_DIR,
  GDPR_INI_CATALOG,
  mapGdprParams,
  initGdprConfig
};
