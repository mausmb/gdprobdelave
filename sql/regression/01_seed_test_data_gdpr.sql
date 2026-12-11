-- ============================================================================
-- 01_seed_test_data_gdpr.sql
-- Regresijski testni paket za primerjavo Delphi GDPR_OBDELAVE in Web GdprObdelave
-- Kodna tabela: EE8MSWIN1250 (Windows-1250 brez UTF-8 BOM)
-- Baza: DBRECEPC (Oracle / MS SQL)
-- ============================================================================

INSERT INTO GDPR_GOST (VPISAL_OSEBA_ID, GOST_ID, IZVOR, VRSTA_OPERACIJE, OPIS)
VALUES (1, 10001, 'REGTEST_HIS', 1, '[REGTEST_GDPR_97] Vpogled gosta Èrtomir Šinkovec');

INSERT INTO GDPR_GOST (VPISAL_OSEBA_ID, GOST_ID, IZVOR, VRSTA_OPERACIJE, OPIS)
VALUES (1, 10002, 'REGTEST_HIS', 1, '[REGTEST_GDPR_97] Urejanje gosta Živa Kovaèiè');

INSERT INTO GDPR_GOST (VPISAL_OSEBA_ID, GOST_ID, IZVOR, VRSTA_OPERACIJE, OPIS)
VALUES (NULL, 10001, 'REGTEST_SYS', 1, '[REGTEST_GDPR_97] Sistemski dostop brez operaterja');

INSERT INTO GDPR_OSEBA (VPISAL_OSEBA_ID, OSEBA_ID, IZVOR, VRSTA_OPERACIJE, OPIS)
VALUES (1, 1, 'REGTEST_OSE', 1, '[REGTEST_GDPR_97] Vpogled kartice zaposlenega Špela Žagar');

INSERT INTO GDPR_OSEBA (VPISAL_OSEBA_ID, OSEBA_ID, IZVOR, VRSTA_OPERACIJE, OPIS)
VALUES (NULL, 1, 'REGTEST_SYS', 1, '[REGTEST_GDPR_97] Sistemsko preverjanje pravic osebe');

COMMIT;