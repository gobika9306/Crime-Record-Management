$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$loginUrl='http://localhost:8080/api/auth/login'
$statsUrl='http://localhost:8080/api/admin/stats'
$usersUrl='http://localhost:8080/api/admin/users'
$auditUrl='http://localhost:8080/api/admin/audit'
$payload='{"username":"admin","password":"AdminPass1"}'
$success = $false
for ($i=0;$i -lt 30; $i++) {
  try {
    $resp = Invoke-RestMethod -Uri $loginUrl -Method Post -Body $payload -ContentType 'application/json' -WebSession $session -ErrorAction Stop
    $success = $true; Write-Host 'LOGIN_OK' -ForegroundColor Green; break
  } catch {
    Write-Host "Attempt $($i+1): login failed: $($_.Exception.Message)"; Start-Sleep -Seconds 1
  }
}
if (-not $success) { Write-Host 'Login failed after retries'; exit 1 }
try { $stats = Invoke-RestMethod -Uri $statsUrl -Method Get -WebSession $session -ErrorAction Stop; Write-Host 'STATS:'; $stats | ConvertTo-Json -Depth 5 } catch { Write-Host 'STATS failed: ' $_.Exception.Message }
try { $users = Invoke-RestMethod -Uri $usersUrl -Method Get -WebSession $session -ErrorAction Stop; Write-Host 'USERS:'; $users | ConvertTo-Json -Depth 5 } catch { Write-Host 'USERS failed: ' $_.Exception.Message }
try { $audit = Invoke-RestMethod -Uri $auditUrl -Method Get -WebSession $session -ErrorAction Stop; Write-Host 'AUDIT:'; $audit | ConvertTo-Json -Depth 5 } catch { Write-Host 'AUDIT failed: ' $_.Exception.Message }
