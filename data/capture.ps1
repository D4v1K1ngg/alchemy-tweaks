# "Desfazer de verdade": antes de um ajuste do catalogo mudar algo, o valor atual e guardado; Reverter devolve exatamente ele.
# A captura acontece na hora, no comando que vai escrever (reg, servicos, tarefas, bcdedit), entao pega tambem lacos e variaveis.
$global:CaptureId = $null

function Get-CaptureRegPath {
    param([string]$Path)
    $hives = @{ HKLM = 'HKEY_LOCAL_MACHINE'; HKCU = 'HKEY_CURRENT_USER'; HKCR = 'HKEY_CLASSES_ROOT'; HKU = 'HKEY_USERS' }
    $parts = ($Path -replace '^Registry::', '') -split '\\', 2
    $hive = $parts[0].TrimEnd(':')
    if ($hives.ContainsKey($hive)) { $hive = $hives[$hive] }
    return "Registry::$hive\$($parts[1])"
}

# le o estado atual de um item; lanca erro quando nao da para ler (nunca confunde "sem acesso" com "nao existe")
function Read-CaptureItem {
    param($Item)
    switch ([string]$Item.Type) {
        'reg' {
            $p = Get-CaptureRegPath $Item.P
            if (-not (Test-Path -LiteralPath $p -ErrorAction Stop)) { return @{ Exists = $false } }
            $key = Get-Item -LiteralPath $p -ErrorAction Stop
            if (@($key.GetValueNames()) -notcontains [string]$Item.N) { return @{ Exists = $false } }
            return @{ Exists = $true; Kind = [string]$key.GetValueKind([string]$Item.N); Value = $key.GetValue([string]$Item.N, $null, 'DoNotExpandEnvironmentNames') }
        }
        'svc' {
            $svc = @(Get-Service -Name $Item.N -ErrorAction SilentlyContinue)
            if ($svc.Count -eq 0) { return @{ Exists = $false } }
            $r = Get-ItemProperty -LiteralPath ('HKLM:\SYSTEM\CurrentControlSet\Services\' + $Item.N) -ErrorAction Stop
            return @{ Exists = $true; Start = [int]$r.Start; Delayed = [int]($r.DelayedAutostart -eq 1); Running = [int]($svc[0].Status -eq 'Running') }
        }
        'task' {
            $full = '\' + ([string]$Item.N).TrimStart('\'); $cut = $full.LastIndexOf('\') + 1
            $t = Get-ScheduledTask -TaskPath $full.Substring(0, $cut) -TaskName $full.Substring($cut) -ErrorAction SilentlyContinue
            if (-not $t) { return @{ Exists = $false } }
            return @{ Exists = $true; Enabled = [int]($t.State -ne 'Disabled') }
        }
        'bcd' { return Get-BcdValueSnapshot -Name $Item.N }
        'dns' {
            $a = Get-NetAdapter -Name $Item.N -ErrorAction Stop
            return @{ Static = [string](Get-ItemProperty -LiteralPath ('HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\Interfaces\' + $a.InterfaceGuid) -ErrorAction SilentlyContinue).NameServer }
        }
        'bind' { return @{ Enabled = [int][bool](Get-NetAdapterBinding -Name $Item.N -ComponentID ms_tcpip6 -ErrorAction Stop).Enabled } }
        'lso' { $l = Get-NetAdapterLso -Name $Item.N -ErrorAction Stop; return @{ V4 = [int][bool]$l.IPv4Enabled; V6 = [int][bool]$l.IPv6Enabled } }
        'adv' { return @{ Value = [string](Get-NetAdapterAdvancedProperty -Name $Item.N -RegistryKeyword $Item.K -ErrorAction Stop).RegistryValue[0] } }
        'mp' { return @{ Day = [int](Get-MpPreference -ErrorAction Stop).ScanScheduleDay } }
        'fw' { return @{ Notify = [string](Get-NetFirewallProfile -Name $Item.N -ErrorAction Stop).NotifyOnListen } }
    }
    throw "Tipo de item desconhecido: $($Item.Type)"
}

function Write-CaptureItem {
    param($Item, $Data)
    switch ([string]$Item.Type) {
        'reg' {
            $p = Get-CaptureRegPath $Item.P
            $name = if ([string]$Item.N) { [string]$Item.N } else { '(default)' }
            if (-not $Data.Exists) { Remove-ItemProperty -LiteralPath $p -Name $name -ErrorAction Stop; return }
            if (-not (Test-Path -LiteralPath $p)) { New-Item -Path $p -Force -ErrorAction Stop | Out-Null }
            $value = switch ([string]$Data.Kind) {
                'Binary'      { , [byte[]]@($Data.Value | Where-Object { $null -ne $_ }) }
                'MultiString' { , [string[]]@($Data.Value | Where-Object { $null -ne $_ }) }
                'DWord'       { [int]$Data.Value }
                'QWord'       { [long]$Data.Value }
                default       { [string]$Data.Value }
            }
            New-ItemProperty -LiteralPath $p -Name $name -Value $value -PropertyType ([string]$Data.Kind) -Force -ErrorAction Stop | Out-Null
        }
        'svc' {
            if (-not $Data.Exists) { return }
            $mode = switch ([int]$Data.Start) { 2 { if ([int]$Data.Delayed) { 'delayed-auto' } else { 'auto' } } 3 { 'demand' } 4 { 'disabled' } default { $null } }
            $now = Read-CaptureItem $Item
            if ($mode -and ($now.Start -ne [int]$Data.Start -or $now.Delayed -ne [int]$Data.Delayed)) { Invoke-AlchemyNativeCommand -FilePath 'sc.exe' -Arguments @('config', [string]$Item.N, 'start=', $mode) | Out-Null }
            # ligar ou parar depende de outros servicos e do momento: o que importa e o tipo de inicio
            if ([int]$Data.Running -and [int]$Data.Start -ne 4) { Start-Service -Name $Item.N -ErrorAction SilentlyContinue }
        }
        'task' {
            if (-not $Data.Exists) { return }
            $full = '\' + ([string]$Item.N).TrimStart('\'); $cut = $full.LastIndexOf('\') + 1
            if ([int]$Data.Enabled) { Enable-ScheduledTask -TaskPath $full.Substring(0, $cut) -TaskName $full.Substring($cut) -ErrorAction Stop | Out-Null }
            else { Disable-ScheduledTask -TaskPath $full.Substring(0, $cut) -TaskName $full.Substring($cut) -ErrorAction Stop | Out-Null }
        }
        'bcd' { Restore-BcdValueSnapshot -Name $Item.N -Snapshot $Data }
        'dns' {
            if ([string]::IsNullOrWhiteSpace([string]$Data.Static)) { Set-DnsClientServerAddress -InterfaceAlias $Item.N -ResetServerAddresses -ErrorAction Stop }
            else { Set-DnsClientServerAddress -InterfaceAlias $Item.N -ServerAddresses @(([string]$Data.Static) -split '[ ,]+' | Where-Object { $_ }) -ErrorAction Stop }
        }
        'bind' { if ([int]$Data.Enabled) { Enable-NetAdapterBinding -Name $Item.N -ComponentID ms_tcpip6 -ErrorAction Stop } else { Disable-NetAdapterBinding -Name $Item.N -ComponentID ms_tcpip6 -ErrorAction Stop } }
        'lso' { Set-NetAdapterLso -Name $Item.N -IPv4Enabled ([bool][int]$Data.V4) -IPv6Enabled ([bool][int]$Data.V6) -ErrorAction Stop }
        'adv' { Set-NetAdapterAdvancedProperty -Name $Item.N -RegistryKeyword $Item.K -RegistryValue ([string]$Data.Value) -ErrorAction Stop }
        'mp' { Set-MpPreference -ScanScheduleDay ([int]$Data.Day) -ErrorAction Stop }
        'fw' { Set-NetFirewallProfile -Name $Item.N -NotifyOnListen ([string]$Data.Notify) -ErrorAction Stop }
    }
}

function Get-CaptureFingerprint {
    param($Data)
    return (@($Data.Keys) | Sort-Object | ForEach-Object { "$_=" + (@($Data[$_] | Where-Object { $null -ne $_ }) -join [char]31) }) -join ';'
}

function Get-CaptureItems {
    param([string]$Id)
    $s = Get-TweakRollbackSnapshot "auto:$Id"
    if (-not $s) { return @() }
    return @($s.Items | Where-Object { $_ })
}

# Fresh = o ajuste ainda nao constava como aplicado. Reaplicar um ajuste sem valor guardado nao captura nada:
# guardaria o valor ja ajustado como se fosse o original.
function Start-Capture {
    param([string]$Id, [bool]$Fresh)
    if ($Fresh -or (Get-TweakRollbackSnapshot "auto:$Id")) { $global:CaptureId = $Id }
}

function Add-Capture {
    param([string]$Type, [string]$Name, [string]$Path = '', [string]$Keyword = '')
    $id = $global:CaptureId
    if (-not $id) { return }
    $item = @{ Type = $Type; N = $Name; P = $Path; K = $Keyword; Key = ("$Type|$Path|$Name|$Keyword").ToLowerInvariant() }
    $items = @(Get-CaptureItems $id)
    if (@($items | Where-Object { $_.Key -eq $item.Key }).Count) { return }
    # outro ajuste aplicado ja guardou este mesmo valor: o original verdadeiro e o dele
    foreach ($other in @($global:RollbackState.Keys | Where-Object { $_ -like 'auto:*' })) {
        $hit = @($global:RollbackState[$other].Items | Where-Object { $_ -and $_.Key -eq $item.Key })
        if ($hit.Count) { $item.Data = $hit[0].Data; break }
    }
    if (-not $item.ContainsKey('Data')) {
        try { $item.Data = Read-CaptureItem $item }
        catch { Write-Log 'WARN' "Nao consegui ler o valor atual de $Name ($($_.Exception.Message)): ao reverter, ele volta ao padrao."; return }
    }
    Set-TweakRollbackSnapshot "auto:$id" @{ Items = @($items) + @($item) }
    if (-not $global:RollbackSaved) { throw 'Nao foi possivel guardar o valor atual; o ajuste nao foi aplicado para nao ficar sem volta.' }
}

# mudancas feitas por cmdlets em pipeline: o estado e lido antes, por ajuste
function Add-ExtraCapture {
    param([string]$Id)
    if (-not $global:CaptureId) { return }
    switch ($Id) {
        '70'  { Get-NetAdapter | Where-Object { $_.Status -eq 'Up' } | ForEach-Object { Add-Capture -Type 'dns' -Name $_.Name } }
        '81'  { Get-NetAdapterBinding -ComponentID ms_tcpip6 -ErrorAction SilentlyContinue | ForEach-Object { Add-Capture -Type 'bind' -Name $_.Name } }
        '83'  { Get-NetAdapterLso -ErrorAction SilentlyContinue | ForEach-Object { Add-Capture -Type 'lso' -Name $_.Name } }
        '84'  { Get-NetAdapterAdvancedProperty -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like '*Interrupt Moderation*' } | ForEach-Object { Add-Capture -Type 'adv' -Name $_.Name -Keyword $_.RegistryKeyword } }
        '106' { Add-Capture -Type 'mp' -Name 'ScanScheduleDay' }
        '114' { Add-Capture -Type 'reg' -Path 'HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management' -Name 'PagingFiles' }
        '112' { 'Domain', 'Private', 'Public' | ForEach-Object { Add-Capture -Type 'fw' -Name $_ } }
    }
}

# devolve os valores guardados, do ultimo para o primeiro, e confere cada um. So apaga o registro se tudo voltou.
function Restore-Captured {
    param([string]$Id)
    $items = @(Get-CaptureItems $Id)
    if (-not $items.Count) { return }
    [array]::Reverse($items)
    $failed = @()
    foreach ($item in $items) {
        try {
            $want = Get-CaptureFingerprint $item.Data
            if ((Get-CaptureFingerprint (Read-CaptureItem $item)) -eq $want) { continue }
            Write-CaptureItem $item $item.Data
            $now = Read-CaptureItem $item
            if ($item.Type -eq 'svc') { if ($now.Start -ne [int]$item.Data.Start) { $failed += $item.N } }
            elseif ((Get-CaptureFingerprint $now) -ne $want) { $failed += $item.N }
        } catch { $failed += "$($item.N) ($($_.Exception.Message))" }
    }
    if ($failed.Count) { throw "Nao consegui devolver o valor anterior de: $($failed -join ', ')" }
    Remove-TweakRollbackSnapshot "auto:$Id"
    Write-Output "Valores anteriores devolvidos: $($items.Count)."
}

# reversao de um ajuste: o script do catalogo primeiro; os valores guardados por cima, porque sao os do dono
function Invoke-Revert {
    param([string]$Id, [scriptblock]$Block)
    $had = @(Get-CaptureItems $Id).Count
    $problem = $null
    try { & $Block } catch { $problem = $_ }
    if ($had) { Restore-Captured $Id; if ($problem) { Write-Log 'WARN' "Ajuste $Id : $($problem.Exception.Message) (os valores guardados foram devolvidos)" } }
    elseif ($problem) { throw $problem }
}

function Set-Service { if ($global:CaptureId -and $args.Count) { Add-Capture -Type 'svc' -Name (@($args | Where-Object { "$_" -notlike '-*' })[0]) }; Microsoft.PowerShell.Management\Set-Service @args }
function Stop-Service { if ($global:CaptureId -and $args.Count) { Add-Capture -Type 'svc' -Name (@($args | Where-Object { "$_" -notlike '-*' })[0]) }; Microsoft.PowerShell.Management\Stop-Service @args }
function schtasks {
    $a = @($args | ForEach-Object { "$_" })
    $at = [array]::IndexOf($a, '/TN')
    if ($global:CaptureId -and $a[0] -ieq '/Change' -and $at -ge 0) { Add-Capture -Type 'task' -Name $a[$at + 1] }
    & schtasks.exe @args
}
