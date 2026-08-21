$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$runtime = Join-Path $projectRoot 'vendor\runtime\node.exe'
$dsh = Join-Path $projectRoot 'vendor\harness\node_modules\@deepseek-ai\dsh\lib\bin.js'
$outLog = Join-Path $projectRoot '.cache\smoke-backend.out.log'
$errLog = Join-Path $projectRoot '.cache\smoke-backend.err.log'
$env:DSH_HOME = Join-Path $projectRoot '.cache\smoke-harness-home'
$port = 31873

$process = Start-Process -FilePath $runtime -ArgumentList @($dsh, 'web', '--host', '127.0.0.1', '--port', $port, '--no-open') -WorkingDirectory (Split-Path -Parent $projectRoot) -WindowStyle Hidden -RedirectStandardOutput $outLog -RedirectStandardError $errLog -PassThru
try {
  $ready = $false
  for ($attempt = 0; $attempt -lt 60; $attempt++) {
    if ($process.HasExited) { break }
    try {
      $response = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$port/" -TimeoutSec 2
      if ($response.StatusCode -eq 200) {
        $ready = $true
        break
      }
    } catch {
      Start-Sleep -Milliseconds 500
    }
  }

  Write-Host "PID=$($process.Id) EXITED=$($process.HasExited) READY=$ready"
  if ($ready) {
    $title = [regex]::Match($response.Content, '<title>(.*?)</title>').Groups[1].Value
    Write-Host "TITLE=$title BYTES=$($response.RawContentLength)"
  }
  Write-Host 'STDOUT:'
  Get-Content -LiteralPath $outLog -Tail 30 -ErrorAction SilentlyContinue
  Write-Host 'STDERR:'
  Get-Content -LiteralPath $errLog -Tail 30 -ErrorAction SilentlyContinue

  if (-not $ready) { exit 1 }
} finally {
  if (-not $process.HasExited) {
    Stop-Process -Id $process.Id -Force
  }
}
