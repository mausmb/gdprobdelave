-- ============================================================================
-- 03_reset_for_rerun.sql
-- Ponastavitev revizijskih sledi nastalih med testnim tekom (ohrani 01_seed zapise)
-- Kodna tabela: EE8MSWIN1250 (Windows-1250 brez UTF-8 BOM)
-- ============================================================================

DELETE FROM KRONOLOGIJA
WHERE PROJEKT_ID = 97
  AND OBRAT_ID = 1919
  AND (OPIS_OPERACIJE LIKE '%frmZvop2%' OR OPIS_OPERACIJE LIKE '%REGTEST_GDPR_97%');

DELETE FROM GDPR_GOST
WHERE IZVOR = 'GDPR'
  AND (OPIS LIKE '%frmZvop2%' OR OPIS LIKE '%REGTEST_GDPR_97%');

DELETE FROM GDPR_OSEBA
WHERE IZVOR = 'GDPR'
  AND (OPIS LIKE '%frmZvop2%' OR OPIS LIKE '%REGTEST_GDPR_97%');

COMMIT;