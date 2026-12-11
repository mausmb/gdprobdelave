'use strict';

const { SIFRANTI_PRIVILEGE_KEYS } = require('@ros/skupni');

/**
 * Definicija levega menija aplikacije ROS Web GDPR Obdelave
 * po zgledu Delphi formMain.pas / formMain.dfm (kategorija 'GDPR ZVOP2':
 * Poročilo, Poročilo ZIS, Poročilo osebe) + Kronologija, Skupni šifranti in Admin.
 *
 * Pravici iz PRIORITETE_* (PROJEKT_ID = 97):
 * - GDPRZVOP2    -> Poročilo (HIS / Gostje) in Poročilo osebe
 * - GDPRZVOP2ZIS -> Poročilo ZIS (Zdravstvo)
 */
const GDPR_PRIVILEGE_KEYS = {
  ZVOP2: 'GDPRZVOP2',
  ZVOP2_ZIS: 'GDPRZVOP2ZIS'
};

const SIDEBAR_MENU_GROUPS = [
  {
    menuKey: 'mnuPregled',
    label: 'Pregled',
    icon: '🏠',
    defaultOpen: true,
    items: [
      {
        menuKey: 'mnuDomov',
        label: 'Nadzorna plošča',
        href: '/',
        exact: true,
        alwaysVisible: true
      }
    ]
  },
  {
    menuKey: 'mnuGdprZvop2',
    label: 'GDPR ZVOP2',
    icon: '🛡️',
    defaultOpen: true,
    items: [
      {
        menuKey: 'AZvop2Daily',
        label: 'Poročilo (HIS / Gostje)',
        href: '/zvop2/his',
        privilegeVar: GDPR_PRIVILEGE_KEYS.ZVOP2
      },
      {
        menuKey: 'AZvop2ZIS',
        label: 'Poročilo ZIS',
        href: '/zvop2/zis',
        privilegeVar: GDPR_PRIVILEGE_KEYS.ZVOP2_ZIS
      },
      {
        menuKey: 'AZvop2Osebe',
        label: 'Poročilo osebe',
        href: '/zvop2/osebe',
        privilegeVar: GDPR_PRIVILEGE_KEYS.ZVOP2
      }
    ]
  },
  {
    menuKey: 'mnuRevizijaInSifranti',
    label: 'Revizija & Šifranti',
    icon: '📜',
    defaultOpen: true,
    items: [
      {
        menuKey: 'mnuKronologija',
        label: 'Kronologija (1919)',
        href: '/kronologija',
        alwaysVisible: true
      },
      {
        menuKey: 'mnuSifrantiOsebje',
        label: 'Osebje (šifrant)',
        href: '/sifranti/osebje',
        requiresAdmin: true
      },
      {
        menuKey: 'mnuSifrantiDrzave',
        label: 'Države (šifrant)',
        href: '/sifranti/drzave',
        requiresAdmin: true
      },
      {
        menuKey: 'mnuSifrantiPoste',
        label: 'Pošte (šifrant)',
        href: '/sifranti/poste',
        requiresAdmin: true
      }
    ]
  },
  {
    menuKey: 'mnuSetup',
    label: 'SetUp / Admin',
    icon: '⚙️',
    requiresAdmin: true,
    items: [
      { menuKey: 'mnuAdminIni', label: 'INI nastavitve (GDPRINI)', href: '/admin/ini', requiresAdmin: true },
      { menuKey: 'mnuAdminPrioritete', label: 'Prioritete (Projekt 97)', href: '/admin/prioritete', requiresAdmin: true },
      { menuKey: 'mnuAdminAiPravila', label: 'AI Pravila', href: '/admin/ai-pravila', requiresAdmin: true },
      { menuKey: 'mnuAdminSetup', label: 'Setup baze (DBRECEPC)', href: '/setup', requiresAdmin: true }
    ]
  }
];

/**
 * Filtrira levi meni glede na pravici GDPRZVOP2 in GDPRZVOP2ZIS ter admin/XXL status.
 */
function filterMenuForUser(user, gdprFlags = null) {
  if (!user) return [];
  const isAdmin = Boolean(user.isAdmin || user.isXXL);
  const flags = gdprFlags || user.gdprFlags || {
    canZvop2: isAdmin,
    canZvop2Zis: isAdmin
  };

  const out = [];
  for (const grp of SIDEBAR_MENU_GROUPS) {
    if (grp.requiresAdmin && !isAdmin) continue;
    const items = (grp.items || []).filter((item) => {
      if (item.requiresAdmin && !isAdmin) return false;
      if (item.alwaysVisible) return true;
      if (item.privilegeVar === GDPR_PRIVILEGE_KEYS.ZVOP2) {
        return Boolean(flags.canZvop2);
      }
      if (item.privilegeVar === GDPR_PRIVILEGE_KEYS.ZVOP2_ZIS) {
        return Boolean(flags.canZvop2Zis);
      }
      return true;
    });
    if (items.length > 0) {
      out.push({ ...grp, items });
    }
  }
  return out;
}

function getMenuDefinitionsForPrioritete() {
  return [
    { name: GDPR_PRIVILEGE_KEYS.ZVOP2, caption: 'GDPR ZVOP-2 — Poročilo (gostje/HIS) in Poročilo osebe' },
    { name: GDPR_PRIVILEGE_KEYS.ZVOP2_ZIS, caption: 'GDPR ZVOP-2 ZIS — Poročilo zdravstvenega informacijskega sistema' },
    { name: SIFRANTI_PRIVILEGE_KEYS.EDIT_ALL, caption: 'Šifranti — Dodajanje in urejanje zapisov' },
    { name: SIFRANTI_PRIVILEGE_KEYS.DELETE_ALL, caption: 'Šifranti — Brisanje zapisov' }
  ];
}

module.exports = {
  GDPR_PRIVILEGE_KEYS,
  SIDEBAR_MENU_GROUPS,
  filterMenuForUser,
  getMenuDefinitionsForPrioritete
};
