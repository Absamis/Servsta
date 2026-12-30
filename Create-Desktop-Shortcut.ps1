$desktop = [Environment]::GetFolderPath("Desktop")
$shortcutPath = Join-Path $desktop "Servsta.lnk"
$wsh = New-Object -ComObject WScript.Shell
$sc = $wsh.CreateShortcut($shortcutPath)
$sc.TargetPath = "wscript.exe"
$sc.Arguments = "`"$PSScriptRoot\Servsta.vbs`""
$sc.WorkingDirectory = $PSScriptRoot
$sc.Description = "Servsta - One-Click Service Launcher"
$sc.Save()
Write-Host "Created Desktop shortcut at $shortcutPath"
