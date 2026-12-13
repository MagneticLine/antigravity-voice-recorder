[CmdletBinding(SupportsShouldProcess = $true)]
param(
  [string[]]$ShortcutPaths = @(
    "$env:USERPROFILE\Desktop\Antigravity.lnk",
    "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Antigravity\Antigravity.lnk",
    "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Antigravity.lnk"
  )
)

$flag = '--remote-debugging-port=0'
$shell = New-Object -ComObject WScript.Shell
$updated = 0

foreach ($path in $ShortcutPaths) {
  if (-not (Test-Path -LiteralPath $path)) { continue }
  $lnk = $shell.CreateShortcut($path)
  if ($lnk.Arguments -match '--remote-debugging-port=') {
    Write-Host "Already configured: $path"
    continue
  }
  $newArgs = if ([string]::IsNullOrWhiteSpace($lnk.Arguments)) { $flag } else { "$($lnk.Arguments.Trim()) $flag" }
  if ($PSCmdlet.ShouldProcess($path, "Append $flag to shortcut arguments")) {
    $lnk.Arguments = $newArgs
    $lnk.Save()
    Write-Host "Updated: $path"
    $updated++
  }
}

if ($updated -eq 0) {
  Write-Host "No shortcuts were modified. If Antigravity uses a custom shortcut, append '$flag' to its Target manually and restart Antigravity."
} else {
  Write-Host "Done. Restart Antigravity from the updated shortcut for CDP to activate."
}
