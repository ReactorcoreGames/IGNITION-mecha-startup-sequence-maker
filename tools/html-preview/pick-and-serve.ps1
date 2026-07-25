# IGNITION - HTML export preview
# Shows a folder picker, validates it looks like an IGNITION HTML export
# (contains export.html at its top level), then serves it locally with the
# bundled Mongoose server.exe and opens the default browser to the preview.
# See preview_html.bat (repo root) for the launcher and DECISIONS.md for why
# this exists (browsers block ES module imports under file://).

Add-Type -AssemblyName System.Windows.Forms

# An invisible topmost owner window forces the dialog/message box to the
# foreground reliably. Without it, a PowerShell-hosted WinForms dialog can
# open behind other windows (minimized-console launch has no window of its
# own to anchor foreground focus to), which looks like nothing happened.
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.StartPosition = 'CenterScreen'
$owner.Size = New-Object System.Drawing.Size(0, 0)
$owner.Opacity = 0
$owner.Show()
$owner.Activate()

$dialog = New-Object System.Windows.Forms.FolderBrowserDialog
$dialog.Description = "Pick your exported {name}-html folder (the one containing export.html)"
$dialog.ShowNewFolderButton = $false

if ($dialog.ShowDialog($owner) -ne [System.Windows.Forms.DialogResult]::OK) {
    $owner.Close()
    exit
}

$folder = $dialog.SelectedPath
$exportHtml = Join-Path $folder 'export.html'

if (-not (Test-Path $exportHtml)) {
    [System.Windows.Forms.MessageBox]::Show(
        $owner,
        "That folder doesn't look like an IGNITION HTML export - no export.html was found inside it." + [Environment]::NewLine + [Environment]::NewLine + "Pick the {name}-html folder itself (the one exported by IGNITION, containing export.html at its top level).",
        "IGNITION HTML Preview",
        [System.Windows.Forms.MessageBoxButtons]::OK,
        [System.Windows.Forms.MessageBoxIcon]::Warning
    ) | Out-Null
    $owner.Close()
    exit
}

$owner.Close()

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$serverExe = Join-Path $scriptDir 'server.exe'

# Start-Process -ArgumentList does not quote array elements itself, so a
# folder path containing spaces (e.g. "Mecha Startup Sequencer Spinoff")
# gets split on whitespace by the child process's own arg parser unless
# each value is quoted here first.
$argString = '-d "' + $folder + '" -l "http://0.0.0.0:8000"'
Start-Process -FilePath $serverExe -ArgumentList $argString -WindowStyle Minimized

Start-Sleep -Seconds 1

# When the browser is already running, opening a URL just hands off to that
# existing process/window rather than launching a fresh one - Windows' own
# focus-stealing prevention then often keeps it from coming to the front on
# its own. ASFW_ANY (-1) tells Windows to allow the next foreground request
# from any process, which covers that hand-off case without needing to hunt
# down which window/process actually ends up owning the tab.
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class ForegroundHelper {
    [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int dwProcessId);
}
"@
[ForegroundHelper]::AllowSetForegroundWindow(-1) | Out-Null

Start-Process 'http://localhost:8000/export.html'
