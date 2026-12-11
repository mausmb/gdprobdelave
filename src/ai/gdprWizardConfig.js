'use strict';

/**
 * Kontekstna konfiguracija AI Wizarda za ROS Web GDPR Obdelave (ZVOP-2).
 */
const gdprWizardConfig = {
  appCode: 'GDPR',
  appName: 'ROS Web GDPR Obdelave',
  screens: [
    {
      id: 'zvop2_his',
      match: /^\/zvop2\/his/i,
      title: 'ZVOP-2 Poročilo (HIS / Gostje — GDPR_HIS)',
      hint: 'Uporabnik pregleduje ZVOP-2 revizijsko sled gostov (GDPR_HIS). Za lokalno filtriranje prikazane tabele na zaslonu uporabi `filtriraj_trenutno_tabelo` oz. `pocisti_filtre_tabele`. Za agregirano analizo obdobja uporabi `povzetek_zvop2_obdobja`.',
      defaultFilterColumn: 'Opis operacije'
    },
    {
      id: 'zvop2_zis',
      match: /^\/zvop2\/zis/i,
      title: 'ZVOP-2 Poročilo ZIS (Zdravstvo — GDPR_ZIS)',
      hint: 'Uporabnik pregleduje ZVOP-2 revizijsko sled zdravstvenega sistema (GDPR_ZIS, vključno z EKSTERNI_ID in PODROCJE). Za lokalno filtriranje prikazane tabele uporabi `filtriraj_trenutno_tabelo`.',
      defaultFilterColumn: 'Opis operacije'
    },
    {
      id: 'zvop2_osebe',
      match: /^\/zvop2\/osebe/i,
      title: 'ZVOP-2 Poročilo osebe (Zaposleni — GDPR_OSEBA)',
      hint: 'Uporabnik pregleduje ZVOP-2 revizijsko sled vpogledov in sprememb podatkov osebja (GDPR_OSEBA). Za lokalno filtriranje uporabi `filtriraj_trenutno_tabelo`.',
      defaultFilterColumn: 'Opis operacije'
    },
    {
      id: 'kronologija',
      match: /^\/kronologija/i,
      title: 'Kronologija ZVOP-2 (OBRAT_ID = 1919, PROJEKT_ID = 97)',
      hint: 'Uporabnik pregleduje revizijsko kronologijo aplikacije GDPR Obdelave.',
      defaultFilterColumn: 'Opis operacije'
    },
    {
      id: 'home',
      match: /^\/$/,
      title: 'Nadzorna plošča ROS GDPR Obdelave',
      hint: 'Uporabnik je na vstopni nadzorni plošči ZVOP-2 poročil.'
    }
  ],
  flows: [
    {
      name: 'Lokalno filtriranje tabele na zaslonu',
      screens: ['zvop2_his', 'zvop2_zis', 'zvop2_osebe', 'kronologija'],
      instruction: 'Uporabi `filtriraj_trenutno_tabelo` za takojšnji filter brez zapuščanja zaslona in `pocisti_filtre_tabele` za izbris filtra.'
    },
    {
      name: 'DPO povzetek obdobja po ZVOP-2',
      screens: ['home', 'zvop2_his', 'zvop2_zis', 'zvop2_osebe'],
      instruction: 'Uporabi `povzetek_zvop2_obdobja` za pregled števila interakcij, najbolj aktivnih izvorov in operaterjev v izbranem obdobju (upošteva pravici GDPRZVOP2 in GDPRZVOP2ZIS).'
    }
  ]
};

module.exports = {
  gdprWizardConfig
};
