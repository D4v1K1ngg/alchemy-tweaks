[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$global:StateDir = "$env:ProgramData\AlchemyTweaks\state"
$global:RollbackStatePath = Join-Path $global:StateDir "rollback-state.json"
$global:RollbackState = @{}
function Write-Log { param([string]$Level = "INFO", [string]$Msg) Write-Output ("@@LOG|{0}|{1}" -f $Level, $Msg) }
function Invoke-AlchemyNativeCommand {
    param(
        [Parameter(Mandatory)][string]$FilePath,
        [string[]]$Arguments = @(),
        [int[]]$SuccessExitCodes = @(0)
    )

    try {
        $cmd = Get-Command $FilePath -CommandType Application -ErrorAction Stop
        $output = @(& $cmd.Source @Arguments 2>&1)
        $exitCode = if ($null -ne $LASTEXITCODE) { [int]$LASTEXITCODE } else { 0 }
        $script:LastAlchemyNativeExitCode = $exitCode

        if ($SuccessExitCodes -notcontains $exitCode) {
            $detail = ($output | ForEach-Object { [string]$_ }) -join [Environment]::NewLine
            if ([string]::IsNullOrWhiteSpace($detail)) {
                $detail = "Comando retornou codigo $exitCode."
            }

            $argText = if ($Arguments.Count -gt 0) { $Arguments -join ' ' } else { "" }
            throw "Falha ao executar '$FilePath $argText': $detail"
        }

        if ($output.Count -gt 0) {
            $output | ForEach-Object { [string]$_ }
        }
    } catch {
        throw
    }
}

# Wrappers intencionais: varios tweaks chamam executaveis nativos diretamente.
# Ao sombrear os nomes, falhas deixam de passar silenciosamente pelos scriptblocks.
function reg {
    param([Parameter(ValueFromRemainingArguments=$true)][string[]]$Arguments)
    if ($global:CaptureId -and $Arguments.Count -gt 1 -and ($Arguments[0] -ieq 'add' -or $Arguments[0] -ieq 'delete')) {
        $at = -1
        for ($i = 2; $i -lt $Arguments.Count; $i++) { if ($Arguments[$i] -ieq '/v' -or $Arguments[$i] -ieq '/ve') { $at = $i; break } }
        if ($at -ge 0) { Add-Capture -Type 'reg' -Path $Arguments[1] -Name $(if ($Arguments[$at] -ieq '/ve') { '' } else { $Arguments[$at + 1] }) }
    }
    Invoke-AlchemyNativeCommand -FilePath "reg.exe" -Arguments $Arguments
}

function bcdedit {
    param([Parameter(ValueFromRemainingArguments=$true)][string[]]$Arguments)

    $successCodes = @(0)
    if ($Arguments.Count -gt 0 -and $Arguments[0] -ieq "/deletevalue") {
        # Idempotencia: remover um valor inexistente nao deve quebrar a reversao.
        $successCodes = @(0, 1)
    }

    if ($global:CaptureId -and $Arguments.Count -gt 2 -and $Arguments[0] -ieq "/set") { Add-Capture -Type 'bcd' -Name $Arguments[$Arguments.Count - 2] }

    Invoke-AlchemyNativeCommand -FilePath "bcdedit.exe" -Arguments $Arguments -SuccessExitCodes $successCodes
}

function powercfg {
    param([Parameter(ValueFromRemainingArguments=$true)][string[]]$Arguments)
    Invoke-AlchemyNativeCommand -FilePath "powercfg.exe" -Arguments $Arguments
}

function netsh {
    param([Parameter(ValueFromRemainingArguments=$true)][string[]]$Arguments)
    Invoke-AlchemyNativeCommand -FilePath "netsh.exe" -Arguments $Arguments
}

function ConvertTo-PlainObject {
    param($InputObject)

    if ($null -eq $InputObject) { return $null }

    # Valores do provider do registro vem embrulhados em PSObject e casariam com [pscustomobject]
    # (virando {"Length":3}); desembrulha primitivos antes.
    if ($InputObject -is [string]) { return [string]$InputObject }
    if ($InputObject -is [ValueType]) { return $InputObject.psobject.BaseObject }

    if ($InputObject -is [System.Collections.IDictionary]) {
        $result = @{}
        foreach ($key in $InputObject.Keys) {
            $result[[string]$key] = ConvertTo-PlainObject -InputObject $InputObject[$key]
        }
        return $result
    }

    if ($InputObject -is [pscustomobject]) {
        $result = @{}
        foreach ($prop in $InputObject.PSObject.Properties) {
            $result[$prop.Name] = ConvertTo-PlainObject -InputObject $prop.Value
        }
        return $result
    }

    if (($InputObject -is [System.Collections.IEnumerable]) -and -not ($InputObject -is [string])) {
        $items = @()
        foreach ($item in $InputObject) {
            $items += ,(ConvertTo-PlainObject -InputObject $item)
        }
        return $items
    }

    return $InputObject
}

function Save-RollbackState {
    try {
        if (-not (Test-Path $global:StateDir)) {
            New-Item -ItemType Directory -Path $global:StateDir -Force -EA Stop | Out-Null
        }
        $plain = ConvertTo-PlainObject -InputObject $global:RollbackState
        $json  = $plain | ConvertTo-Json -Depth 10
        Set-Content -Path $global:RollbackStatePath -Value $json -Encoding UTF8 -EA Stop
        $global:RollbackSaved = $true
    } catch {
        $global:RollbackSaved = $false
        Write-Log "WARN" "Falha ao salvar estado de reversao: $_"
    }
}

function Initialize-RollbackState {
    try {
        if (-not (Test-Path $global:StateDir)) {
            New-Item -ItemType Directory -Path $global:StateDir -Force -EA Stop | Out-Null
        }

        if (Test-Path $global:RollbackStatePath) {
            $raw = Get-Content -Path $global:RollbackStatePath -Raw -EA Stop
            if (-not [string]::IsNullOrWhiteSpace($raw)) {
                $loaded = $raw | ConvertFrom-Json -EA Stop
                $global:RollbackState = ConvertTo-PlainObject -InputObject $loaded
            } else {
                $global:RollbackState = @{}
            }
        } else {
            $global:RollbackState = @{}
        }

        if (-not ($global:RollbackState -is [hashtable])) {
            $global:RollbackState = @{}
        }
        Write-Log "INFO" "Estado de reversao carregado: $($global:RollbackState.Count) snapshot(s)"
    } catch {
        $global:RollbackState = @{}
        Write-Log "WARN" "Falha ao carregar estado de reversao: $_"
    }
}

function Set-TweakRollbackSnapshot {
    param(
        [string]$Id,
        [hashtable]$Data
    )
    if ([string]::IsNullOrWhiteSpace($Id)) { return }
    if (-not ($global:RollbackState -is [hashtable])) { $global:RollbackState = @{} }
    $global:RollbackState[$Id] = ConvertTo-PlainObject -InputObject $Data
    Save-RollbackState
}

# guarda o original uma unica vez: reaplicar um ajuste nao pode trocar o original pelo valor ja ajustado
function Save-OriginalSnapshot {
    param([string]$Id, [hashtable]$Data)
    if (-not (Get-TweakRollbackSnapshot $Id)) { Set-TweakRollbackSnapshot $Id $Data }
}

function Get-TweakRollbackSnapshot {
    param([string]$Id)
    if (($global:RollbackState -is [hashtable]) -and $global:RollbackState.ContainsKey($Id)) {
        return $global:RollbackState[$Id]
    }
    return $null
}

function Remove-TweakRollbackSnapshot {
    param([string]$Id)
    if (($global:RollbackState -is [hashtable]) -and $global:RollbackState.ContainsKey($Id)) {
        [void]$global:RollbackState.Remove($Id)
        Save-RollbackState
    }
}

function Get-RegistryValueSnapshot {
    param(
        [string]$Path,
        [string]$Name
    )

    try {
        $null  = Get-ItemProperty -Path $Path -Name $Name -EA Stop
        $item  = Get-Item -Path $Path -EA Stop
        $value = (Get-ItemPropertyValue -Path $Path -Name $Name -EA Stop)
        return @{
            Exists = $true
            Kind   = [string]$item.GetValueKind($Name)
            Value  = $value
        }
    } catch {
        return @{ Exists = $false }
    }
}

function Restore-RegistryValueSnapshot {
    param(
        [string]$Path,
        [string]$Name,
        $Snapshot
    )

    $exists = $false
    try { $exists = [bool]$Snapshot.Exists } catch { $exists = $false }

    if (-not $exists) {
        Remove-ItemProperty -Path $Path -Name $Name -EA SilentlyContinue
        return
    }

    if (-not (Test-Path $Path)) {
        New-Item -Path $Path -Force -EA SilentlyContinue | Out-Null
    }

    $kind  = "String"
    $value = $null

    try { if ($Snapshot.ContainsKey("Kind")) { $kind = [string]$Snapshot["Kind"] } else { $kind = [string]$Snapshot.Kind } } catch {}
    try { if ($Snapshot.ContainsKey("Value")) { $value = $Snapshot["Value"] } else { $value = $Snapshot.Value } } catch {}

    # backups gravados pelo script antigo perderam o numero e ficaram como {}: volta ao padrao do Windows, avisando
    if (($value -is [System.Collections.IDictionary]) -and $value.Count -eq 0) {
        Remove-ItemProperty -Path $Path -Name $Name -EA SilentlyContinue
        Write-Log "WARN" "O valor original de $Name se perdeu num backup antigo: voltou ao padrao do Windows."
        return
    }

    try {
        Remove-ItemProperty -Path $Path -Name $Name -EA SilentlyContinue
        New-ItemProperty -Path $Path -Name $Name -Value $value -PropertyType $kind -Force -EA Stop | Out-Null
    } catch {
        Set-ItemProperty -Path $Path -Name $Name -Value $value -Force -EA SilentlyContinue | Out-Null
    }
}

function Get-ActivePowerSchemeGuid {
    try {
        $raw = (powercfg /getactivescheme 2>$null | Out-String)
        $m = [regex]::Match($raw, '([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})')
        if ($m.Success) { return $m.Groups[1].Value.ToLowerInvariant() }
    } catch {}
    return $null
}

function Restore-ActivePowerScheme {
    param(
        [string]$SchemeGuid,
        [string]$FallbackGuid = "381b4222-f694-41f0-9685-ff5bb260df2e"
    )

    if (-not [string]::IsNullOrWhiteSpace($SchemeGuid)) {
        powercfg -setactive $SchemeGuid 2>$null | Out-Null
    } else {
        powercfg -setactive $FallbackGuid 2>$null | Out-Null
    }
}

function Get-BcdValueSnapshot {
    param([string]$Name)

    try {
        $raw = (bcdedit /enum 2>$null | Out-String)
        $rx  = '(?im)^\s*' + [regex]::Escape($Name) + '\s+([^\r\n]+?)\s*$'
        $m   = [regex]::Match($raw, $rx)
        if ($m.Success) {
            return @{
                Exists = $true
                Value  = $m.Groups[1].Value.Trim()
            }
        }
    } catch {}

    return @{ Exists = $false; Value = $null }
}

function Restore-BcdValueSnapshot {
    param(
        [string]$Name,
        $Snapshot
    )

    $exists = $false
    $value  = $null
    try { if ($Snapshot.ContainsKey("Exists")) { $exists = [bool]$Snapshot["Exists"] } else { $exists = [bool]$Snapshot.Exists } } catch {}
    try { if ($Snapshot.ContainsKey("Value"))  { $value  = $Snapshot["Value"]  } else { $value  = $Snapshot.Value  } } catch {}

    if ($exists -and -not [string]::IsNullOrWhiteSpace([string]$value)) {
        bcdedit /set $Name $value 2>$null | Out-Null
    } else {
        bcdedit /deletevalue $Name 2>$null | Out-Null
    }
}
Initialize-RollbackState
