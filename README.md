# ROS Web GDPR Obdelave (`ZVOP-2`)

Spletna različica Delphi aplikacije `C:\GeminiCli\Delphi\GDPR_OBDELAVE\GDPR_OBDELAVE.dpr` za ZVOP-2 revizijska poročila in sledljivost dostopov do osebnih podatkov, zgrajena na skupni knjižnici `C:\GeminiCli\ros-node-shared` (`@ros/core`, `@ros/skupni`, `@ros/ui-assets`, `@ros/ai-assistant`).

## Funkcionalnosti
1. **ZVOP-2 Poročilo (HIS / Gostje — `/zvop2/his`):**
   - Pregled revizijske sledi iz `DBRECEPC.GDPR_HIS` v izbranem obdobju (`dd.mm.yyyy`, `00:00:01`–`23:59:59`).
   - Zgornji agregacijski povzetki po `GOST_ID`, `VPISAL_OSEBA_ID` in `IZVOR` s klikom za takojšen drill-down (vključno z `NULL` dostopi prek `-1`) in univerzalnim filtriranjem po vseh stolpcih.
   - Podrobni pregled z izključujočima načinoma `Gost_Id` / `Vpisal`, F2 iskalnikom osebja (`sharedF2LookupModal.ejs`), izvozom v `.xlsx` in `EE8MSWIN1250 .csv` ter varovanim vpogledom v kartico gosta (`GOST` + `DRZAVA`) ali operaterja (`OSEBJE`).
2. **ZVOP-2 Poročilo ZIS (Zdravstvo — `/zvop2/zis`):**
   - Ločeno pooblastilo `GDPRZVOP2ZIS` za tabelo/pogled `DBRECEPC.GDPR_ZIS`.
   - 4 agregacijski povzetki (`GOST_ID`, `VPISAL_OSEBA_ID`, `IZVOR`, `EKSTERNI_ID`), 3 izključujoči načini iskanja (`Gost_Id`, `Vpisal`, `Eksterni ID`) in 7 stolpcev podrobne tabele (vključno z `EKSTERNI_ID` in `PODROCJE`).
3. **ZVOP-2 Poročilo osebe (Zaposleni — `/zvop2/osebe`):**
   - Pregled revizijske sledi iz `DBRECEPC.GDPR_OSEBA` z agregacijami po `OSEBA_ID`, `VPISAL_OSEBA_ID` in `IZVOR`, F2 iskalnikom osebja in varovanim vpogledom v matično kartico `OSEBJE`.
4. **Dvojna revizijska sled in varnost:**
   - Vsak pregled obdobja, iskanje, izvoz in vpogled v osebno kartico se zapiše v `KRONOLOGIJA` (`OBRAT_ID = 1919`, `PROJEKT_ID = 97` na `DBRECEPC`).
   - Vsak vpogled v kartico gosta in izvoz HIS/ZIS se dodatno zapiše v `GDPR_GOST`, vsak vpogled v osebo/operaterja ali izvoz oseb pa v `GDPR_OSEBA` (`IZVOR = globalizvor`, privzeto `'GDPR'`).
   - Enotna prijava (`BCrypt` NFKC / AD), `FileSessionStore` s Keep-Alive, zaslon pripravljenosti (`/api/ready`) in skupni AI DPO pomočnik.

## Zagon in testi
1. Namestitev odvisnosti: `npm install`
2. Nastavitev baze `DBRECEPC`: odprite `http://localhost:3035/setup` (možen tudi uvoz obstoječega `GDPR.ini`).
3. Zagon v razvojnem načinu: `dev_gdpr.bat` ali `npm run dev` (privzeta vrata `3035`).
4. Avtomatski testi: `npm test` (regresijski SQL paket je v `sql/regression/`).
