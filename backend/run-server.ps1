<#
Run-server.ps1
Helper script to build and run the Spring Boot backend on Windows (PowerShell).
Usage: Open PowerShell, cd to the backend folder and run: .\run-server.ps1
This script will:
 - show Java and Maven versions
 - build the project with Maven (skip tests)
 - run the generated jar and stream output to the console
 - provide alternative to run on a different port if 8080 is occupied
#>

param(
    [string]$Port = '8080'
)

Write-Host "== Spring Boot helper: build & run ==" -ForegroundColor Cyan
Write-Host "Checking Java and Maven..." -ForegroundColor Yellow

try {
    & java -version 2>&1 | ForEach-Object { Write-Host $_ }
} catch {
    Write-Host "Java not found on PATH. Please install JDK 21 or set JAVA_HOME and add java to PATH." -ForegroundColor Red
}

try {
    & mvn -v 2>&1 | ForEach-Object { Write-Host $_ }
} catch {
    Write-Host "Maven not found on PATH. Please install Maven or run build from an environment with mvn available." -ForegroundColor Red
}

# Build
Write-Host "\nBuilding the project (skip tests)..." -ForegroundColor Yellow
$build = & mvn -DskipTests clean package 2>&1
$build | ForEach-Object { Write-Host $_ }
if ($LASTEXITCODE -ne 0) {
    Write-Host "Build failed. Inspect the above output for errors. If you need help, copy the error output and paste it in the chat." -ForegroundColor Red
    exit 1
}

# Find jar
$jar = Get-ChildItem -Path target -Filter "*.jar" | Where-Object { $_.Name -match 'crm-backend' } | Select-Object -Last 1
if (-not $jar) {
    Write-Host "Could not find built jar in target/. Build may have failed." -ForegroundColor Red
    exit 1
}

Write-Host "Found jar: $($jar.FullName)" -ForegroundColor Green

# Optionally run on a different port
$runCmd = "java -jar `"$($jar.FullName)`" --server.port=$Port"
Write-Host "Starting server with: $runCmd" -ForegroundColor Cyan

Write-Host "(Press Ctrl+C to stop the server)\n" -ForegroundColor Yellow

# Start the jar and forward output
& java -jar $jar.FullName --server.port=$Port

Write-Host "Server process exited." -ForegroundColor Yellow

# End of script
