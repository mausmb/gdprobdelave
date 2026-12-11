@echo off
setlocal
cd /d "%~dp0"
title ROS Web GDPR Obdelave (:3035)
set NLS_LANG=SLOVENIAN_SLOVENIA.EE8MSWIN1250
set TNS_ADMIN=C:\app\client\pc\product\12.1.0\client_1\network\admin

echo ========================================================
echo   ROS Web GDPR Obdelave (ZVOP-2) - http://localhost:3035
echo   NLS_LANG=%NLS_LANG%
echo ========================================================
echo.

npm run dev
endlocal
