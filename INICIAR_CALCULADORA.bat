@echo off
title Calculadora ML - Neumáticos
color 0A
cls

echo.
echo  ============================================
echo   CALCULADORA ML - NEUMATICOS YOKOHAMA
echo  ============================================
echo.
echo  Iniciando la aplicacion...
echo.

:: Verificar que node existe
where node >nul 2>&1
if %errorlevel% neq 0 (
    color 0C
    echo  ERROR: Node.js no esta instalado.
    echo.
    echo  Por favor instala Node.js desde:
    echo  https://nodejs.org
    echo.
    echo  Presiona cualquier tecla para abrir la pagina de descarga...
    pause >nul
    start https://nodejs.org
    exit /b 1
)

:: Ir a la carpeta donde esta este script
cd /d "%~dp0"

:: Verificar que server.js existe
if not exist "server.js" (
    color 0C
    echo  ERROR: No se encontro server.js
    echo  Asegurate de que todos los archivos esten en la misma carpeta.
    pause
    exit /b 1
)

echo  Abriendo en tu navegador en segundos...
echo.
echo  Para cerrar la aplicacion, cerrá esta ventana.
echo  (No cierres esta ventana mientras uses la calculadora)
echo.
echo  ============================================
echo.

node server.js

echo.
echo  La aplicacion se cerro.
pause
