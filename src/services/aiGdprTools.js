'use strict';

const { iniService } = require('@ros/core');
const { createKronologijaAiTool, createAiWizardEngine } = require('@ros/ai-assistant');
const { gdprWizardConfig } = require('../ai/gdprWizardConfig');
const zvop2ReportService = require('./zvop2ReportService');

const gdprWizard = createAiWizardEngine(gdprWizardConfig);

const GDPR_AI_SYSTEM_PROMPT = `Si ROS AI Pomočnik za pooblaščeno osebo za varstvo osebnih podatkov (DPO) v spletni aplikaciji ROS Web GDPR Obdelave (ZVOP-2 sledljivost vpogledov in obdelav).

Stroga pravila delovanja:
1. Vedno odgovarjaj v jasni, strokovni slovenščini. Datume zapisuj v EU formatu dd.mm.yyyy.
2. NAČELO MINIMIZACIJE PODATKOV (ZVOP-2):
   - Preko AI klepeta izvajaj samo agregirane analize revizijskih sledi (število interakcij, porazdelitev po izvorih, po operaterjih in gostih/osebah glede na ID) ter pomoč pri filtriranju tabele na zaslonu.
   - Nikoli ne razkrivaj občutljivih osebnih identifikatorjev (EMŠO, ZZZS številka, domači naslov); za vpogled v kartico konkretnega gosta uporabi pooblaščeni uporabnik gumb "Gost/Oseba" neposredno v vmesniku, ki zabeleži uradni vpogled.
3. Če je uporabnik na odprti tabeli in reče "filtriraj ...", "prikaži samo ..." ali "poišči ...", uporabi \`filtriraj_trenutno_tabelo\` oz. \`pocisti_filtre_tabele\`.
4. Vsa orodja v tej aplikaciji so izključno bralna (read-only) in spoštujejo pravici GDPRZVOP2 ter GDPRZVOP2ZIS.`;

const GDPR_TRANSCRIBE_PROMPT =
  'Si natančen prepisovalec slovenskega govora za aplikacijo GDPR Obdelave in ZVOP-2 revizijska poročila (ZVOP-2, GDPR, HIS, ZIS, gost ID, oseba ID, vpisal, eksterni ID, izvor, kronologija, izvoz). Vrni IZKLJUČNO čisto prepisano slovensko besedilo brez narekovajev in komentarjev.';

const GDPR_QUICK_PROMPTS = [
  'Naredi povzetek ZVOP-2 interakcij za zadnji dan',
  'Kateri izvori imajo največ dostopov v tem obdobju?',
  'Filtriraj tabelo na zaslonu po besedi "Vpogled"',
  'Prikaži zadnje zapise v kronologiji projekta 97'
];

function formatGdprScreenContext(screenContext = {}, req = null) {
  return gdprWizard.formatScreenContext(screenContext, req);
}

async function authorizeGdprTool({ tool, args, context, resolveUserGdprFlags }) {
  const user = context?.user;
  if (!user) {
    return { ok: false, error: 'Zahtevana je prijava.' };
  }
  const params = iniService.getParams() || {};
  if (params.chatbotPanelEnabled === false) {
    return { ok: false, error: 'AI pomočnik je izklopljen v GDPRINI.' };
  }
  if (tool.mode && tool.mode !== 'read') {
    return { ok: false, error: 'V aplikaciji GDPR Obdelave so dovoljena le bralna AI orodja.' };
  }
  if (tool.name === 'povzetek_zvop2_obdobja') {
    const mode = String(args?.modul || 'his').trim().toLowerCase();
    const flags = typeof resolveUserGdprFlags === 'function'
      ? await resolveUserGdprFlags(user)
      : (user.gdprFlags || {});
    if (mode === 'zis' && !flags.canZvop2Zis) {
      return { ok: false, error: 'Nimate pravice GDPRZVOP2ZIS za vpogled v ZIS poročila.' };
    }
    if ((mode === 'his' || mode === 'osebe') && !flags.canZvop2) {
      return { ok: false, error: 'Nimate pravice GDPRZVOP2 za vpogled v ZVOP-2 poročila.' };
    }
  }
  return { ok: true };
}

function getGdprAiTools() {
  return [
    ...gdprWizard.createStandardGridWizardTools(),
    createKronologijaAiTool(),
    {
      name: 'povzetek_zvop2_obdobja',
      label: 'ZVOP-2 povzetek obdobja',
      mode: 'read',
      description:
        'Vrne agregirani ZVOP-2 povzetek za modul ("his", "zis" ali "osebe") v izbranem datumskem obdobju (skupno število interakcij, top 10 izvorov, top 10 operaterjev in top 10 subjektov po ID).',
      parameters: {
        type: 'object',
        properties: {
          modul: {
            type: 'string',
            enum: ['his', 'zis', 'osebe'],
            description: 'ZVOP-2 modul: "his" (GDPR_HIS), "zis" (GDPR_ZIS) ali "osebe" (GDPR_OSEBA)'
          },
          datumOd: {
            type: 'string',
            description: 'Začetni datum v formatu dd.mm.yyyy (prazno = včeraj)'
          },
          datumDo: {
            type: 'string',
            description: 'Končni datum v formatu dd.mm.yyyy (prazno = danes)'
          }
        }
      },
      execute: async (args, context) => {
        const mode = String(args?.modul || 'his').trim().toLowerCase();
        const dash = await zvop2ReportService.loadPeriodDashboard(mode, {
          datumOd: args?.datumOd,
          datumDo: args?.datumDo,
          user: context?.user
        });
        return {
          ok: true,
          summary: `${dash.cfg.title} (${dash.period.datumOdEu} – ${dash.period.datumDoEu}): skupaj ${dash.totalInteractions} interakcij.`,
          data: {
            modul: mode,
            obdobje: `${dash.period.datumOdEu} – ${dash.period.datumDoEu}`,
            steviloInterakcij: dash.totalInteractions,
            topIzvori: dash.perIzvor.slice(0, 10),
            topVpisal: dash.perVpisal.slice(0, 10),
            topSubjekti: dash.perSubject.slice(0, 10),
            topEksterni: dash.cfg.hasEksterni ? dash.perEksterni.slice(0, 10) : undefined
          }
        };
      }
    }
  ];
}

module.exports = {
  GDPR_AI_SYSTEM_PROMPT,
  GDPR_TRANSCRIBE_PROMPT,
  GDPR_QUICK_PROMPTS,
  formatGdprScreenContext,
  authorizeGdprTool,
  getGdprAiTools
};
