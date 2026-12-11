# Projektni kontekst: ROS Web GDPR Obdelave (`ZVOP-2`)

> **Namen:** Spletna različica Delphi aplikacije `C:\GeminiCli\Delphi\GDPR_OBDELAVE\GDPR_OBDELAVE.dpr` za ZVOP-2 revizijska poročila (`GDPR_HIS`, `GDPR_ZIS`, `GDPR_OSEBA`), zgrajena na skupni knjižnici `C:\GeminiCli\ros-node-shared`.

## 1. Obvezna referenčna pravila
Pred vsako spremembo ali nadgradnjo upoštevaj:
- Globalna pravila: `C:\Users\mm684\.gemini\GEMINI.md`
- Centralna Web pravila in UI standarde:
  - `C:\GeminiCli\RosWebApps\SKILLS.md`
  - `C:\GeminiCli\RosWebApps\ARHITEKTURA_IN_PRAVILA.md`
  - `C:\GeminiCli\ros-node-shared\UI_STANDARDI.md`

## 2. Ključni tehnični parametri projekta
- **Vrata (TCP):** `3035` (Docker storitev: `ros-gdpr`)
- **Baza podatkov:** `DBRECEPC` (Oracle in MS SQL, kodna tabela `EE8MSWIN1250`, `NLS_LANG=SLOVENIAN_SLOVENIA.EE8MSWIN1250`)
- **Projekt in pravice (`PRIORITETE_*`):**
  - `PROJEKT_ID = 97` (`allowMenuSync = false` — brez pisanja v `PRIORITETE_PROJEKTOV`)
  - Pravica **`GDPRZVOP2`** (`defaultAllowed = false`): dostop do modulov **Poročilo (HIS / Gostje)** in **Poročilo osebe**
  - Pravica **`GDPRZVOP2ZIS`** (`defaultAllowed = false`): dostop do modula **Poročilo ZIS (Zdravstvo)**
- **INI nastavitve:** tabela `GDPRINI` (`SEQ_GDPRINI_ID`) na `DBRECEPC` z varnim fallbackom na privzeti katalog iz `Globals.pas` / `GDPR.ini`.
- **Dvojna revizijska sled:**
  - `KRONOLOGIJA` na `DBRECEPC` (`OBRAT_ID = 1919`, `PROJEKT_ID = 97`, sekvenca `KRONOLOG_AI` / `AIKRONOLOG`)
  - `GDPR_GOST` (`logGdprGost`) pri vpogledu v gosta in izvozih HIS/ZIS ter `GDPR_OSEBA` (`logGdprOseba`) pri vpogledu v operaterja ali osebo (`IZVOR = globalizvor`, privzeto `'GDPR'`).

## 3. Stroge UI invariante (preverjane v `npm test`)
1. Akcijski gumbi so vedno **levo zgoraj (`justify-start`)**.
2. Vsaka `<table>` v `views/**/*.ejs` ima `data-grid-filter="true"` in unikatni `data-grid-id`.
3. Brez lokalnih F2 modalov — uporablja se izključno skupni `partials/sharedF2LookupModal.ejs` (`window.rosOpenF2Lookup`).
4. Prepovedani so klici `alert(`, `confirm(`, `prompt(` — uporablja se `partials/uiDialogs.ejs`.
5. Vnosni obrazci (`/setup`, `/admin/*`) imajo `data-dirty-guard="true"`, datumi pa EU format `dd.mm.yyyy`.
