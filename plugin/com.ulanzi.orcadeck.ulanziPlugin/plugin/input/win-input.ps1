$ErrorActionPreference = 'Stop'

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class NativeInput {
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, int dwData, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern uint MapVirtualKey(uint uCode, uint uMapType);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern short VkKeyScan(char ch);
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] struct InputUnion { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public InputUnion U; }

  // Types arbitrary Unicode text (independent of keyboard layout: ABNT2, US, etc.)
  public static void TypeText(string text) {
    if (string.IsNullOrEmpty(text)) return;
    foreach (char ch in text) {
      if (ch == '\r' || ch == '\n') continue;
      INPUT[] inputs = new INPUT[2];
      inputs[0].type = 1;
      inputs[0].U.ki.wScan = ch;
      inputs[0].U.ki.dwFlags = 0x0004; // KEYEVENTF_UNICODE
      inputs[1].type = 1;
      inputs[1].U.ki.wScan = ch;
      inputs[1].U.ki.dwFlags = 0x0004 | 0x0002; // UNICODE | KEYUP
      SendInput(2, inputs, Marshal.SizeOf(typeof(INPUT)));
      System.Threading.Thread.Sleep(2);
    }
  }
}
"@

$VK = @{
  CTRL = 0x11; CONTROL = 0x11; LCTRL = 0xA2;
  ALT = 0x12; MENU = 0x12; LALT = 0xA4;
  SHIFT = 0x10; LSHIFT = 0xA0;
  WIN = 0x5B; LWIN = 0x5B; SUPER = 0x5B; CMD = 0x5B; META = 0x5B; COMMAND = 0x5B; OPTION = 0x12;
  ENTER = 0x0D; RETURN = 0x0D;
  BACKSPACE = 0x08; BKSP = 0x08;
  TAB = 0x09; ESC = 0x1B; ESCAPE = 0x1B; SPACE = 0x20;
  PAGEUP = 0x21; PGUP = 0x21;
  PAGEDOWN = 0x22; PGDN = 0x22;
  END = 0x23; HOME = 0x24;
  LEFT = 0x25; UP = 0x26; RIGHT = 0x27; DOWN = 0x28;
  INSERT = 0x2D; DELETE = 0x2E; DEL = 0x2E;
  '=' = 0xBB; PLUS = 0xBB;
  '-' = 0xBD; MINUS = 0xBD;
  ',' = 0xBC; '.' = 0xBE; '/' = 0xBF; ';' = 0xBA; '[' = 0xDB; ']' = 0xDD; '\' = 0xDC;
  NUMPAD0 = 0x60; NUMPAD1 = 0x61; NUMPAD2 = 0x62; NUMPAD3 = 0x63; NUMPAD4 = 0x64;
  NUMPAD5 = 0x65; NUMPAD6 = 0x66; NUMPAD7 = 0x67; NUMPAD8 = 0x68; NUMPAD9 = 0x69;
  MULTIPLY = 0x6A; ADD = 0x6B; SUBTRACT = 0x6D; DIVIDE = 0x6F; DECIMAL = 0x6E;
  PRINTSCREEN = 0x2C; PAUSE = 0x13; CAPSLOCK = 0x14; CONTEXTMENU = 0x5D; APPS = 0x5D;
  VOLUMEMUTE = 0xAD; VOLUMEDOWN = 0xAE; VOLUMEUP = 0xAF;
  MEDIANEXT = 0xB0; MEDIAPREV = 0xB1; MEDIASTOP = 0xB2; MEDIAPLAYPAUSE = 0xB3;
}
for ($i = 0; $i -le 9; $i++) { $VK["$i"] = 0x30 + $i }
foreach ($c in 65..90) { $VK[[char]$c + ""] = $c }
for ($f = 1; $f -le 24; $f++) { $VK["F$f"] = 0x6F + $f }

# Physical keys resolved by scan code (layout-independent). VS Code / Antigravity IDE
# dispatch shortcuts by physical key, so Ctrl+` must hit scan 0x29 on US and ABNT2 alike.
$SCAN = @{
  '`' = 0x29; BACKQUOTE = 0x29; GRAVE = 0x29; BACKTICK = 0x29;
  "'" = 0x28; QUOTE = 0x28;
}

$EXTENDED = @(0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2D, 0x2E, 0x5B, 0x5D, 0x6F)

# Punctuation is resolved through the active keyboard layout (VkKeyScan) so the app
# receives the same logical character a real key press would produce (US, ABNT2, ...).
$LAYOUT_CHARS = @('[', ']', '=', '-', ',', '.', '/', ';', '\')

# Focus a window by process name (e.g. "Orca"). Skips when that process is already in front.
function Focus-Target([string]$Target) {
  if (-not $Target -or $Target -eq 'none') { return }
  $procs = @(Get-Process -Name $Target -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 })
  if (-not $procs.Count) { throw "$Target nao esta aberto" }
  $fgPid = [uint32]0
  [NativeInput]::GetWindowThreadProcessId([NativeInput]::GetForegroundWindow(), [ref]$fgPid) | Out-Null
  $ids = @(Get-Process -Name $Target -ErrorAction SilentlyContinue | ForEach-Object { [uint32]$_.Id })
  if ($ids -contains $fgPid) { return }
  $h = $procs[0].MainWindowHandle
  if ([NativeInput]::IsIconic($h)) { [NativeInput]::ShowWindow($h, 9) | Out-Null }
  # A synthetic Alt tap lets a background process take the foreground (SetForegroundWindow lock rule).
  [NativeInput]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
  [NativeInput]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
  [NativeInput]::SetForegroundWindow($h) | Out-Null
  Start-Sleep -Milliseconds 120
}

function Resolve-Key([string]$Name) {
  if ($LAYOUT_CHARS -contains $Name) {
    $r = [int][NativeInput]::VkKeyScan([char]$Name)
    if ($r -ne -1 -and (($r -shr 8) -band 0x06) -eq 0) {
      $vk = [byte]($r -band 0xFF)
      $sc = [byte]([NativeInput]::MapVirtualKey($vk, 0) -band 0xFF)
      return @{ vk = $vk; scan = $sc; shift = ((($r -shr 8) -band 1) -eq 1) }
    }
  }
  if ($SCAN.ContainsKey($Name)) {
    $sc = [uint32]$SCAN[$Name]
    $vk = [NativeInput]::MapVirtualKey($sc, 1)  # MAPVK_VSC_TO_VK
    if ($vk -eq 0) { $vk = 0xC0 }
    return @{ vk = [byte]$vk; scan = [byte]$sc }
  }
  if ($VK.ContainsKey($Name)) {
    $vk = [byte]$VK[$Name]
    $sc = [byte]([NativeInput]::MapVirtualKey($vk, 0) -band 0xFF)
    return @{ vk = $vk; scan = $sc }
  }
  return $null
}

function Send-KeyCombo([string]$KeyList) {
  # Supports single combos ("Ctrl+L") and chords separated by spaces ("Ctrl+K Ctrl+S").
  $chords = $KeyList.Trim() -split '\s+' | Where-Object { $_ }
  $first = $true
  foreach ($chord in $chords) {
    if (-not $first) { Start-Sleep -Milliseconds 60 }
    $first = $false
    Send-SingleCombo $chord
  }
}

function Send-SingleCombo([string]$Combo) {
  # Split on '+', but allow a literal '+' key at the end ("Ctrl++")
  $raw = $Combo
  $parts = @()
  if ($raw.EndsWith('++')) {
    $parts = ($raw.Substring(0, $raw.Length - 2) -split '\+') + @('PLUS')
  } elseif ($raw -eq '+') {
    $parts = @('PLUS')
  } else {
    $parts = $raw -split '\+'
  }
  $parts = $parts | ForEach-Object { $_.Trim().ToUpperInvariant() } | Where-Object { $_ }
  if (-not $parts.Count) { return }

  $mods = @()
  $keys = @()
  foreach ($p in $parts) {
    $k = Resolve-Key $p
    if (-not $k) { throw "Tecla desconhecida: $p" }
    if ($k.vk -in @(0x10, 0x11, 0x12, 0x5B, 0xA0, 0xA2, 0xA4)) { $mods += ,$k } else { $keys += ,$k }
  }
  $needsShift = @($keys | Where-Object { $_.shift }).Count -gt 0
  if ($needsShift -and -not (@($mods | Where-Object { $_.vk -eq 0x10 }).Count)) {
    $mods += ,@{ vk = [byte]0x10; scan = [byte]([NativeInput]::MapVirtualKey(0x10, 0) -band 0xFF) }
  }
  if (-not ($mods.Count + $keys.Count)) { throw "Unsupported keylist: $Combo" }

  foreach ($m in $mods) {
    $ext = if ($m.vk -eq 0x5B) { [uint32]1 } else { [uint32]0 }
    [NativeInput]::keybd_event($m.vk, $m.scan, $ext, [UIntPtr]::Zero)
  }
  foreach ($k in $keys) {
    $ext = if ($k.vk -in $EXTENDED) { [uint32]1 } else { [uint32]0 }
    [NativeInput]::keybd_event($k.vk, $k.scan, $ext, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 15
    [NativeInput]::keybd_event($k.vk, $k.scan, ($ext -bor 2), [UIntPtr]::Zero)
  }
  [array]::Reverse($mods)
  foreach ($m in $mods) {
    $ext = if ($m.vk -eq 0x5B) { [uint32]1 } else { [uint32]0 }
    [NativeInput]::keybd_event($m.vk, $m.scan, ($ext -bor 2), [UIntPtr]::Zero)
  }
}

function Invoke-Step($step) {
  switch ([string]$step.op) {
    'keys' { Send-KeyCombo ([string]$step.value) }
    'text' { [NativeInput]::TypeText([string]$step.value) }
    'wait' {
      $ms = [int]$step.value
      if ($ms -lt 0) { $ms = 0 }
      if ($ms -gt 10000) { $ms = 10000 }
      Start-Sleep -Milliseconds $ms
    }
    'wheel' { [NativeInput]::mouse_event(0x0800, 0, 0, [int]$step.value, [UIntPtr]::Zero) }
    default { throw "Passo desconhecido: $($step.op)" }
  }
}

Write-Output "READY"
[Console]::Out.Flush()

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  if (-not $line.Trim()) { continue }
  try {
    $req = $line | ConvertFrom-Json
    Focus-Target ([string]$req.focusTarget)
    if ($req.type -eq 'wheel') {
      $delta = [int]$req.delta
      [NativeInput]::mouse_event(0x0800, 0, 0, $delta, [UIntPtr]::Zero)
    } elseif ($req.type -eq 'sequence') {
      foreach ($step in @($req.steps)) { Invoke-Step $step }
    } elseif ($req.type -eq 'text') {
      [NativeInput]::TypeText([string]$req.text)
    } else {
      Send-KeyCombo ([string]$req.keylist)
    }
    Write-Output "OK"
  } catch {
    Write-Output ("ERR:" + $_.Exception.Message)
  }
  [Console]::Out.Flush()
}
