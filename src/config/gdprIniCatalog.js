'use strict';

/**
 * Katalog INI parametrov aplikacije GDPR_OBDELAVE (po zgledu Globals.pas in GDPR.ini / GDPR_MSSQL.ini).
 * Privzeta tabela v bazi DBRECEPC: GDPRINI (sekvenca SEQ_GDPRINI_ID).
 */
const GDPR_INI_CATALOG = [
  { sekcija: 'PRIORITETE', kljuc: 'ŠTEVILKA PROJEKTA', vrednost: '97', tip: 'INT', opis: 'Šifra projekta GDPR_OBDELAVE v tabelah PRIORITETE_* in KRONOLOGIJA' },
  { sekcija: 'PRIORITETE', kljuc: 'UPORABIM PRIORITETE', vrednost: '1', tip: 'BOOL', opis: 'Preverjanje pravic GDPRZVOP2 in GDPRZVOP2ZIS v PRIORITETE_OSEBJA / PRIORITETE_SKUPINE' },
  { sekcija: 'PARAMETRI', kljuc: 'globalizvor', vrednost: 'GDPR', tip: 'STRING', opis: 'Oznaka izvora pri revizijskem zapisu v GDPR_GOST in GDPR_OSEBA' },
  { sekcija: 'PARAMETRI', kljuc: 'KronologdbName', vrednost: 'DBRECEPC', tip: 'STRING', opis: 'Logična baza za tabelo KRONOLOGIJA (privzeto DBRECEPC)' },
  { sekcija: 'PARAMETRI', kljuc: 'TabelaAIKronolog', vrednost: 'KRONOLOG_AI', tip: 'STRING', opis: 'Ime sekvence (Oracle) ali števčne tabele (MS SQL: AIKRONOLOG) za KRONOLOGIJA' },
  { sekcija: 'PARAMETRI', kljuc: 'PISIDNEVNIK', vrednost: '1', tip: 'BOOL', opis: 'Zapisovanje poslovne in revizijske kronologije v KRONOLOGIJA (OBRAT_ID=1919)' },
  { sekcija: 'PARAMETRI', kljuc: 'geslomix', vrednost: '0', tip: 'BOOL', opis: 'Kompleksnost gesel pri menjavi gesla' },
  { sekcija: 'PARAMETRI', kljuc: 'geslodolzina', vrednost: '5', tip: 'INT', opis: 'Najmanjša dolžina gesla operaterja (privzeto 5 iz Globals.pas)' },
  { sekcija: 'PARAMETRI', kljuc: 'geslozgodovina', vrednost: '1', tip: 'BOOL', opis: 'Preverjanje zgodovine gesel v OSEBJE_GESLA' },
  { sekcija: 'PARAMETRI', kljuc: 'ADprijava', vrednost: '0', tip: 'BOOL', opis: 'Prijava prek Active Directory (LDAP / LDAPS)' },
  { sekcija: 'PARAMETRI', kljuc: 'ADnaziv', vrednost: '', tip: 'STRING', opis: 'Domenski naziv Active Directory' },
  { sekcija: 'AD_WEB', kljuc: 'AD_LDAP_URL', vrednost: '', tip: 'STRING', opis: 'LDAP/LDAPS naslov AD strežnika' },
  { sekcija: 'AD_WEB', kljuc: 'AD_UPN_SUFFIX', vrednost: '', tip: 'STRING', opis: 'UPN pripona za AD bind (npr. @firma.si)' },
  { sekcija: 'AD_WEB', kljuc: 'AD_TLS_REJECT_UNAUTH', vrednost: '1', tip: 'BOOL', opis: 'Strogo preverjanje AD TLS certifikata' },
  { sekcija: 'DIAGNOSTIKA', kljuc: 'DEBUGLEVEL', vrednost: '0', tip: 'INT', opis: 'Stopnja kronologije: 0=osnovno, 1=UI/akcije, 2=polni SQL trace' },
  { sekcija: 'WEB', kljuc: 'SESSION_TIMEOUT_MIN', vrednost: '480', tip: 'INT', opis: 'Potek neaktivne spletne seje v minutah' },
  { sekcija: 'WEB', kljuc: 'CHATBOT_PANEL_ENABLED', vrednost: '1', tip: 'BOOL', opis: 'Prikaz desnega predala za AI DPO pomočnika' },
  { sekcija: 'WEB', kljuc: 'MAX_DETAIL_ROWS', vrednost: '5000', tip: 'INT', opis: 'Največje število vrstic pri enem prikazu podrobne ZVOP-2 tabele' }
];

function mapGdprParams(g, setupId) {
  const gesloDolzina = Number(g('PARAMETRI', 'geslodolzina', 5));
  const projektFromPrio = Number(g('PRIORITETE', 'ŠTEVILKA PROJEKTA', 97));
  const projektFromParam = Number(g('PARAMETRI', 'ŠTEVILKA PROJEKTA', projektFromPrio || 97));
  const projektNo = projektFromParam || projektFromPrio || 97;

  return {
    setupId: Number(setupId || 0),
    projektNo,
    uporabimPrioritete: Boolean(g('PRIORITETE', 'UPORABIM PRIORITETE', true)),
    globalIzvor: String(g('PARAMETRI', 'globalizvor', 'GDPR')).trim() || 'GDPR',
    kronologDbName: String(g('PARAMETRI', 'KronologdbName', 'DBRECEPC')).trim().toUpperCase() || 'DBRECEPC',
    tabelaAiKronolog: String(g('PARAMETRI', 'TabelaAIKronolog', 'KRONOLOG_AI')).trim() || 'KRONOLOG_AI',
    pisiDnevnik: Boolean(g('PARAMETRI', 'PISIDNEVNIK', true)),
    gesloMix: Boolean(g('PARAMETRI', 'geslomix', false)),
    gesloDolzina,
    minDolzinaGesla: gesloDolzina,
    gesloZgodovina: Boolean(g('PARAMETRI', 'geslozgodovina', true)),
    adPrijava: Boolean(g('PARAMETRI', 'ADprijava', false)),
    adNaziv: String(g('PARAMETRI', 'ADnaziv', '')).trim(),
    debugLevel: Number(g('DIAGNOSTIKA', 'DEBUGLEVEL', 0)),
    sessionTimeoutMin: Number(g('WEB', 'SESSION_TIMEOUT_MIN', 480)),
    chatbotPanelEnabled: Boolean(g('WEB', 'CHATBOT_PANEL_ENABLED', true)),
    maxDetailRows: Math.max(100, Number(g('WEB', 'MAX_DETAIL_ROWS', 5000)) || 5000)
  };
}

module.exports = {
  GDPR_INI_CATALOG,
  mapGdprParams
};
