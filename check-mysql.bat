@echo off
echo ========================================
echo Cek Status MySQL dan phpMyAdmin
echo ========================================
echo.

echo 1. Cek apakah port 3306 (MySQL) sedang digunakan...
netstat -ano | findstr :3306
if %ERRORLEVEL% EQU 0 (
    echo [OK] MySQL sedang running di port 3306
) else (
    echo [ERROR] MySQL tidak running! Silakan start MySQL di XAMPP Control Panel
)
echo.

echo 2. Cek apakah port 80 (Apache/phpMyAdmin) sedang digunakan...
netstat -ano | findstr :80
if %ERRORLEVEL% EQU 0 (
    echo [OK] Apache sedang running di port 80
) else (
    echo [ERROR] Apache tidak running! Silakan start Apache di XAMPP Control Panel
)
echo.

echo 3. Mencoba ping localhost...
ping -n 1 localhost > nul
if %ERRORLEVEL% EQU 0 (
    echo [OK] Localhost bisa diakses
) else (
    echo [ERROR] Localhost tidak bisa diakses
)
echo.

echo ========================================
echo Langkah Selanjutnya:
echo ========================================
echo 1. Pastikan XAMPP Control Panel terbuka
echo 2. Start MySQL (tunggu hingga hijau)
echo 3. Start Apache (tunggu hingga hijau)
echo 4. Buka phpMyAdmin: http://localhost/phpmyadmin
echo 5. Buat database 'penjadwalan_ai'
echo 6. Import file database/schema.sql
echo 7. Jalankan: npm run dev
echo ========================================
echo.
pause
