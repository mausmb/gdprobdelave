-- ============================================================================
-- 04_cleanup_all_test_data.sql
-- Popolno èišèenje vseh regresijskih testnih zapisov iz DBRECEPC
-- Kodna tabela: EE8MSWIN1250 (Windows-1250 brez UTF-8 BOM)
-- ============================================================================

DELETE FROM GDPR_GOST
WHERE OPIS LIKE '[REGTEST_GDPR_97]%'
   OR IZVOR IN ('REGTEST_HIS', 'REGTEST_SYS');

DELETE FROM GDPR_OSEBA
WHERE OPIS LIKE '[REGTEST_GDPR_97]%'
   OR IZVOR IN ('REGTEST_OSE', 'REGTEST_SYS');

DELETE FROM KRONOLOGIJA
WHERE PROJEKT_ID = 97
  AND OBRAT_ID = 1919
  AND OPIS_OPERACIJE LIKE '%REGTEST_GDPR_97%';

COMMIT;