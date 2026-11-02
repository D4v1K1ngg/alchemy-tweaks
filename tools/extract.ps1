$ErrorActionPreference='Stop'
$global:TweaksMaster = [System.Collections.Generic.List[hashtable]]::new()
function Add-Tweak {
    param([string]$Id, [string]$Cat, [string]$Nome, [string]$Desc,
          [scriptblock]$Apply, [scriptblock]$Remove)
    $global:TweaksMaster.Add(@{
        Id          = $Id
        Cat         = $Cat
        Nome        = $Nome
        Desc        = $Desc
        Apply          = $Apply
        Remove         = $Remove
        RiskLevel      = $null
        RiskMessage    = $null
        BenefitMessage = $null
    })
}
# ── CATEGORIA: OTIMIZACAO (Tweaks 01-40) ─────────────────────

Add-Tweak "01" "Otimizacao" "Prioridade Maxima para Jogos" `
    "Configura prioridade alta GPU e CPU para processos de jogos" `
    { reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" /v "GPU Priority" /t REG_DWORD /d 8 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" /v "Priority" /t REG_DWORD /d 6 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" /v "Scheduling Category" /t REG_SZ /d "High" /f 2>$null | Out-Null } `
    { $k="HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games"
      Remove-ItemProperty -Path $k -Name "GPU Priority","Priority","Scheduling Category" -EA SilentlyContinue }

Add-Tweak "02" "Otimizacao" "Desativar SuperFetch" `
    "Desativa SuperFetch para reduzir uso de disco e RAM" `
    { Stop-Service "SysMain" -Force -EA SilentlyContinue
      Set-Service  "SysMain" -StartupType Disabled -EA SilentlyContinue } `
    { Set-Service "SysMain" -StartupType Manual -EA SilentlyContinue
      Start-Service "SysMain" -EA SilentlyContinue }

Add-Tweak "03" "Otimizacao" "Otimizar SysMain" `
    "Configura servico SysMain para melhor performance" `
    { Set-Service "SysMain" -StartupType Manual -EA SilentlyContinue
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management\PrefetchParameters" /v "EnablePrefetcher" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management\PrefetchParameters" /v "EnablePrefetcher" /t REG_DWORD /d 3 /f 2>$null | Out-Null
      Set-Service "SysMain" -StartupType Automatic -EA SilentlyContinue }

Add-Tweak "04" "Otimizacao" "Manter Nucleos Ativos" `
    "Mantem 100% dos nucleos da CPU disponiveis (anti-core parking)" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Power\PowerSettings\54533251-82be-4824-96c1-47b60b740d00\0cc5b647-c1df-4637-891a-dec35c318583" /v "ValueMax" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      bcdedit /set "{current}" numproc 0 2>$null | Out-Null } `
    { bcdedit /deletevalue "{current}" numproc 2>$null | Out-Null }

Add-Tweak "05" "Otimizacao" "Limitar Apps em Background" `
    "Reduz aplicativos em segundo plano drasticamente" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\BackgroundAccessApplications" /v "GlobalUserDisabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\BackgroundAccessApplications" /v "GlobalUserDisabled" /t REG_DWORD /d 0 /f 2>$null | Out-Null }

Add-Tweak "06" "Otimizacao" "Desativar Power Throttling" `
    "Remove limitacoes de energia da CPU" `
    { Set-TweakRollbackSnapshot "06" @{
          ActivePowerScheme  = Get-ActivePowerSchemeGuid
          PowerThrottlingOff = Get-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Power\PowerThrottling" -Name "PowerThrottlingOff"
      }
      powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61 2>$null | Out-Null
      powercfg -setactive e9a42b02-d5df-448d-aa00-03f14749eb61 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Power\PowerThrottling" /v "PowerThrottlingOff" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { $snap = Get-TweakRollbackSnapshot "06"
      if ($snap) {
          Restore-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Power\PowerThrottling" -Name "PowerThrottlingOff" -Snapshot $snap.PowerThrottlingOff
          Restore-ActivePowerScheme -SchemeGuid ([string]$snap.ActivePowerScheme)
          Remove-TweakRollbackSnapshot "06"
      } else {
          reg delete "HKLM\SYSTEM\CurrentControlSet\Control\Power\PowerThrottling" /v "PowerThrottlingOff" /f 2>$null | Out-Null
          powercfg -setactive 381b4222-f694-41f0-9685-ff5bb260df2e 2>$null | Out-Null
      } }

Add-Tweak "07" "Otimizacao" "Otimizar Prioridades" `
    "Ajusta divisao de prioridades Win32PrioritySeparation=38" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\PriorityControl" /v "Win32PrioritySeparation" /t REG_DWORD /d 38 /f 2>$null | Out-Null } `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\PriorityControl" /v "Win32PrioritySeparation" /t REG_DWORD /d 2 /f 2>$null | Out-Null }

Add-Tweak "08" "Otimizacao" "Prioridade Especifica para Apps" `
    "Configura prioridade CpuPriorityClass=3 para dwm.exe" `
    { reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options\dwm.exe\PerfOptions" /v "CpuPriorityClass" /t REG_DWORD /d 3 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options\dwm.exe\PerfOptions" -Name "CpuPriorityClass" -EA SilentlyContinue }

Add-Tweak "09" "Otimizacao" "Desativar Game DVR" `
    "Desativa gravacao de jogos e flags FSE do Windows" `
    { reg add "HKCU\System\GameConfigStore" /v "GameDVR_Enabled" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\GameDVR" /v "AppCaptureEnabled" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\SOFTWARE\Microsoft\GameBar" /v "AutoGameModeEnabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { reg add "HKCU\System\GameConfigStore" /v "GameDVR_Enabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\GameDVR" /v "AppCaptureEnabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "10" "Otimizacao" "Minimizar Interferencias" `
    "Reduz interferencias em segundo plano (SystemResponsiveness=0)" `
    { reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile" /v "SystemResponsiveness" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile" /v "SystemResponsiveness" /t REG_DWORD /d 20 /f 2>$null | Out-Null }

Add-Tweak "11" "Otimizacao" "Reduzir Input Lag" `
    "Desativa aceleracao do mouse para reduzir latencia de entrada" `
    { reg add "HKCU\Control Panel\Mouse" /v "MouseSpeed" /t REG_SZ /d "0" /f 2>$null | Out-Null
      reg add "HKCU\Control Panel\Mouse" /v "MouseThreshold1" /t REG_SZ /d "0" /f 2>$null | Out-Null
      reg add "HKCU\Control Panel\Mouse" /v "MouseThreshold2" /t REG_SZ /d "0" /f 2>$null | Out-Null } `
    { reg add "HKCU\Control Panel\Mouse" /v "MouseSpeed" /t REG_SZ /d "1" /f 2>$null | Out-Null
      reg add "HKCU\Control Panel\Mouse" /v "MouseThreshold1" /t REG_SZ /d "6" /f 2>$null | Out-Null
      reg add "HKCU\Control Panel\Mouse" /v "MouseThreshold2" /t REG_SZ /d "10" /f 2>$null | Out-Null }

Add-Tweak "12" "Otimizacao" "Desativar MPO / Overlays" `
    "Desativa overlays multiplos e MultiplaneOverlay para estabilidade" `
    { reg add "HKLM\SOFTWARE\Microsoft\Windows\Dwm" /v "OverlayTestMode" /t REG_DWORD /d 5 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows\Dwm" -Name "OverlayTestMode" -EA SilentlyContinue }

Add-Tweak "13" "Otimizacao" "GPU Alto Desempenho" `
    "Configura GPU para maximo desempenho (HwSchMode=2)" `
    { Set-TweakRollbackSnapshot "13" @{
          HwSchMode        = Get-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers" -Name "HwSchMode"
          EnablePreemption = Get-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers\Scheduler" -Name "EnablePreemption"
      }
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\GraphicsDrivers" /v "HwSchMode" /t REG_DWORD /d 2 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\GraphicsDrivers\Scheduler" /v "EnablePreemption" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { $snap = Get-TweakRollbackSnapshot "13"
      if ($snap) {
          Restore-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers" -Name "HwSchMode" -Snapshot $snap.HwSchMode
          Restore-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers\Scheduler" -Name "EnablePreemption" -Snapshot $snap.EnablePreemption
          Remove-TweakRollbackSnapshot "13"
      } else {
          Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers" -Name "HwSchMode" -EA SilentlyContinue
          Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers\Scheduler" -Name "EnablePreemption" -EA SilentlyContinue
      } }

Add-Tweak "14" "Otimizacao" "Reduzir Timeouts GPU" `
    "Aumenta tempo de resposta da GPU (TDR Fix: TdrDelay=10)" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\GraphicsDrivers" /v "TdrDelay" /t REG_DWORD /d 10 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\GraphicsDrivers" /v "TdrDdiDelay" /t REG_DWORD /d 10 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers" -Name "TdrDelay","TdrDdiDelay" -EA SilentlyContinue }

Add-Tweak "15" "Otimizacao" "Otimizar Kernel" `
    "Otimizacoes avancadas do nucleo: LargeSystemCache=0, SecondLevelDataCache=0" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" /v "LargeSystemCache" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" /v "SecondLevelDataCache" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" -Name "LargeSystemCache","SecondLevelDataCache" -EA SilentlyContinue }

Add-Tweak "16" "Otimizacao" "Otimizar RAM" `
    "Melhora gerenciamento de RAM: DisablePagingExecutive=1" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" /v "ClearPageFileAtShutdown" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" /v "DisablePagingExecutive" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" /v "DisablePagingExecutive" /t REG_DWORD /d 0 /f 2>$null | Out-Null }

Add-Tweak "17" "Otimizacao" "Jogos Online" `
    "Otimiza TCP para jogos: autotuninglevel, chimney, dca, netdma" `
    { netsh int tcp set global autotuninglevel=normal 2>$null | Out-Null
      netsh int tcp set global chimney=enabled 2>$null | Out-Null
      netsh int tcp set global dca=enabled 2>$null | Out-Null
      netsh int tcp set global netdma=enabled 2>$null | Out-Null
      netsh int tcp set global timestamps=disabled 2>$null | Out-Null } `
    { netsh int tcp set global autotuninglevel=disabled 2>$null | Out-Null }

Add-Tweak "18" "Otimizacao" "Otimizar SSD" `
    "Ativa TRIM e otimiza NTFS (NtfsDisableLastAccessUpdate=1)" `
    { fsutil behavior set DisableDeleteNotify 0 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\FileSystem" /v "NtfsDisableLastAccessUpdate" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\FileSystem" /v "NtfsDisableLastAccessUpdate" /t REG_DWORD /d 0 /f 2>$null | Out-Null }

Add-Tweak "19" "Otimizacao" "Audio Baixa Latencia" `
    "Reduz latencia de audio para games (Priority=6, Scheduling=High)" `
    { reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Audio" /v "Priority" /t REG_DWORD /d 6 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Audio" /v "Scheduling Category" /t REG_SZ /d "High" /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Audio" -Name "Priority","Scheduling Category" -EA SilentlyContinue }

Add-Tweak "20" "Otimizacao" "Tweaks DWM" `
    "Otimiza Desktop Window Manager: FrameLatency=2, ForceDirectDrawSync=0" `
    { reg add "HKLM\SOFTWARE\Microsoft\Windows\DWM" /v "FrameLatency" /t REG_DWORD /d 2 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows\DWM" /v "ForceDirectDrawSync" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows\DWM" /v "MaxQueuedPresentBuffers" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows\DWM" -Name "FrameLatency","ForceDirectDrawSync","MaxQueuedPresentBuffers" -EA SilentlyContinue }

Add-Tweak "21" "Otimizacao" "Tweaks DPC" `
    "Reduz latencia DPC: DpcTimeout=0, MaximumDpcQueueDepth=1" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" /v "DpcWatchdogProfileOffset" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" /v "DpcTimeout" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" /v "IdealDpcRate" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" /v "MaximumDpcQueueDepth" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" /v "MinimumDpcRate" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" /v "DpcWatchdogPeriod" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" -Name "DpcWatchdogProfileOffset","DpcTimeout","IdealDpcRate","MaximumDpcQueueDepth","MinimumDpcRate","DpcWatchdogPeriod" -EA SilentlyContinue }

Add-Tweak "22" "Otimizacao" "Tweaks Timer do Kernel" `
    "SerializeTimerExpiration, DistributeTimers, InterruptSteeringDisabled" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\FileSystem" /v "MaximumTunnelEntries" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" /v "DistributeTimers" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" /v "SerializeTimerExpiration" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" /v "InterruptSteeringDisabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" -Name "DistributeTimers","SerializeTimerExpiration","InterruptSteeringDisabled" -EA SilentlyContinue
      Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name "MaximumTunnelEntries" -EA SilentlyContinue }

Add-Tweak "23" "Otimizacao" "Tweaks Scheduler" `
    "Otimiza agendador: PriorityControl=50, QuantumLength=20" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" /v "PriorityControl" /t REG_DWORD /d 50 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" /v "DisableOverlappedExecution" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" /v "QuantumLength" /t REG_DWORD /d 20 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" -Name "PriorityControl","DisableOverlappedExecution","QuantumLength" -EA SilentlyContinue }

Add-Tweak "24" "Otimizacao" "Worker Threads" `
    "Aumenta threads criticos/atrasados conforme numero de CPUs" `
    { $cores=(Get-CimInstance Win32_Processor -EA SilentlyContinue|Measure-Object -Property NumberOfLogicalProcessors -Sum).Sum; if(!$cores){$cores=4}
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Executive" /v "AdditionalCriticalWorkerThreads" /t REG_DWORD /d $cores /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Executive" /v "AdditionalDelayedWorkerThreads" /t REG_DWORD /d $cores /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Executive" -Name "AdditionalCriticalWorkerThreads","AdditionalDelayedWorkerThreads" -EA SilentlyContinue }

Add-Tweak "25" "Otimizacao" "Desativar Dynamic Tick" `
    "bcdedit disabledynamictick yes — timer mais preciso" `
    { Set-TweakRollbackSnapshot "25" @{
          disabledynamictick = Get-BcdValueSnapshot -Name "disabledynamictick"
      }
      bcdedit /set disabledynamictick yes 2>$null | Out-Null } `
    { $snap = Get-TweakRollbackSnapshot "25"
      if ($snap) {
          Restore-BcdValueSnapshot -Name "disabledynamictick" -Snapshot $snap.disabledynamictick
          Remove-TweakRollbackSnapshot "25"
      } else {
          bcdedit /deletevalue disabledynamictick 2>$null | Out-Null
      } }

Add-Tweak "26" "Otimizacao" "Desativar HPET" `
    "Remove relogio HPET e ativa platform tick para menor latencia" `
    { Set-TweakRollbackSnapshot "26" @{
          useplatformclock = Get-BcdValueSnapshot -Name "useplatformclock"
          useplatformtick  = Get-BcdValueSnapshot -Name "useplatformtick"
      }
      bcdedit /deletevalue useplatformclock 2>$null | Out-Null
      bcdedit /set useplatformtick yes 2>$null | Out-Null } `
    { $snap = Get-TweakRollbackSnapshot "26"
      if ($snap) {
          Restore-BcdValueSnapshot -Name "useplatformclock" -Snapshot $snap.useplatformclock
          Restore-BcdValueSnapshot -Name "useplatformtick"  -Snapshot $snap.useplatformtick
          Remove-TweakRollbackSnapshot "26"
      } else {
          bcdedit /deletevalue useplatformtick 2>$null | Out-Null
      } }

Add-Tweak "27" "Otimizacao" "Desativar Hibernacao" `
    "Desativa hibernacao e remove hiberfil.sys" `
    { Set-TweakRollbackSnapshot "27" @{
          HibernateEnabled        = Get-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Power" -Name "HibernateEnabled"
          HibernateEnabledDefault = Get-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Power" -Name "HibernateEnabledDefault"
      }
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Power" /v "HibernateEnabledDefault" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      powercfg /hibernate off 2>$null | Out-Null } `
    { $snap = Get-TweakRollbackSnapshot "27"
      if ($snap) {
          $hibEnabled = $false
          try {
              if ($snap.HibernateEnabled -and $snap.HibernateEnabled.Exists -and ([int]$snap.HibernateEnabled.Value -ne 0)) { $hibEnabled = $true }
              elseif ($snap.HibernateEnabledDefault -and $snap.HibernateEnabledDefault.Exists -and ([int]$snap.HibernateEnabledDefault.Value -ne 0)) { $hibEnabled = $true }
          } catch {}
          if ($hibEnabled) { powercfg /hibernate on 2>$null | Out-Null } else { powercfg /hibernate off 2>$null | Out-Null }
          Restore-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Power" -Name "HibernateEnabledDefault" -Snapshot $snap.HibernateEnabledDefault
          Remove-TweakRollbackSnapshot "27"
      } else {
          reg add "HKLM\SYSTEM\CurrentControlSet\Control\Power" /v "HibernateEnabledDefault" /t REG_DWORD /d 1 /f 2>$null | Out-Null
          powercfg /hibernate on 2>$null | Out-Null
      } }

Add-Tweak "28" "Otimizacao" "Desativar Patches Spectre" `
    "Remove mitigacoes Spectre/Meltdown para maior FPS (alto risco de seguranca)" `
    { Set-TweakRollbackSnapshot "28" @{
          FeatureSettings             = Get-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" -Name "FeatureSettings"
          FeatureSettingsOverride     = Get-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" -Name "FeatureSettingsOverride"
          FeatureSettingsOverrideMask = Get-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" -Name "FeatureSettingsOverrideMask"
      }
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" /v "FeatureSettings" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" /v "FeatureSettingsOverride" /t REG_DWORD /d 3 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" /v "FeatureSettingsOverrideMask" /t REG_DWORD /d 3 /f 2>$null | Out-Null } `
    { $snap = Get-TweakRollbackSnapshot "28"
      if ($snap) {
          Restore-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" -Name "FeatureSettings" -Snapshot $snap.FeatureSettings
          Restore-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" -Name "FeatureSettingsOverride" -Snapshot $snap.FeatureSettingsOverride
          Restore-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" -Name "FeatureSettingsOverrideMask" -Snapshot $snap.FeatureSettingsOverrideMask
          Remove-TweakRollbackSnapshot "28"
      } else {
          Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" -Name "FeatureSettings","FeatureSettingsOverride","FeatureSettingsOverrideMask" -EA SilentlyContinue
      } }

Add-Tweak "29" "Otimizacao" "Refinar MMCSS dos Jogos" `
    "Complementa o perfil Games com SFIO Priority=High e Background Only=False" `
    { Set-TweakRollbackSnapshot "29" @{
          SFIOPriority   = Get-RegistryValueSnapshot -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "SFIO Priority"
          BackgroundOnly = Get-RegistryValueSnapshot -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "Background Only"
      }
      reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" /v "SFIO Priority" /t REG_SZ /d "High" /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" /v "Background Only" /t REG_SZ /d "False" /f 2>$null | Out-Null } `
    { $snap = Get-TweakRollbackSnapshot "29"
      if ($snap) {
          Restore-RegistryValueSnapshot -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "SFIO Priority" -Snapshot $snap.SFIOPriority
          Restore-RegistryValueSnapshot -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "Background Only" -Snapshot $snap.BackgroundOnly
          Remove-TweakRollbackSnapshot "29"
      } else {
          Remove-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "SFIO Priority","Background Only" -EA SilentlyContinue
      } }

Add-Tweak "30" "Otimizacao" "SvcHost Threshold" `
    "Aumenta SvcHostSplitThresholdInKB para sistemas 16GB+" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control" /v "SvcHostSplitThresholdInKB" /t REG_DWORD /d 0x2000000 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control" -Name "SvcHostSplitThresholdInKB" -EA SilentlyContinue }

Add-Tweak "31" "Otimizacao" "Reduzir Atraso de Menus" `
    "MenuShowDelay=20 para uma interface mais responsiva" `
    { Set-TweakRollbackSnapshot "31" @{
          MenuShowDelay = Get-RegistryValueSnapshot -Path "HKCU:\Control Panel\Desktop" -Name "MenuShowDelay"
      }
      reg add "HKCU\Control Panel\Desktop" /v "MenuShowDelay" /t REG_SZ /d "20" /f 2>$null | Out-Null } `
    { $snap = Get-TweakRollbackSnapshot "31"
      if ($snap) {
          Restore-RegistryValueSnapshot -Path "HKCU:\Control Panel\Desktop" -Name "MenuShowDelay" -Snapshot $snap.MenuShowDelay
          Remove-TweakRollbackSnapshot "31"
      } else {
          reg add "HKCU\Control Panel\Desktop" /v "MenuShowDelay" /t REG_SZ /d "400" /f 2>$null | Out-Null
      } }

Add-Tweak "32" "Otimizacao" "Otimizar Mouse Polling" `
    "MouseDataQueueSize=100, IoQueueDepth=128 para USB" `
    { Set-TweakRollbackSnapshot "32" @{
          MouseDataQueueSize      = Get-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Services\mouclass\Parameters" -Name "MouseDataQueueSize"
          TreatAbsoluteAsRelative = Get-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Services\mouhid\Parameters" -Name "TreatAbsoluteAsRelative"
          IoQueueDepth            = Get-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Services\USBXHCI\Parameters" -Name "IoQueueDepth"
      }
      reg add "HKLM\SYSTEM\CurrentControlSet\Services\mouclass\Parameters" /v "MouseDataQueueSize" /t REG_DWORD /d 100 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Services\mouhid\Parameters" /v "TreatAbsoluteAsRelative" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Services\USBXHCI\Parameters" /v "IoQueueDepth" /t REG_DWORD /d 128 /f 2>$null | Out-Null } `
    { $snap = Get-TweakRollbackSnapshot "32"
      if ($snap) {
          Restore-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Services\mouclass\Parameters" -Name "MouseDataQueueSize" -Snapshot $snap.MouseDataQueueSize
          Restore-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Services\mouhid\Parameters" -Name "TreatAbsoluteAsRelative" -Snapshot $snap.TreatAbsoluteAsRelative
          Restore-RegistryValueSnapshot -Path "HKLM:\SYSTEM\CurrentControlSet\Services\USBXHCI\Parameters" -Name "IoQueueDepth" -Snapshot $snap.IoQueueDepth
          Remove-TweakRollbackSnapshot "32"
      } else {
          Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\mouclass\Parameters" -Name "MouseDataQueueSize" -EA SilentlyContinue
          Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\mouhid\Parameters" -Name "TreatAbsoluteAsRelative" -EA SilentlyContinue
          Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\USBXHCI\Parameters" -Name "IoQueueDepth" -EA SilentlyContinue
      } }

Add-Tweak "33" "Otimizacao" "Otimizar Shader Cache" `
    "Aumenta cache de shaders DirectX e NVIDIA para melhor FPS" `
    { Set-TweakRollbackSnapshot "33" @{
          DirectXUserGlobalSettings = Get-RegistryValueSnapshot -Path "HKCU:\Software\Microsoft\DirectX\UserGpuPreferences" -Name "DirectXUserGlobalSettings"
          ShaderCache               = Get-RegistryValueSnapshot -Path "HKCU:\Software\NVIDIA Corporation\Global\NVTweak" -Name "ShaderCache"
          ShaderDiskCache           = Get-RegistryValueSnapshot -Path "HKCU:\Software\NVIDIA Corporation\Global\NVTweak" -Name "ShaderDiskCache"
      }
      reg add "HKCU\Software\Microsoft\DirectX\UserGpuPreferences" /v "DirectXUserGlobalSettings" /t REG_SZ /d "SwapEffectUpgradeEnable=1;GpuPreference=2;" /f 2>$null | Out-Null
      reg add "HKCU\Software\NVIDIA Corporation\Global\NVTweak" /v "ShaderCache" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKCU\Software\NVIDIA Corporation\Global\NVTweak" /v "ShaderDiskCache" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { $snap = Get-TweakRollbackSnapshot "33"
      if ($snap) {
          Restore-RegistryValueSnapshot -Path "HKCU:\Software\Microsoft\DirectX\UserGpuPreferences" -Name "DirectXUserGlobalSettings" -Snapshot $snap.DirectXUserGlobalSettings
          Restore-RegistryValueSnapshot -Path "HKCU:\Software\NVIDIA Corporation\Global\NVTweak" -Name "ShaderCache" -Snapshot $snap.ShaderCache
          Restore-RegistryValueSnapshot -Path "HKCU:\Software\NVIDIA Corporation\Global\NVTweak" -Name "ShaderDiskCache" -Snapshot $snap.ShaderDiskCache
          Remove-TweakRollbackSnapshot "33"
      } else {
          Remove-ItemProperty -Path "HKCU:\Software\Microsoft\DirectX\UserGpuPreferences" -Name "DirectXUserGlobalSettings" -EA SilentlyContinue
          Remove-ItemProperty -Path "HKCU:\Software\NVIDIA Corporation\Global\NVTweak" -Name "ShaderCache","ShaderDiskCache" -EA SilentlyContinue
      } }

Add-Tweak "34" "Otimizacao" "Desativar Windows Search" `
    "Desativa servico WSearch e Cortana para liberar recursos" `
    { Stop-Service "WSearch" -Force -EA SilentlyContinue
      Set-Service "WSearch" -StartupType Disabled -EA SilentlyContinue
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\Windows Search" /v "AllowCortana" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\Windows Search" /v "DisableWebSearch" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { Set-Service "WSearch" -StartupType Manual -EA SilentlyContinue
      Start-Service "WSearch" -EA SilentlyContinue
      Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\Windows Search" -Name "AllowCortana","DisableWebSearch" -EA SilentlyContinue }

Add-Tweak "35" "Otimizacao" "Desativar Win11 Widgets" `
    "Remove widgets do Windows 11 da barra de tarefas" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Dsh" /v "AllowNewsAndInterests" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      Stop-Process -Name "WidgetService" -Force -EA SilentlyContinue } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Dsh" -Name "AllowNewsAndInterests" -EA SilentlyContinue }

Add-Tweak "36" "Otimizacao" "Desativar Copilot" `
    "Desativa Windows Copilot no Windows 11" `
    { reg add "HKCU\Software\Policies\Microsoft\Windows\WindowsCopilot" /v "TurnOffWindowsCopilot" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsCopilot" /v "TurnOffWindowsCopilot" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKCU:\Software\Policies\Microsoft\Windows\WindowsCopilot" -Name "TurnOffWindowsCopilot" -EA SilentlyContinue
      Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsCopilot" -Name "TurnOffWindowsCopilot" -EA SilentlyContinue }

Add-Tweak "37" "Otimizacao" "Otimizar Menu Iniciar Win11" `
    "Menu a esquerda, remove pesquisa, task view e chat" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "TaskbarAl" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Search" /v "SearchboxTaskbarMode" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "ShowTaskViewButton" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "TaskbarMn" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "TaskbarAl" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "ShowTaskViewButton" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "TaskbarMn" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "38" "Otimizacao" "Desativar Algoritmo Nagle" `
    "TcpAckFrequency=1, TCPNoDelay=1 por interface ativa" `
    { $ifaces=Get-NetAdapter|Where-Object{$_.Status -eq "Up"}
      foreach($i in $ifaces){$g=$i.InterfaceGuid
        reg add "HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\Interfaces\$g" /v "TcpAckFrequency" /t REG_DWORD /d 1 /f 2>$null | Out-Null
        reg add "HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\Interfaces\$g" /v "TCPNoDelay" /t REG_DWORD /d 1 /f 2>$null | Out-Null } } `
    { $ifaces=Get-NetAdapter|Where-Object{$_.Status -eq "Up"}
      foreach($i in $ifaces){$g=$i.InterfaceGuid
        Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\Interfaces\$g" -Name "TcpAckFrequency","TCPNoDelay" -EA SilentlyContinue } }

Add-Tweak "39" "Otimizacao" "Remover Network Throttling" `
    "NetworkThrottlingIndex=0xFFFFFFFF para jogos" `
    { reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile" /v "NetworkThrottlingIndex" /t REG_DWORD /d 0xFFFFFFFF /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" /v "NetworkThrottlingIndex" /t REG_DWORD /d 0xFFFFFFFF /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile" -Name "NetworkThrottlingIndex" -EA SilentlyContinue
      Remove-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "NetworkThrottlingIndex" -EA SilentlyContinue }

Add-Tweak "40" "Privacidade" "Privacidade Total" `
    "Desativa telemetria, rastreamento, publicidade e localizacao" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\DataCollection" /v "AllowTelemetry" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo" /v "Enabled" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\System" /v "PublishUserActivities" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\System" /v "UploadUserActivities" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\location" /v "Value" /t REG_SZ /d "Deny" /f 2>$null | Out-Null } `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\DataCollection" /v "AllowTelemetry" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo" /v "Enabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\location" /v "Value" /t REG_SZ /d "Allow" /f 2>$null | Out-Null }

# ── CATEGORIA: GPEDIT (Tweaks 41-56) ─────────────────────────

Add-Tweak "41" "Privacidade" "Desativar Telemetria" `
    "Remove telemetria completa: DiagTrack desativado" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\DataCollection" /v "AllowTelemetry" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\DataCollection" /v "AllowTelemetry" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      Stop-Service "DiagTrack" -Force -EA SilentlyContinue; Set-Service "DiagTrack" -StartupType Disabled -EA SilentlyContinue } `
    { Set-Service "DiagTrack" -StartupType Automatic -EA SilentlyContinue
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\DataCollection" /v "AllowTelemetry" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "42" "GPEdit" "Plano Energia Maximo" `
    "Aplica plano High Performance 8c5e7fda via powercfg" `
    { Set-TweakRollbackSnapshot "42" @{
          ActivePowerScheme = Get-ActivePowerSchemeGuid
      }
      powercfg -duplicatescheme 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c 2>$null | Out-Null
      powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c 2>$null | Out-Null } `
    { $snap = Get-TweakRollbackSnapshot "42"
      if ($snap) {
          Restore-ActivePowerScheme -SchemeGuid ([string]$snap.ActivePowerScheme)
          Remove-TweakRollbackSnapshot "42"
      } else {
          powercfg -setactive 381b4222-f694-41f0-9685-ff5bb260df2e 2>$null | Out-Null
      } }

Add-Tweak "43" "GPEdit" "Desativar Game Bar" `
    "Desativa recursos de gravacao e Game Bar via registro" `
    { reg add "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\GameDVR" /v "AppCaptureEnabled" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\System\GameConfigStore" /v "GameDVR_Enabled" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\GameDVR" /v "AppCaptureEnabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKCU\System\GameConfigStore" /v "GameDVR_Enabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "44" "GPEdit" "Otimizar Agendamento" `
    "Win32PrioritySeparation=38 para priorizar aplicativos foreground" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\PriorityControl" /v "Win32PrioritySeparation" /t REG_DWORD /d 38 /f 2>$null | Out-Null } `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\PriorityControl" /v "Win32PrioritySeparation" /t REG_DWORD /d 2 /f 2>$null | Out-Null }

Add-Tweak "45" "Servicos" "Desativar Servicos Xbox" `
    "Para XblAuthManager, XblGameSave, XboxNetApiSvc, XboxGipSvc" `
    { foreach($s in @("XblAuthManager","XblGameSave","XboxNetApiSvc","XboxGipSvc")){
        Stop-Service $s -Force -EA SilentlyContinue; Set-Service $s -StartupType Disabled -EA SilentlyContinue } } `
    { foreach($s in @("XblAuthManager","XblGameSave","XboxNetApiSvc","XboxGipSvc")){
        Set-Service $s -StartupType Manual -EA SilentlyContinue } }

Add-Tweak "46" "GPEdit" "Otimizar Rede via Policy" `
    "autotuninglevel=normal, chimney=enabled via netsh" `
    { netsh int tcp set global autotuninglevel=normal 2>$null | Out-Null
      netsh int tcp set global chimney=enabled 2>$null | Out-Null } `
    { netsh int tcp set global autotuninglevel=disabled 2>$null | Out-Null
      netsh int tcp set global chimney=disabled 2>$null | Out-Null }

Add-Tweak "47" "GPEdit" "Desativar Efeitos Visuais" `
    "VisualFXSetting=2 — melhor desempenho" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\VisualEffects" /v "VisualFXSetting" /t REG_DWORD /d 2 /f 2>$null | Out-Null } `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\VisualEffects" /v "VisualFXSetting" /t REG_DWORD /d 0 /f 2>$null | Out-Null }

Add-Tweak "48" "GPEdit" "Otimizar Paginacao" `
    "DisablePagingExecutive=1 — mantem kernel na RAM" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" /v "DisablePagingExecutive" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" /v "DisablePagingExecutive" /t REG_DWORD /d 0 /f 2>$null | Out-Null }

Add-Tweak "49" "GPEdit" "Politicas Tela de Bloqueio" `
    "Desativa camera e slideshow da tela de bloqueio via policy" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\Personalization" /v "NoLockScreenCamera" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\Personalization" /v "NoLockScreenSlideshow" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\Personalization" -Name "NoLockScreenCamera","NoLockScreenSlideshow" -EA SilentlyContinue }

Add-Tweak "50" "GPEdit" "Sugestoes e Apps Pre-instalados" `
    "Desativa ContentDelivery, Cloud features e apps silenciosos" `
    { $c="HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager"
      foreach($v in @("ContentDeliveryAllowed","OemPreInstalledAppsEnabled","PreInstalledAppsEnabled","PreInstalledAppsEverEnabled","SilentInstalledAppsEnabled","SubscribedContent-338387Enabled","SubscribedContent-338388Enabled","SubscribedContent-338389Enabled","SubscribedContent-353698Enabled","SystemPaneSuggestionsEnabled")){
        reg add $c /v $v /t REG_DWORD /d 0 /f 2>$null | Out-Null }
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\CloudContent" /v "DisableWindowsConsumerFeatures" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\CloudContent" /v "DisableSoftLanding" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { $c="HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager"
      foreach($v in @("ContentDeliveryAllowed","OemPreInstalledAppsEnabled","PreInstalledAppsEnabled","SilentInstalledAppsEnabled","SystemPaneSuggestionsEnabled")){
        reg add $c /v $v /t REG_DWORD /d 1 /f 2>$null | Out-Null }
      Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\CloudContent" -Name "DisableWindowsConsumerFeatures","DisableSoftLanding" -EA SilentlyContinue }

Add-Tweak "51" "Privacidade" "Privacidade de Publicidade" `
    "Desativa ID de publicidade, MSA e notificacoes de sync" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo" /v "Enabled" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\PolicyManager\current\device\AdvertisingInfo" /v "AllowMSA" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "ShowSyncProviderNotifications" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo" /v "Enabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "ShowSyncProviderNotifications" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "52" "GPEdit" "Rastreamento de Atividades Off" `
    "Desativa Activity Feed, UploadUserActivities e background search" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\System" /v "UploadUserActivities" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\System" /v "EnableActivityFeed" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Search" /v "BackgroundAppGlobalToggle" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\System" -Name "UploadUserActivities","EnableActivityFeed" -EA SilentlyContinue
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Search" /v "BackgroundAppGlobalToggle" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "53" "GPEdit" "Desativar Feedback Windows" `
    "Remove SIUF, AutoLogger Diagtrack-Listener e SQMLogger" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\DataCollection" /v "DoNotShowFeedbackNotifications" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\DataCollection" /v "DisableEnterpriseAuthProxy" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\DataCollection" /v "MaxTelemetryAllowed" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Siuf\Rules" /v "NumberOfSIUFInPeriod" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\Control Panel\International\User Profile" /v "HttpAcceptLanguageOptOut" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\WMI\AutoLogger\AutoLogger-Diagtrack-Listener" /v "Start" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\WMI\AutoLogger\SQMLogger" /v "Start" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\DataCollection" -Name "DoNotShowFeedbackNotifications","DisableEnterpriseAuthProxy","MaxTelemetryAllowed" -EA SilentlyContinue
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\WMI\AutoLogger\AutoLogger-Diagtrack-Listener" /v "Start" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\WMI\AutoLogger\SQMLogger" /v "Start" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "54" "GPEdit" "Politicas Windows Update" `
    "Impede WU de forcar reinicializacoes automaticas" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate" /v "SetDisablePauseUXAccess" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate" /v "SetDisableUXWUAccess" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate" -Name "SetDisablePauseUXAccess","SetDisableUXWUAccess" -EA SilentlyContinue }

Add-Tweak "55" "GPEdit" "Politicas Windows Store" `
    "AutoDownload=2: desativa download automatico de apps" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\WindowsStore" /v "AutoDownload" /t REG_DWORD /d 2 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Policies\Microsoft\WindowsStore" /v "DisableStoreApps" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\WindowsStore" -Name "AutoDownload" -EA SilentlyContinue }

Add-Tweak "56" "GPEdit" "Politica Conectividade Rede" `
    "NoActiveProbe=1 — desativa probe NCSI de conectividade" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\NetworkConnectivityStatusIndicator" /v "NoActiveProbe" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\NetworkConnectivityStatusIndicator" -Name "NoActiveProbe" -EA SilentlyContinue }

# ── CATEGORIA: ALCHEMY PREMIUM (Tweaks 57-69) ────────────────

Add-Tweak "57" "Privacidade" "PRIVACIDADE TOTAL" `
    "Combo: Telemetria + Cortana + Rastreamento completo OFF" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\DataCollection" /v "AllowTelemetry" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\DataCollection" /v "AllowTelemetry" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      Stop-Service "DiagTrack" -Force -EA SilentlyContinue; Set-Service "DiagTrack" -StartupType Disabled -EA SilentlyContinue
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\Windows Search" /v "AllowCortana" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\DataCollection" /v "AllowTelemetry" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      Set-Service "DiagTrack" -StartupType Automatic -EA SilentlyContinue
      Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\Windows Search" -Name "AllowCortana" -EA SilentlyContinue }

Add-Tweak "58" "Alchemy" "BOOST PERFORMANCE" `
    "Combo: Desativa Xbox + Otimiza prioridades de agendamento" `
    { foreach($s in @("XblAuthManager","XblGameSave","XboxNetApiSvc","XboxGipSvc")){Stop-Service $s -Force -EA SilentlyContinue; Set-Service $s -StartupType Disabled -EA SilentlyContinue}
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\PriorityControl" /v "Win32PrioritySeparation" /t REG_DWORD /d 38 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile" /v "SystemResponsiveness" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { foreach($s in @("XblAuthManager","XblGameSave","XboxNetApiSvc","XboxGipSvc")){Set-Service $s -StartupType Manual -EA SilentlyContinue}
      reg add "HKLM\SYSTEM\CurrentControlSet\Control\PriorityControl" /v "Win32PrioritySeparation" /t REG_DWORD /d 2 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile" /v "SystemResponsiveness" /t REG_DWORD /d 20 /f 2>$null | Out-Null }

Add-Tweak "59" "Alchemy" "DEBLOAT WINDOWS" `
    "Remove BingNews, GetHelp, Getstarted, XboxApp" `
    { foreach($a in @("Microsoft.BingNews","Microsoft.GetHelp","Microsoft.Getstarted","Microsoft.XboxApp")){
        Get-AppxPackage $a -EA SilentlyContinue | Remove-AppxPackage -EA SilentlyContinue } } `
    { }

Add-Tweak "60" "Alchemy" "DEBLOAT EXTENDIDO" `
    "Remove Zune, Maps, People, SkypeApp, 3DViewer, Solitaire..." `
    { $apps=@("Microsoft.Zune*","Microsoft.GetHelp","Microsoft.Getstarted","Microsoft.MicrosoftOfficeHub","Microsoft.Microsoft3DViewer","Microsoft.People","Microsoft.SkypeApp","Microsoft.MicrosoftSolitaireCollection","Microsoft.WindowsAlarms","Microsoft.WindowsFeedbackHub","Microsoft.WindowsMaps","Microsoft.YourPhone","Microsoft.OneConnect","Microsoft.BingWeather","Microsoft.BingNews","Microsoft.MixedReality.Portal","Microsoft.WindowsSoundRecorder","Microsoft.MSPaint","Microsoft.ScreenSketch")
      foreach($a in $apps){
        Get-AppxPackage -Name $a -EA SilentlyContinue | Remove-AppxPackage -EA SilentlyContinue
        Get-AppxProvisionedPackage -Online -EA SilentlyContinue | Where-Object{$_.DisplayName -like $a} | Remove-AppxProvisionedPackage -Online -EA SilentlyContinue } } `
    { }

Add-Tweak "61" "Alchemy" "GAMING BOOST MAX" `
    "Combo seguro: Game DVR OFF + MMCSS Games completo sem forcar HAGS" `
    { Set-TweakRollbackSnapshot "61" @{
          GameDVREnabled   = Get-RegistryValueSnapshot -Path "HKCU:\System\GameConfigStore" -Name "GameDVR_Enabled"
          AppCapture       = Get-RegistryValueSnapshot -Path "HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\GameDVR" -Name "AppCaptureEnabled"
          GPUPriority      = Get-RegistryValueSnapshot -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "GPU Priority"
          Priority         = Get-RegistryValueSnapshot -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "Priority"
          SchedulingCat    = Get-RegistryValueSnapshot -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "Scheduling Category"
          SFIOPriority     = Get-RegistryValueSnapshot -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "SFIO Priority"
          BackgroundOnly   = Get-RegistryValueSnapshot -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "Background Only"
      }
      reg add "HKCU\System\GameConfigStore" /v "GameDVR_Enabled" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\GameDVR" /v "AppCaptureEnabled" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" /v "GPU Priority" /t REG_DWORD /d 8 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" /v "Priority" /t REG_DWORD /d 6 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" /v "Scheduling Category" /t REG_SZ /d "High" /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" /v "SFIO Priority" /t REG_SZ /d "High" /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" /v "Background Only" /t REG_SZ /d "False" /f 2>$null | Out-Null } `
    { $snap = Get-TweakRollbackSnapshot "61"
      if ($snap) {
          Restore-RegistryValueSnapshot -Path "HKCU:\System\GameConfigStore" -Name "GameDVR_Enabled" -Snapshot $snap.GameDVREnabled
          Restore-RegistryValueSnapshot -Path "HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\GameDVR" -Name "AppCaptureEnabled" -Snapshot $snap.AppCapture
          Restore-RegistryValueSnapshot -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "GPU Priority" -Snapshot $snap.GPUPriority
          Restore-RegistryValueSnapshot -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "Priority" -Snapshot $snap.Priority
          Restore-RegistryValueSnapshot -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "Scheduling Category" -Snapshot $snap.SchedulingCat
          Restore-RegistryValueSnapshot -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "SFIO Priority" -Snapshot $snap.SFIOPriority
          Restore-RegistryValueSnapshot -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "Background Only" -Snapshot $snap.BackgroundOnly
          Remove-TweakRollbackSnapshot "61"
      } else {
          reg add "HKCU\System\GameConfigStore" /v "GameDVR_Enabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null
          reg add "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\GameDVR" /v "AppCaptureEnabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null
          Remove-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "GPU Priority","Priority","Scheduling Category","SFIO Priority","Background Only" -EA SilentlyContinue
      } }

Add-Tweak "62" "Alchemy" "DESATIVAR NOTIFICACOES" `
    "ToastEnabled=0 — remove todas as notificacoes toast" `
    { reg add "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\PushNotifications" /v "ToastEnabled" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\PushNotifications" /v "ToastEnabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "63" "Alchemy" "DESATIVAR TAREFAS AGENDADAS" `
    "Para tarefas de telemetria, CEIP e diagnostico do Windows" `
    { foreach($t in @("Microsoft\Windows\Application Experience\Microsoft Compatibility Appraiser","Microsoft\Windows\Application Experience\ProgramDataUpdater","Microsoft\Windows\Autochk\Proxy","Microsoft\Windows\Customer Experience Improvement Program\Consolidator","Microsoft\Windows\Customer Experience Improvement Program\UsbCeip","Microsoft\Windows\DiskDiagnostic\Microsoft-Windows-DiskDiagnosticDataCollector")){
        schtasks /Change /TN $t /Disable 2>$null | Out-Null } } `
    { foreach($t in @("Microsoft\Windows\Application Experience\Microsoft Compatibility Appraiser","Microsoft\Windows\Application Experience\ProgramDataUpdater","Microsoft\Windows\Customer Experience Improvement Program\Consolidator","Microsoft\Windows\Customer Experience Improvement Program\UsbCeip")){
        schtasks /Change /TN $t /Enable 2>$null | Out-Null } }

Add-Tweak "64" "Alchemy" "REMOVER CORTANA" `
    "Desinstala Cortana e desativa pesquisa na web" `
    { Get-AppxPackage -AllUsers *cortana* -EA SilentlyContinue | Remove-AppxPackage -AllUsers -EA SilentlyContinue
      Get-AppxPackage *cortana* -EA SilentlyContinue | Remove-AppxPackage -EA SilentlyContinue
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\Windows Search" /v "AllowCortana" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\Windows Search" -Name "AllowCortana" -EA SilentlyContinue }

Add-Tweak "65" "Alchemy" "REMOVER ONEDRIVE" `
    "Desinstala completamente o OneDrive do sistema" `
    { Stop-Process -Name OneDrive -Force -EA SilentlyContinue; Start-Sleep 2
      $s="$env:SystemRoot\System32\OneDriveSetup.exe"; if(Test-Path $s){& $s /uninstall 2>$null}
      $s32="$env:SystemRoot\SysWOW64\OneDriveSetup.exe"; if(Test-Path $s32){& $s32 /uninstall 2>$null} } `
    { }

Add-Tweak "66" "Servicos" "DESATIVAR SERVICOS EXTRAS" `
    "Desativa lista extensa de servicos desnecessarios do Windows" `
    { foreach($s in @("DiagTrack","dmwappushservice","WpcMonSvc","WMPNetworkSvc","lltdsvc","PNRPAutoReg","p2pimsvc","p2psvc","PhoneSvc","Fax","lfsvc","MapsBroker","TabletInputService","WbioSrvc","wisvc","WManSvc","Wecsvc","WerSvc","WiaRpc","SCardSvr","SCPolicySvc","SensorDataService","SensrSvc","SensorService","SharedAccess","SSDPSRV","SstpSvc","TapiSrv","TieringEngineService","TrkWks","UevAgentService","upnphost","VaultSvc","WalletService","WdiServiceHost","WdiSystemHost","WebClient","WEPHOSTSVC","wercplsupport","WFDSConMgrSvc","WinHttpAutoProxySvc","WinRM","wmiApSrv","workfolderssvc","WPDBusEnum","WpnService","WSService","RetailDemo","XboxGipSvc","XboxNetApiSvc","XblAuthManager","XblGameSave")){
        try{$svc=Get-Service $s -EA SilentlyContinue; if($svc){Stop-Service $s -Force -EA SilentlyContinue; Set-Service $s -StartupType Disabled -EA SilentlyContinue}}catch{} } } `
    { foreach($s in @("DiagTrack","WerSvc","SSDPSRV","upnphost","WpnService")){
        try{Set-Service $s -StartupType Manual -EA SilentlyContinue}catch{} } }

Add-Tweak "67" "Servicos" "SERVICOS PARA MANUAL" `
    "Bluetooth, Sync, Push, CDPUserSvc configurados como Manual" `
    { foreach($s in @("BthAvctpSvc","BluetoothUserService","CDPUserSvc","CaptureService","cbdhsvc","DevicePickerUserSvc","DevicesFlowUserSvc","DusmSvc","MessagingService","OneSyncSvc","PimIndexMaintenanceSvc","UnistoreSvc","UserDataSvc","WpnUserService")){
        try{$svc=Get-Service $s -EA SilentlyContinue; if($svc){Set-Service $s -StartupType Manual -EA SilentlyContinue}}catch{} } } `
    { }

Add-Tweak "68" "Alchemy" "FEATURE OVERRIDES" `
    "Ativa overrides internos de features do Windows (avancado)" `
    { $k="HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\FeatureManagement\Overrides"
      reg add $k /v "735209102" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add $k /v "1853569164" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add $k /v "156965516" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { $k="HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\FeatureManagement\Overrides"
      Remove-ItemProperty -Path $k -Name "735209102","1853569164","156965516" -EA SilentlyContinue }

Add-Tweak "69" "Alchemy" "WDF IDLE TIMEOUT" `
    "IdlePollingTimeout=1 no driver WDF para menor latencia" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Services\Wdf01000" /v "IdlePollingTimeout" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\Wdf01000" -Name "IdlePollingTimeout" -EA SilentlyContinue }

# ── CATEGORIA: REDE (Tweaks 70-85) ───────────────────────────

Add-Tweak "70" "Rede" "Otimizar DNS" `
    "Configura DNS Cloudflare 1.1.1.1 / 1.0.0.1 em todas interfaces" `
    { Get-NetAdapter|Where-Object{$_.Status -eq "Up"}|ForEach-Object{
        Set-DnsClientServerAddress -InterfaceIndex $_.InterfaceIndex -ServerAddresses ("1.1.1.1","1.0.0.1") -EA SilentlyContinue } } `
    { Get-NetAdapter|Where-Object{$_.Status -eq "Up"}|ForEach-Object{
        Set-DnsClientServerAddress -InterfaceIndex $_.InterfaceIndex -ResetServerAddresses -EA SilentlyContinue } }

Add-Tweak "71" "Rede" "Remover Limites de Banda" `
    "NonBestEffortLimit=0 — remove reserva de 20% de banda QoS" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\Psched" /v "NonBestEffortLimit" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\Psched" -Name "NonBestEffortLimit" -EA SilentlyContinue }

Add-Tweak "72" "Rede" "Otimizar TCP/IP" `
    "timestamps=disabled, rss=enabled — menor overhead TCP" `
    { netsh int tcp set global timestamps=disabled 2>$null | Out-Null
      netsh int tcp set global rss=enabled 2>$null | Out-Null } `
    { netsh int tcp set global timestamps=enabled 2>$null | Out-Null
      netsh int tcp set global rss=disabled 2>$null | Out-Null }

Add-Tweak "73" "Rede" "Prioridade Rede Jogos" `
    "NetworkThrottlingIndex=0xFFFFFFFF em Tasks\Games" `
    { reg add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" /v "NetworkThrottlingIndex" /t REG_DWORD /d 0xFFFFFFFF /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games" -Name "NetworkThrottlingIndex" -EA SilentlyContinue }

Add-Tweak "74" "Rede" "Desativar Nagle Global" `
    "TcpAckFrequency=1, TCPNoDelay=1, TcpDelAckTicks=0 global" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" /v "TcpAckFrequency" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" /v "TCPNoDelay" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" /v "TcpDelAckTicks" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" -Name "TcpAckFrequency","TCPNoDelay","TcpDelAckTicks" -EA SilentlyContinue }

Add-Tweak "75" "Rede" "Desativar NDU" `
    "Ndu Start=4 — para Network Diagnostic Usage, libera RAM" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Services\Ndu" /v "Start" /t REG_DWORD /d 4 /f 2>$null | Out-Null } `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Services\Ndu" /v "Start" /t REG_DWORD /d 2 /f 2>$null | Out-Null }

Add-Tweak "76" "Rede" "Prioridade IRQ" `
    "Irq8Priority=1 — melhora resposta de hardware IRQ8" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\PriorityControl" /v "Irq8Priority" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\PriorityControl" -Name "Irq8Priority" -EA SilentlyContinue }

Add-Tweak "77" "Rede" "Otimizar Buffer Recepcao" `
    "Aumenta DefaultReceiveWindow para maior throughput" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" /v "DefaultReceiveWindow" /t REG_DWORD /d 64240 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" -Name "DefaultReceiveWindow" -EA SilentlyContinue }

Add-Tweak "78" "Rede" "Otimizar Buffer Envio" `
    "Aumenta DefaultSendWindow para maior throughput de upload" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" /v "DefaultSendWindow" /t REG_DWORD /d 64240 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" -Name "DefaultSendWindow" -EA SilentlyContinue }

Add-Tweak "79" "Rede" "Desativar Flow Control" `
    "MaxUserPort=65534, TcpTimedWaitDelay=30 para conexoes mais rapidas" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" /v "MaxUserPort" /t REG_DWORD /d 65534 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" /v "TcpTimedWaitDelay" /t REG_DWORD /d 30 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" -Name "MaxUserPort","TcpTimedWaitDelay" -EA SilentlyContinue }

Add-Tweak "80" "Rede" "Otimizar MTU" `
    "Configura MTU=1500 (Ethernet padrao) em interfaces ativas" `
    { Get-NetAdapter|Where-Object{$_.Status -eq "Up"}|ForEach-Object{
        netsh interface ipv4 set subinterface "$($_.Name)" mtu=1500 store=persistent 2>$null | Out-Null } } `
    { }

Add-Tweak "81" "Rede" "Desativar IPv6" `
    "Desativa protocolo IPv6 em adaptadores para reduzir overhead" `
    { Get-NetAdapterBinding|Where-Object{$_.ComponentID -eq "ms_tcpip6"}|Disable-NetAdapterBinding -EA SilentlyContinue } `
    { Get-NetAdapterBinding|Where-Object{$_.ComponentID -eq "ms_tcpip6"}|Enable-NetAdapterBinding -EA SilentlyContinue }

Add-Tweak "82" "Rede" "Otimizar QoS" `
    "EnableRSS=1, EnableTCPA=1 para melhor processamento de rede" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" /v "EnableRSS" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" /v "EnableTCPA" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" -Name "EnableRSS","EnableTCPA" -EA SilentlyContinue }

Add-Tweak "83" "Rede" "Desativar Large Send Offload" `
    "Desativa LSO em adaptadores para maior controle CPU" `
    { Get-NetAdapterLso -EA SilentlyContinue | Disable-NetAdapterLso -EA SilentlyContinue } `
    { Get-NetAdapterLso -EA SilentlyContinue | Enable-NetAdapterLso -EA SilentlyContinue }

Add-Tweak "84" "Rede" "Otimizar Interrupt Moderation" `
    "Desativa moderacao de interrupcoes de rede para menor latencia" `
    { Get-NetAdapterAdvancedProperty -EA SilentlyContinue | Where-Object{$_.DisplayName -like "*Interrupt Moderation*"} | Set-NetAdapterAdvancedProperty -DisplayValue "Disabled" -EA SilentlyContinue } `
    { Get-NetAdapterAdvancedProperty -EA SilentlyContinue | Where-Object{$_.DisplayName -like "*Interrupt Moderation*"} | Set-NetAdapterAdvancedProperty -DisplayValue "Enabled" -EA SilentlyContinue }

Add-Tweak "85" "Rede" "Reduzir Latencia DNS" `
    "MaxCacheEntryTtlLimit=1 — sem cache DNS para conexoes imediatas" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Services\Dnscache\Parameters" /v "MaxCacheEntryTtlLimit" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\Dnscache\Parameters" -Name "MaxCacheEntryTtlLimit" -EA SilentlyContinue }

# ── CATEGORIA: LIMPEZA (Tweaks 86-97) ────────────────────────

Add-Tweak "86" "Limpeza" "Limpar Temp" `
    "Remove arquivos temporarios, prefetch e cache do Windows" `
    { Remove-Item "$env:TEMP\*" -Recurse -Force -EA SilentlyContinue
      Remove-Item "C:\Windows\Temp\*" -Recurse -Force -EA SilentlyContinue
      Remove-Item "C:\Windows\Prefetch\*" -Force -EA SilentlyContinue } `
    { }

Add-Tweak "87" "Limpeza" "Limpar Cache DNS" `
    "ipconfig /flushdns — limpa cache de resolucao DNS" `
    { ipconfig /flushdns 2>$null | Out-Null } `
    { }

Add-Tweak "88" "Limpeza" "Limpar Logs do Sistema" `
    "wevtutil cl Application + System — remove logs antigos" `
    { wevtutil cl Application 2>$null | Out-Null
      wevtutil cl System 2>$null | Out-Null } `
    { }

Add-Tweak "89" "Limpeza" "Limpar Pastas Temp Completo" `
    "Limpeza completa: TEMP, %LOCALAPPDATA%\Temp e WER" `
    { Remove-Item "$env:TEMP\*" -Recurse -Force -EA SilentlyContinue
      Remove-Item "C:\Windows\Temp\*" -Recurse -Force -EA SilentlyContinue
      Remove-Item "C:\Windows\Prefetch\*" -Force -EA SilentlyContinue
      Remove-Item "$env:LOCALAPPDATA\Temp\*" -Recurse -Force -EA SilentlyContinue } `
    { }

Add-Tweak "90" "Limpeza" "Cache de Miniaturas" `
    "Remove thumbcache_*.db do Explorer para liberar espaco" `
    { Stop-Process -Name explorer -Force -EA SilentlyContinue
      Remove-Item "$env:LOCALAPPDATA\Microsoft\Windows\Explorer\thumbcache_*.db" -Force -EA SilentlyContinue
      Start-Process explorer } `
    { }

Add-Tweak "91" "Limpeza" "Cache Windows Update" `
    "Para wuauserv, limpa SoftwareDistribution, reinicia servico" `
    { Stop-Service wuauserv -Force -EA SilentlyContinue
      Remove-Item "C:\Windows\SoftwareDistribution\*" -Recurse -Force -EA SilentlyContinue
      Start-Service wuauserv -EA SilentlyContinue } `
    { }

Add-Tweak "92" "Limpeza" "Limpar Shader Cache NVIDIA" `
    "Remove DXCache, GLCache, ComputeCache e NV_Cache da NVIDIA" `
    { foreach($p in @("$env:LOCALAPPDATA\NVIDIA\DXCache","$env:LOCALAPPDATA\NVIDIA\GLCache","$env:LOCALAPPDATA\Temp\NVIDIA Corporation\NV_Cache","$env:APPDATA\NVIDIA\ComputeCache","C:\ProgramData\NVIDIA Corporation\NV_Cache")){
        if(Test-Path $p){Remove-Item "$p\*" -Recurse -Force -EA SilentlyContinue} } } `
    { }

Add-Tweak "93" "Limpeza" "Limpar Shader Cache AMD" `
    "Remove DxCache, VkCache, OpenCLCache e CN da AMD" `
    { foreach($p in @("$env:LOCALAPPDATA\AMD\DxCache","$env:LOCALAPPDATA\AMD\VkCache","$env:LOCALAPPDATA\AMD\OpenCLCache","$env:TEMP\AMD","C:\ProgramData\AMD\CN")){
        if(Test-Path $p){Remove-Item "$p\*" -Recurse -Force -EA SilentlyContinue} } } `
    { }

Add-Tweak "94" "Limpeza" "Verificar Erros Windows (SFC)" `
    "Executa 'sfc /scannow' em janela separada" `
    { $psi=New-Object System.Diagnostics.ProcessStartInfo; $psi.FileName="cmd.exe"; $psi.Arguments="/k sfc /scannow && pause && exit"; $psi.Verb="runas"; $psi.UseShellExecute=$true; [System.Diagnostics.Process]::Start($psi)|Out-Null } `
    { }

Add-Tweak "95" "Limpeza" "Reparar Imagem Windows (DISM)" `
    "Executa 'DISM /RestoreHealth' em janela separada" `
    { $psi=New-Object System.Diagnostics.ProcessStartInfo; $psi.FileName="cmd.exe"; $psi.Arguments="/k DISM /Online /Cleanup-Image /RestoreHealth && pause && exit"; $psi.Verb="runas"; $psi.UseShellExecute=$true; [System.Diagnostics.Process]::Start($psi)|Out-Null } `
    { }

Add-Tweak "96" "Limpeza" "LIMPEZA PROFUNDA" `
    "Remove cache WU, Error Reports, INetCache e Minidumps" `
    { Stop-Service wuauserv -Force -EA SilentlyContinue
      Remove-Item "C:\Windows\SoftwareDistribution\Download\*" -Recurse -Force -EA SilentlyContinue
      Start-Service wuauserv -EA SilentlyContinue
      Remove-Item "C:\Windows\SoftwareDistribution\DeliveryOptimization\*" -Recurse -Force -EA SilentlyContinue
      Remove-Item "C:\ProgramData\Microsoft\Windows\WER\*" -Recurse -Force -EA SilentlyContinue
      Remove-Item "$env:LOCALAPPDATA\Microsoft\Windows\INetCache\*" -Recurse -Force -EA SilentlyContinue
      Remove-Item "C:\Windows\Minidump\*" -Force -EA SilentlyContinue } `
    { }

Add-Tweak "97" "Limpeza" "LIMPEZA COMPLETA" `
    "Executa Temp + DNS + Logs + Miniaturas + Update Cache de uma vez" `
    { Remove-Item "$env:TEMP\*" -Recurse -Force -EA SilentlyContinue
      Remove-Item "C:\Windows\Temp\*" -Recurse -Force -EA SilentlyContinue
      Remove-Item "C:\Windows\Prefetch\*" -Force -EA SilentlyContinue
      ipconfig /flushdns 2>$null | Out-Null
      wevtutil cl Application 2>$null | Out-Null; wevtutil cl System 2>$null | Out-Null
      Stop-Process -Name explorer -Force -EA SilentlyContinue
      Remove-Item "$env:LOCALAPPDATA\Microsoft\Windows\Explorer\thumbcache_*.db" -Force -EA SilentlyContinue
      Start-Process explorer
      Stop-Service wuauserv -Force -EA SilentlyContinue
      Remove-Item "C:\Windows\SoftwareDistribution\*" -Recurse -Force -EA SilentlyContinue
      Start-Service wuauserv -EA SilentlyContinue } `
    { }

# ── CATEGORIA: OUTROS (Tweaks 98-139) ────────────────────────

Add-Tweak "98" "Outros" "Otimizar Registro" `
    "Compacta e otimiza chaves do registro do Windows" `
    { reg.exe delete "HKCU\Software\Microsoft\Internet Explorer\TypedURLs" /f 2>$null | Out-Null } `
    { }

Add-Tweak "99" "Outros" "Desativar Prefetch" `
    "Desativa Prefetch para SSDs (EnablePrefetcher=0)" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management\PrefetchParameters" /v "EnablePrefetcher" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management\PrefetchParameters" /v "EnablePrefetcher" /t REG_DWORD /d 3 /f 2>$null | Out-Null }

Add-Tweak "100" "Outros" "Limpar Prefetch" `
    "Remove todos os arquivos da pasta Prefetch" `
    { Remove-Item "C:\Windows\Prefetch\*" -Force -EA SilentlyContinue } `
    { }

Add-Tweak "101" "Outros" "Otimizar Inicializacao" `
    "Desativa delay de inicializacao de apps de boot (StartupDelayInMSec=0)" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Serialize" /v "StartupDelayInMSec" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Serialize" -Name "StartupDelayInMSec" -EA SilentlyContinue }

Add-Tweak "102" "Outros" "Desativar Fast Startup" `
    "Desativa Fast Startup para boot mais limpo (HiberbootEnabled=0)" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Power" /v "HiberbootEnabled" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Power" /v "HiberbootEnabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "103" "Servicos" "Otimizar Servicos Windows" `
    "Configura servicos secundarios BITS, wuauserv, WSearch, SysMain como Manual" `
    { foreach($s in @("BITS","wuauserv","WSearch","SysMain")){ Set-Service $s -StartupType Manual -EA SilentlyContinue } } `
    { foreach($s in @("BITS","wuauserv","WSearch","SysMain")){ Set-Service $s -StartupType Automatic -EA SilentlyContinue } }

Add-Tweak "104" "Outros" "Desativar Cortana Completo" `
    "Remove Cortana via policy AllowCortana=0 e AppxPackage" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\Windows Search" /v "AllowCortana" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      Get-AppxPackage *cortana* -EA SilentlyContinue | Remove-AppxPackage -EA SilentlyContinue } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\Windows Search" -Name "AllowCortana" -EA SilentlyContinue }

Add-Tweak "105" "Outros" "Remover Bloatware Fabricante" `
    "Remove apps OEM pre-instalados Dell, HP, Lenovo, ASUS" `
    { Get-AppxPackage "*Dell*" -EA SilentlyContinue | Remove-AppxPackage -EA SilentlyContinue
      Get-AppxPackage "*HP*" -EA SilentlyContinue | Remove-AppxPackage -EA SilentlyContinue
      Get-AppxPackage "*Lenovo*" -EA SilentlyContinue | Remove-AppxPackage -EA SilentlyContinue
      Get-AppxPackage "*ASUS*" -EA SilentlyContinue | Remove-AppxPackage -EA SilentlyContinue } `
    { }

Add-Tweak "106" "Outros" "Otimizar Windows Defender" `
    "ScanScheduleDay=8 (nunca automatico) com protecao em tempo real ativa" `
    { Set-MpPreference -ScanScheduleDay 8 -EA SilentlyContinue
      Set-MpPreference -DisableRealtimeMonitoring $false -EA SilentlyContinue } `
    { Set-MpPreference -ScanScheduleDay 0 -EA SilentlyContinue }

Add-Tweak "107" "Outros" "Desativar Indexacao" `
    "Para e desativa servico de indexacao WSearch" `
    { Stop-Service "WSearch" -Force -EA SilentlyContinue
      Set-Service "WSearch" -StartupType Disabled -EA SilentlyContinue } `
    { Set-Service "WSearch" -StartupType Automatic -EA SilentlyContinue
      Start-Service "WSearch" -EA SilentlyContinue }

Add-Tweak "108" "Outros" "Otimizar Desfragmentacao" `
    "Desativa tarefa de defrag automatico (ruim para SSDs)" `
    { schtasks /Change /TN "Microsoft\Windows\Defrag\ScheduledDefrag" /Disable 2>$null | Out-Null } `
    { schtasks /Change /TN "Microsoft\Windows\Defrag\ScheduledDefrag" /Enable 2>$null | Out-Null }

Add-Tweak "109" "Outros" "Limpar Logs de Eventos" `
    "Limpa logs Application, System e Security via wevtutil" `
    { wevtutil cl Application 2>$null | Out-Null
      wevtutil cl System 2>$null | Out-Null
      wevtutil cl Security 2>$null | Out-Null } `
    { }

Add-Tweak "110" "Outros" "Otimizar Politicas de Seguranca" `
    "ConsentPromptBehaviorAdmin=0 — sem prompt UAC para admins" `
    { reg add "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System" /v "ConsentPromptBehaviorAdmin" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System" /v "ConsentPromptBehaviorAdmin" /t REG_DWORD /d 2 /f 2>$null | Out-Null }

Add-Tweak "111" "Outros" "Desativar Localizacao" `
    "DisableLocation=1 e para servico lfsvc de localizacao" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\LocationAndSensors" /v "DisableLocation" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      Stop-Service "lfsvc" -Force -EA SilentlyContinue
      Set-Service "lfsvc" -StartupType Disabled -EA SilentlyContinue } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\LocationAndSensors" -Name "DisableLocation" -EA SilentlyContinue
      Set-Service "lfsvc" -StartupType Manual -EA SilentlyContinue }

Add-Tweak "112" "Outros" "Otimizar Firewall" `
    "Desativa notificacoes de entrada do Firewall do Windows" `
    { netsh advfirewall set allprofiles settings inboundusernotification disable 2>$null | Out-Null } `
    { netsh advfirewall set allprofiles settings inboundusernotification enable 2>$null | Out-Null }

Add-Tweak "113" "Privacidade" "Desativar Diagnosticos" `
    "Para e desativa WdiSystemHost e WdiServiceHost" `
    { foreach($s in @("WdiSystemHost","WdiServiceHost")){
        Stop-Service $s -Force -EA SilentlyContinue
        Set-Service $s -StartupType Disabled -EA SilentlyContinue } } `
    { foreach($s in @("WdiSystemHost","WdiServiceHost")){
        Set-Service $s -StartupType Manual -EA SilentlyContinue } }

Add-Tweak "114" "Outros" "Otimizar Memoria Virtual" `
    "AutomaticManagedPagefile=True — paging gerenciado pelo sistema" `
    { $cs=[wmiclass]"Win32_ComputerSystem"; $cs.AutomaticManagedPagefile=$true; $cs.Put() | Out-Null } `
    { }

Add-Tweak "115" "Outros" "Desativar Compatibilidade Apps" `
    "DisableCache=1 — desativa AppCompatCache para menor overhead" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\AppCompatCache" /v "DisableCache" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\AppCompatCache" -Name "DisableCache" -EA SilentlyContinue }

Add-Tweak "116" "Outros" "Otimizar Arquivo Paginacao" `
    "ClearPageFileAtShutdown=0 — sem limpeza do page file no desligamento" `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" /v "ClearPageFileAtShutdown" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management" /v "ClearPageFileAtShutdown" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "117" "Outros" "Desativar Rastreamento Apps" `
    "Start_TrackProgs=0 — sem rastreamento de uso de aplicativos" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "Start_TrackProgs" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "Start_TrackProgs" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "118" "Outros" "Otimizar Cache de Fontes" `
    "Para FontCache, limpa arquivos corrompidos e reinicia servico" `
    { Stop-Service "FontCache" -Force -EA SilentlyContinue
      Remove-Item "$env:LOCALAPPDATA\FontCache\*" -Force -EA SilentlyContinue
      Start-Service "FontCache" -EA SilentlyContinue } `
    { }

Add-Tweak "119" "Outros" "Desativar Notificacoes Push" `
    "Para e desativa WpnService — sem notificacoes push" `
    { Stop-Service "WpnService" -Force -EA SilentlyContinue
      Set-Service "WpnService" -StartupType Disabled -EA SilentlyContinue } `
    { Set-Service "WpnService" -StartupType Automatic -EA SilentlyContinue
      Start-Service "WpnService" -EA SilentlyContinue }

Add-Tweak "120" "Outros" "Otimizar Agendador Tarefas" `
    "Desativa tarefa Regular Maintenance do TaskScheduler" `
    { schtasks /Change /TN "Microsoft\Windows\TaskScheduler\Regular Maintenance" /Disable 2>$null | Out-Null } `
    { schtasks /Change /TN "Microsoft\Windows\TaskScheduler\Regular Maintenance" /Enable 2>$null | Out-Null }

Add-Tweak "121" "Outros" "Desativar Sync OneDrive" `
    "DisableFileSyncNGSC=1 — bloqueia sincronizacao OneDrive via policy" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\OneDrive" /v "DisableFileSyncNGSC" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\OneDrive" -Name "DisableFileSyncNGSC" -EA SilentlyContinue }

Add-Tweak "122" "Outros" "Otimizar Windows Store" `
    "AutoDownload=2 — desativa download automatico de apps da Store" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\WindowsStore" /v "AutoDownload" /t REG_DWORD /d 2 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\WindowsStore" -Name "AutoDownload" -EA SilentlyContinue }

Add-Tweak "123" "Outros" "Desativar Apps Background" `
    "GlobalUserDisabled=1 no BackgroundAccessApplications" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\BackgroundAccessApplications" /v "GlobalUserDisabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\BackgroundAccessApplications" /v "GlobalUserDisabled" /t REG_DWORD /d 0 /f 2>$null | Out-Null }

Add-Tweak "124" "Outros" "Otimizar Centro Acoes" `
    "DisableNotificationCenter=1 — desativa o Action Center" `
    { reg add "HKCU\Software\Policies\Microsoft\Windows\Explorer" /v "DisableNotificationCenter" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKCU:\Software\Policies\Microsoft\Windows\Explorer" -Name "DisableNotificationCenter" -EA SilentlyContinue }

Add-Tweak "125" "Outros" "Desativar Historico Atividades" `
    "EnableActivityFeed=0, UploadUserActivities=0" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\System" /v "EnableActivityFeed" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\System" /v "UploadUserActivities" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\System" -Name "EnableActivityFeed","UploadUserActivities" -EA SilentlyContinue }

Add-Tweak "126" "Outros" "Desativar Linha do Tempo" `
    "PublishUserActivities=0 — sem Timeline do Windows" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\System" /v "PublishUserActivities" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\System" -Name "PublishUserActivities" -EA SilentlyContinue }

Add-Tweak "127" "Outros" "Desativar Updates Automaticos Apps" `
    "PreInstalledAppsEnabled=0 — sem instalacao silenciosa de UWP" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager" /v "PreInstalledAppsEnabled" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager" /v "PreInstalledAppsEnabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "128" "Privacidade" "Otimizar Configuracoes Privacidade" `
    "AdvertisingInfo Enabled=0, DisableLocation=1" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo" /v "Enabled" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\LocationAndSensors" /v "DisableLocation" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo" /v "Enabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\LocationAndSensors" -Name "DisableLocation" -EA SilentlyContinue }

Add-Tweak "129" "Outros" "Desativar Consumer Features" `
    "DisableWindowsConsumerFeatures=1 via CloudContent policy" `
    { reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\CloudContent" /v "DisableWindowsConsumerFeatures" /t REG_DWORD /d 1 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Windows\CloudContent" -Name "DisableWindowsConsumerFeatures" -EA SilentlyContinue }

Add-Tweak "130" "Outros" "Otimizar Barra de Tarefas" `
    "TaskbarMn=0, TaskbarDa=0, SearchboxTaskbarMode=0 — taskbar limpa" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "TaskbarMn" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "TaskbarDa" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Search" /v "SearchboxTaskbarMode" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "TaskbarMn" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "TaskbarDa" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Search" /v "SearchboxTaskbarMode" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "131" "Outros" "Desativar Menu Iniciar Dinamico" `
    "SystemPaneSuggestionsEnabled=0 — sem sugestoes no Start" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager" /v "SystemPaneSuggestionsEnabled" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager" /v "SystemPaneSuggestionsEnabled" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "132" "Outros" "Otimizar Explorador Arquivos" `
    "LaunchTo=1 (Este PC), HideFileExt=0 (extensoes visiveis)" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "LaunchTo" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "HideFileExt" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "LaunchTo" /t REG_DWORD /d 2 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "HideFileExt" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "133" "Outros" "Desativar Acesso Rapido" `
    "ShowRecent=0, ShowFrequent=0 — sem historico no Explorer" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer" /v "ShowRecent" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer" /v "ShowFrequent" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer" /v "ShowRecent" /t REG_DWORD /d 1 /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer" /v "ShowFrequent" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "134" "Outros" "Otimizar Renderizacao" `
    "DisableHWAcceleration=0 — ativa aceleracao por hardware WPF/DX" `
    { reg add "HKCU\Software\Microsoft\Avalon.Graphics" /v "DisableHWAcceleration" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { Remove-ItemProperty -Path "HKCU:\Software\Microsoft\Avalon.Graphics" -Name "DisableHWAcceleration" -EA SilentlyContinue }

Add-Tweak "135" "Outros" "Desativar Transparencia" `
    "EnableTransparency=0 — desativa efeito Acrylic/Fluent" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize" /v "EnableTransparency" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize" /v "EnableTransparency" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "136" "Outros" "Otimizar Animacoes" `
    "MinAnimate=0, TaskbarAnimations=0 — sem animacoes de janela" `
    { reg add "HKCU\Control Panel\Desktop\WindowMetrics" /v "MinAnimate" /t REG_SZ /d "0" /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "TaskbarAnimations" /t REG_DWORD /d 0 /f 2>$null | Out-Null } `
    { reg add "HKCU\Control Panel\Desktop\WindowMetrics" /v "MinAnimate" /t REG_SZ /d "1" /f 2>$null | Out-Null
      reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "TaskbarAnimations" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "137" "Outros" "Desativar Sombras" `
    "ListviewShadow=0, UserPreferencesMask desativa sombras de cursor" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "ListviewShadow" /t REG_DWORD /d 0 /f 2>$null | Out-Null
      reg add "HKCU\Control Panel\Desktop" /v "UserPreferencesMask" /t REG_BINARY /d "9012038010000000" /f 2>$null | Out-Null } `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v "ListviewShadow" /t REG_DWORD /d 1 /f 2>$null | Out-Null }

Add-Tweak "138" "Outros" "Otimizar Temas Visuais" `
    "VisualFXSetting=2 — melhor desempenho total (sem efeitos)" `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\VisualEffects" /v "VisualFXSetting" /t REG_DWORD /d 2 /f 2>$null | Out-Null } `
    { reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\VisualEffects" /v "VisualFXSetting" /t REG_DWORD /d 0 /f 2>$null | Out-Null }

Add-Tweak "139" "Outros" "Desativar Efeitos de Som" `
    "Esquema de som .None — desativa todos os sons do sistema" `
    { reg add "HKCU\AppEvents\Schemes" /ve /t REG_SZ /d ".None" /f 2>$null | Out-Null } `
    { reg add "HKCU\AppEvents\Schemes" /ve /t REG_SZ /d ".Default" /f 2>$null | Out-Null }
function Set-TweakRiskMeta {
    param(
        [string]$Id,
        [string]$Level,
        [string]$Message
    )

    $tweak = $global:TweaksMaster | Where-Object { $_.Id -eq $Id } | Select-Object -First 1
    if ($null -eq $tweak) { return }

    $tweak["RiskLevel"]   = $Level
    $tweak["RiskMessage"] = $Message
}

function Set-TweakBenefitMeta {
    param(
        [string]$Id,
        [string]$Message
    )

    $tweak = $global:TweaksMaster | Where-Object { $_.Id -eq $Id } | Select-Object -First 1
    if ($null -eq $tweak) { return }
    $tweak["BenefitMessage"] = $Message
}
function Get-AutoBenefitMessage {
    param([hashtable]$Tweak)

    $name = ([string]$Tweak.Nome).ToLowerInvariant()
    $desc = ([string]$Tweak.Desc).ToLowerInvariant()
    $cat  = ([string]$Tweak.Cat).ToLowerInvariant()
    $text = "$name $desc $cat"

    switch -Regex ($text) {
        'game dvr|game bar|captur' { return 'Pode liberar recursos em segundo plano e reduzir interferências de captura/overlay durante jogos.' }
        'input lag|mouse|acelera' { return 'Pode melhorar a sensação de resposta do mouse e deixar a mira mais previsível em jogos competitivos.' }
        'superfetch|sysmain|prefetch' { return 'Pode reduzir atividade desnecessária de disco e melhorar a consistência em SSDs ou em cenários com muitos acessos em segundo plano.' }
        'power throttling|energia|maximo|high performance|plano energia|powercfg' { return 'Pode manter clocks mais agressivos e reduzir quedas de desempenho causadas por economia de energia.' }
        'prioridad|systemresponsiveness|multimedia|scheduler|scheduling|dpc|timer|kernel|worker threads|prioritycontrol' { return 'Pode priorizar melhor tarefas sensíveis à latência e melhorar a responsividade em jogos ou apps em foco.' }
        'gpu|hags|hwschmode|tdr|graphicsdrivers|dwm|overlay|mpo|shader' { return 'Pode melhorar fluidez gráfica, reduzir stutter ou evitar interrupções causadas por filas e componentes gráficos do Windows.' }
        'ram|paging|cache|largesystemcache|disablepagingexecutive|memoria virtual|pagefile' { return 'Pode melhorar o uso de memória e reduzir paginação ou overhead em cenários de carga mais alta.' }
        'tcp|dns|mtu|qos|nagle|rede|latencia|buffer|ipv6|flow control|interrupt moderation|rss|tcpa|autotuning|network' { return 'Pode reduzir latência de rede, melhorar tempo de resposta online e tornar a conexão mais consistente em jogos e downloads.' }
        'ssd|trim|ntfs|filesystem|desfragment' { return 'Pode melhorar manutenção do armazenamento, reduzir acessos desnecessários e ajudar a preservar a responsividade do disco.' }
        'audio|som|microfone|daw' { return 'Pode reduzir latência de áudio e melhorar resposta em jogos, monitoramento ou reprodução em tempo real.' }
        'telemetria|privacidade|rastreamento|advertising|location|diagnost|cortana|consumer features|timeline|activity' { return 'Pode reduzir coleta de dados, processos em segundo plano e distrações do Windows relacionadas à privacidade.' }
        'xbox|servi[cç]os|service|wsearch|bits|wuauserv|onedrive|push|sync' { return 'Pode liberar RAM, CPU e processos em segundo plano ao desativar serviços que você talvez não utilize.' }
        'limpar|cache dns|temp|logs|thumb|softwaredistribution|sfc|dism|limpeza' { return 'Pode liberar espaço, remover resíduos e restaurar comportamento de componentes do Windows afetados por cache ou corrupção.' }
        'bloat|debloat|remover|desinstala|appxpackage|store|widgets|copilot' { return 'Pode deixar o sistema mais enxuto, com menos apps em segundo plano e menos elementos visuais desnecessários.' }
        'explorador|taskbar|menu iniciar|transparencia|animacoes|sombras|visual|renderiza|efeitos' { return 'Pode deixar a interface mais leve e responsiva, com menos efeitos visuais consumindo recursos.' }
        default { return 'Pode trazer ganho localizado de desempenho, responsividade ou limpeza, dependendo do seu hardware e do seu uso.' }
    }
}
# Avaliacao de risco aplicada a todas as IDs
Set-TweakRiskMeta "01" "MODERADO" "Altera prioridades globais de jogos. Pode ajudar no foco em games, mas pode piorar multitarefa ou estabilidade em alguns PCs."
Set-TweakRiskMeta "02" "MODERADO" "Desativa o SuperFetch. Em SSD costuma ser seguro, mas em alguns sistemas pode piorar abertura de apps e cache do Windows."
Set-TweakRiskMeta "03" "MODERADO" "Muda SysMain para Manual e desativa Prefetch. Pode melhorar uso de disco, mas tambem pode deixar boot e apps mais lentos em alguns PCs."
Set-TweakRiskMeta "04" "EXPERIMENTAL" "Anti-core parking e ajustes de boot sao dependentes do hardware. Pode aumentar consumo, calor ou ate piorar consistencia de frametime."
Set-TweakRiskMeta "05" "MODERADO" "Reduz apps em segundo plano. Pode economizar recursos, mas quebra notificacoes, sincronizacao e atualizacoes silenciosas de alguns apps."
Set-TweakRiskMeta "06" "MODERADO" "Desativa limitacoes de energia e pode elevar consumo, temperatura e ruido, especialmente em notebooks."
Set-TweakRiskMeta "07" "MODERADO" "Ajusta a separacao de prioridades do Windows. Pode favorecer o app em foco, mas nem sempre melhora desempenho real."
Set-TweakRiskMeta "08" "EXPERIMENTAL" "Forca prioridade para o DWM. Em alguns PCs melhora fluidez; em outros pode causar comportamento estranho na interface ou em fullscreen."
Set-TweakRiskMeta "09" "BAIXO RISCO" "Geralmente seguro. Desativa gravacao e recursos do Game DVR, podendo apenas remover capturas e alguns overlays do Windows."
Set-TweakRiskMeta "10" "MODERADO" "Reduz a prioridade de tarefas em segundo plano. Pode ajudar em jogos, mas atrapalhar streaming, download e multitarefa."
Set-TweakRiskMeta "11" "BAIXO RISCO" "So altera a aceleracao do mouse do Windows. Pode mudar bastante a sensacao do cursor, mas e facil de reverter."
Set-TweakRiskMeta "12" "EXPERIMENTAL" "Mexe em MPO/overlays. Pode causar flicker, tela piscando, problemas em fullscreen/VRR e deve ser testado isoladamente."
Set-TweakRiskMeta "13" "ALTO RISCO" "Forca HAGS e preemption da GPU. Em alguns PCs pode causar crash, flicker, perda do painel do driver ou exigir reinstalacao do driver. Teste isoladamente."
Set-TweakRiskMeta "14" "MODERADO" "Aumenta o tempo antes do reset do driver de video. Pode evitar alguns crashes, mas tambem esconder travamentos reais da GPU."
Set-TweakRiskMeta "15" "MODERADO" "Mexe em parametros antigos de kernel e cache. O ganho costuma ser incerto e pode variar bastante entre sistemas."
Set-TweakRiskMeta "16" "MODERADO" "Mantem mais componentes do kernel na RAM. Pode ajudar em alguns cenarios, mas aumenta consumo de memoria."
Set-TweakRiskMeta "17" "EXPERIMENTAL" "Ativa recursos antigos de TCP/offload. O efeito depende muito de placa de rede, driver e versao do Windows."
Set-TweakRiskMeta "18" "BAIXO RISCO" "Em geral e seguro para SSDs modernos. Ainda assim, pode alterar o comportamento de cache e algumas rotinas do NTFS."
Set-TweakRiskMeta "19" "MODERADO" "Prioriza audio para baixa latencia. Pode ser util em jogos, mas interferir em DAWs, streaming e dispositivos de audio especificos."
Set-TweakRiskMeta "20" "EXPERIMENTAL" "Mexe na fila de apresentacao do DWM. Pode causar artefatos, alt-tab estranho, stutter ou tela piscando. Teste isoladamente."
Set-TweakRiskMeta "21" "ALTO RISCO" "Tweaks agressivos de DPC podem degradar estabilidade, gerar travamentos, audio picotando ou piora de latencia."
Set-TweakRiskMeta "22" "ALTO RISCO" "Tweaks de timer do kernel sao sensiveis e podem piorar frametime, resposta do sistema e compatibilidade com alguns jogos."
Set-TweakRiskMeta "23" "ALTO RISCO" "Tweaks de scheduler podem reduzir estabilidade e causar perda de desempenho em parte dos sistemas."
Set-TweakRiskMeta "24" "EXPERIMENTAL" "Ajusta worker threads do Executive. O beneficio e incerto e pode afetar cargas de I/O ou servicos do sistema."
Set-TweakRiskMeta "25" "ALTO RISCO" "Desativar Dynamic Tick pode piorar stutter, consumo e comportamento do timer. Evite combinar com outros tweaks de timer antes de testar isoladamente."
Set-TweakRiskMeta "26" "ALTO RISCO" "Tweaks de HPET e platform tick podem piorar FPS, frametime e responsividade. Teste isoladamente e nunca junto sem baseline."
Set-TweakRiskMeta "27" "MODERADO" "Remove hibernacao e hiberfil.sys. Pode liberar espaco, mas desativa recursos como Fast Startup e hibernacao."
Set-TweakRiskMeta "28" "ALTO RISCO" "Desativa mitigacoes de seguranca da CPU. Pode reduzir protecao contra vulnerabilidades e nao e recomendavel em PCs expostos."
Set-TweakRiskMeta "29" "MODERADO" "Ajusta somente o perfil MMCSS da tarefa Games. O risco e bem menor que tweaks de GraphicsDrivers, mas ainda vale validar em jogo competitivo."
Set-TweakRiskMeta "30" "EXPERIMENTAL" "Muda o SvcHostSplitThreshold. O efeito e incerto e pode alterar o isolamento de servicos do Windows."
Set-TweakRiskMeta "31" "BAIXO RISCO" "So reduz o atraso de abertura de menus na interface. O impacto e visual e facilmente reversivel."
Set-TweakRiskMeta "32" "EXPERIMENTAL" "Tweaks de fila USB e polling dependem muito de controladora, mouse e driver. Podem ajudar, mas devem ser testados isoladamente em perifericos USB."
Set-TweakRiskMeta "33" "EXPERIMENTAL" "Mexe em preferencia global de GPU e shader cache. Pode ajudar ou atrapalhar, e deve ser testado isoladamente antes de combinar com MPO/HAGS/DWM."
Set-TweakRiskMeta "34" "MODERADO" "Desativa a indexacao e o Search do Windows. Pode reduzir uso de disco, mas piora buscas e recursos que dependem do WSearch."
Set-TweakRiskMeta "35" "BAIXO RISCO" "Altera apenas a interface do Windows 11. O impacto costuma ser visual e facil de reverter."
Set-TweakRiskMeta "36" "BAIXO RISCO" "Desativa o Copilot. Normalmente afeta apenas o recurso e a integracao visual do Windows 11."
Set-TweakRiskMeta "37" "BAIXO RISCO" "Muda a aparencia e alguns atalhos do menu Iniciar e da barra. E basicamente uma preferencia de interface."
Set-TweakRiskMeta "38" "EXPERIMENTAL" "Desativa Nagle por interface. Pode reduzir atraso em alguns jogos, mas tambem piorar throughput ou comportamento de rede."
Set-TweakRiskMeta "39" "MODERADO" "Remove throttling de rede no perfil multimidia. Pode ajudar em jogos, mas nem sempre traz ganho real."
Set-TweakRiskMeta "40" "MODERADO" "Desativa varios recursos de privacidade e localizacao. Pode quebrar mapas, recomendacoes e alguns recursos de conta Microsoft."
Set-TweakRiskMeta "41" "MODERADO" "Reduz telemetria e diagnostico. Pode melhorar privacidade, mas limitar alguns recursos de suporte e troubleshooting."
Set-TweakRiskMeta "42" "MODERADO" "Ativa plano de energia agressivo. Em notebook pode aumentar calor, ruido e consumo de bateria."
Set-TweakRiskMeta "43" "BAIXO RISCO" "Normalmente seguro. So desativa Game Bar e gravacao do Windows."
Set-TweakRiskMeta "44" "MODERADO" "Ajusta politica de prioridades do sistema. O beneficio varia e pode interferir em multitarefa."
Set-TweakRiskMeta "45" "MODERADO" "Desativa servicos Xbox. Pode quebrar Game Pass, overlays, cloud save e alguns controles/acessorios."
Set-TweakRiskMeta "46" "EXPERIMENTAL" "Aplica politicas de TCP que dependem muito da placa de rede e do driver. O ganho e inconsistente."
Set-TweakRiskMeta "47" "BAIXO RISCO" "Muda efeitos visuais para melhor desempenho. O impacto e principalmente estetico."
Set-TweakRiskMeta "48" "MODERADO" "Mantem partes do kernel na RAM. Pode aumentar uso de memoria e nao melhora todos os PCs."
Set-TweakRiskMeta "49" "BAIXO RISCO" "Apenas desativa recursos da tela de bloqueio. O impacto e funcional e visual."
Set-TweakRiskMeta "50" "BAIXO RISCO" "Reduz sugestoes e instalacoes silenciosas. Pode apenas remover recomendacoes e apps promocionais."
Set-TweakRiskMeta "51" "BAIXO RISCO" "Voltado a privacidade. Pode desativar personalizacao de anuncios e algumas sincronizacoes."
Set-TweakRiskMeta "52" "BAIXO RISCO" "Desativa feed e historico de atividades. O impacto costuma ser pequeno fora de recursos de Timeline e pesquisa."
Set-TweakRiskMeta "53" "MODERADO" "Desativa feedback e alguns logs de diagnostico. Pode dificultar analise de erros e suporte."
Set-TweakRiskMeta "54" "BAIXO RISCO" "Ajusta politicas do Windows Update para evitar reinicios forcados. Ainda assim, pode mudar o comportamento de atualizacao."
Set-TweakRiskMeta "55" "BAIXO RISCO" "Desativa downloads automaticos da Store. O risco e baixo, mas apps da Store deixam de atualizar sozinhos."
Set-TweakRiskMeta "56" "MODERADO" "Desativa o probe de conectividade do Windows. Pode gerar alerta falso de sem internet e afetar captive portal."
Set-TweakRiskMeta "57" "MODERADO" "Combo de privacidade com varias alteracoes de uma vez. Pode desligar recursos de busca, telemetria e assistentes."
Set-TweakRiskMeta "58" "MODERADO" "Combo de performance e servicos Xbox. Pode ajudar em jogos, mas tambem reduzir funcionalidades do sistema."
Set-TweakRiskMeta "59" "MODERADO" "Remove aplicativos UWP. Em geral e seguro, mas a reversao pode exigir reinstalacao manual pela Store."
Set-TweakRiskMeta "60" "MODERADO" "Remove um conjunto maior de apps do Windows. A reversao nem sempre e simples e pode exigir reinstalacao manual."
Set-TweakRiskMeta "61" "MODERADO" "Combo seguro de Game DVR + MMCSS Games. Ainda e um pacote de varias mudancas ao mesmo tempo, entao vale validar jogo por jogo."
Set-TweakRiskMeta "62" "BAIXO RISCO" "So desativa notificacoes toast. O impacto principal e perder avisos do sistema e de apps."
Set-TweakRiskMeta "63" "MODERADO" "Desativa tarefas agendadas de telemetria e diagnostico. Pode reduzir coleta, mas tambem remover manutencao e rastreio de falhas."
Set-TweakRiskMeta "64" "MODERADO" "Remove Cortana e muda politicas de busca. A reversao pode depender de reinstalacao manual."
Set-TweakRiskMeta "65" "MODERADO" "Desinstala o OneDrive. Pode interromper backup, sincronizacao e integracoes do Explorer."
Set-TweakRiskMeta "66" "ALTO RISCO" "Desativa uma lista extensa de servicos. Pode quebrar recursos do Windows, rede, perifericos e diagnostico."
Set-TweakRiskMeta "67" "MODERADO" "Coloca varios servicos como Manual. Pode reduzir consumo, mas causar atraso ou falha em recursos dependentes."
Set-TweakRiskMeta "68" "ALTO RISCO" "Ativa overrides internos pouco documentados do Windows. Pode causar incompatibilidades e e dificil prever o efeito."
Set-TweakRiskMeta "69" "ALTO RISCO" "Mexe em timeout do framework de drivers WDF. Pode afetar USB, dispositivos e gerenciamento de energia."
Set-TweakRiskMeta "70" "MODERADO" "Troca o DNS de todas as interfaces. Pode melhorar resolucao, mas quebrar redes locais, captive portals ou politicas corporativas."
Set-TweakRiskMeta "71" "MODERADO" "Remove a reserva de banda do QoS por politica. O ganho e discutivel e pode afetar redes corporativas."
Set-TweakRiskMeta "72" "EXPERIMENTAL" "Ajustes globais de TCP/IP dependem da placa, do driver e da operadora. Podem ajudar ou piorar throughput e latencia."
Set-TweakRiskMeta "73" "MODERADO" "Prioriza trafego de jogos no perfil multimidia. O efeito real varia e pode alterar multitarefa de rede."
Set-TweakRiskMeta "74" "EXPERIMENTAL" "Desativa Nagle globalmente. Pode reduzir atraso em alguns cenarios, mas prejudicar outros fluxos de rede."
Set-TweakRiskMeta "75" "MODERADO" "Desativa o NDU. Pode economizar recursos, mas reduz diagnostico e monitoramento de uso de rede."
Set-TweakRiskMeta "76" "EXPERIMENTAL" "Tweaks de prioridade de IRQ sao pouco previsiveis em PCs modernos e podem nao trazer beneficio real."
Set-TweakRiskMeta "77" "EXPERIMENTAL" "Aumenta janelas e buffers de recepcao. Pode melhorar throughput em alguns cenarios, mas tambem aumentar latencia."
Set-TweakRiskMeta "78" "EXPERIMENTAL" "Aumenta janelas e buffers de envio. O efeito depende da pilha de rede, da NIC e do tipo de conexao."
Set-TweakRiskMeta "79" "MODERADO" "Muda portas efemeras e tempo de espera TCP. Pode alterar compatibilidade de apps e comportamento de conexoes."
Set-TweakRiskMeta "80" "MODERADO" "Forca MTU 1500. Se a rede nao suportar esse valor, podem surgir perdas, lentidao ou sites abrindo parcialmente."
Set-TweakRiskMeta "81" "ALTO RISCO" "Desativar IPv6 pode quebrar servicos do Windows, jogos, descoberta de rede e alguns provedores."
Set-TweakRiskMeta "82" "EXPERIMENTAL" "Ativa RSS e TCPA por registro. O resultado depende de driver, hardware e suporte real da NIC."
Set-TweakRiskMeta "83" "EXPERIMENTAL" "Desativa Large Send Offload. Pode reduzir buffering em alguns casos, mas elevar uso de CPU ou piorar throughput."
Set-TweakRiskMeta "84" "EXPERIMENTAL" "Desativa interrupt moderation. Pode baixar latencia, mas aumentar uso de CPU e reduzir estabilidade em algumas NICs."
Set-TweakRiskMeta "85" "MODERADO" "Reduz bastante o TTL do cache DNS. Pode aumentar consultas e nem sempre melhora a experiencia real."
Set-TweakRiskMeta "86" "MODERADO" "Remove temporarios e alguns caches. Ganha espaco, mas pode causar reconstrucoes lentas na primeira abertura de apps."
Set-TweakRiskMeta "87" "BAIXO RISCO" "Limpa o cache DNS. Em geral e seguro e apenas pode exigir nova resolucao dos dominios."
Set-TweakRiskMeta "88" "MODERADO" "Apaga logs do sistema. E util para limpeza, mas remove historico importante para diagnostico."
Set-TweakRiskMeta "89" "MODERADO" "Limpa TEMP e relatorios de erro. Pode liberar espaco, mas apaga vestigios uteis para suporte."
Set-TweakRiskMeta "90" "BAIXO RISCO" "Remove cache de miniaturas. O Windows apenas vai recriar as thumbnails depois."
Set-TweakRiskMeta "91" "MODERADO" "Reseta cache do Windows Update. Pode ajudar em erros, mas interrompe downloads em andamento e historico local."
Set-TweakRiskMeta "92" "BAIXO RISCO" "Limpa cache de shaders da NVIDIA. Pode causar stutter temporario ate o cache ser reconstruido."
Set-TweakRiskMeta "93" "BAIXO RISCO" "Limpa cache de shaders da AMD. Pode causar stutter temporario ate o cache ser reconstruido."
Set-TweakRiskMeta "94" "BAIXO RISCO" "Executa SFC para reparo. O risco e baixo, mas o processo pode ser demorado."
Set-TweakRiskMeta "95" "BAIXO RISCO" "Executa DISM para reparo da imagem. O risco e baixo, mas o processo pode demorar bastante."
Set-TweakRiskMeta "96" "MODERADO" "Limpeza profunda remove mais caches e dumps. Ajuda a liberar espaco, mas apaga arquivos uteis de diagnostico."
Set-TweakRiskMeta "97" "MODERADO" "Executa varias limpezas em lote. O impacto e maior e pode exigir reconstrucao de caches depois."
Set-TweakRiskMeta "98" "BAIXO RISCO" "Na pratica este item limpa historico de URLs digitadas. O impacto e pequeno e mais cosmetico que de performance."
Set-TweakRiskMeta "99" "MODERADO" "Desativar Prefetch pode prejudicar boot e abertura de apps em parte dos sistemas, especialmente fora de SSD rapido."
Set-TweakRiskMeta "100" "MODERADO" "Limpar Prefetch pode deixar a primeira inicializacao e a abertura inicial de apps mais lenta ate o cache ser refeito."
Set-TweakRiskMeta "101" "BAIXO RISCO" "Remove atraso de inicializacao de apps em logon. O impacto costuma ser pequeno e reversivel."
Set-TweakRiskMeta "102" "MODERADO" "Desativa Fast Startup. Pode deixar o boot mais limpo, mas tambem mais lento em alguns PCs."
Set-TweakRiskMeta "103" "MODERADO" "Coloca servicos importantes em Manual. Pode economizar recursos, mas atrasar busca, update e cache do Windows."
Set-TweakRiskMeta "104" "MODERADO" "Desativa Cortana de forma mais ampla. Pode afetar busca do Windows e exigir reinstalacao para voltar ao padrao."
Set-TweakRiskMeta "105" "MODERADO" "Remove apps OEM. Pode apagar utilitarios do fabricante que controlam drivers, teclas especiais ou energia."
Set-TweakRiskMeta "106" "MODERADO" "Reduz agendamento automatico do Defender. Pode diminuir scans em segundo plano, mas tambem reduzir cobertura automatica."
Set-TweakRiskMeta "107" "MODERADO" "Desativa indexacao do Windows. Pode poupar disco, mas piora buscas e recursos dependentes do WSearch."
Set-TweakRiskMeta "108" "MODERADO" "Desativa manutencao automatica de desfragmentacao. Em HDD pode ser ruim; em SSD normalmente o ganho e pequeno."
Set-TweakRiskMeta "109" "MODERADO" "Apaga logs de eventos, incluindo Security. Bom para limpeza, ruim para auditoria e diagnostico."
Set-TweakRiskMeta "110" "ALTO RISCO" "Reduz prompts do UAC para administradores. Isso piora a seguranca e aumenta a chance de execucao silenciosa de malware."
Set-TweakRiskMeta "111" "MODERADO" "Desativa localizacao e o servico correspondente. Pode quebrar mapas, clima, encontrar dispositivo e apps dependentes."
Set-TweakRiskMeta "112" "BAIXO RISCO" "So desativa notificacoes do Firewall. O firewall continua ativo, mas alertas deixam de aparecer."
Set-TweakRiskMeta "113" "MODERADO" "Desativa servicos de diagnostico. Pode economizar recursos, mas dificulta deteccao e reparo de problemas."
Set-TweakRiskMeta "114" "BAIXO RISCO" "Define o pagefile como gerenciado pelo sistema. Em geral e uma opcao segura e recomendada."
Set-TweakRiskMeta "115" "EXPERIMENTAL" "Desativa AppCompatCache. O ganho e incerto e pode afetar compatibilidade ou telemetria de apps legados."
Set-TweakRiskMeta "116" "BAIXO RISCO" "Evita limpar o pagefile no desligamento. Normalmente seguro e so altera o tempo de shutdown e privacidade local."
Set-TweakRiskMeta "117" "BAIXO RISCO" "Desativa rastreamento de apps usados. O impacto e pequeno e mais ligado a privacidade."
Set-TweakRiskMeta "118" "BAIXO RISCO" "Reinicia o FontCache e limpa arquivos corrompidos. Pode causar reconstrucoes temporarias do cache."
Set-TweakRiskMeta "119" "MODERADO" "Desativa notificacoes push. Pode quebrar avisos de apps, email e alertas do sistema."
Set-TweakRiskMeta "120" "MODERADO" "Desativa a tarefa de manutencao regular. Isso pode reduzir tarefas automaticas importantes de manutencao do Windows."
Set-TweakRiskMeta "121" "MODERADO" "Bloqueia sincronizacao do OneDrive. Pode interromper backup de Desktop, Documentos e Fotos."
Set-TweakRiskMeta "122" "BAIXO RISCO" "Desativa downloads automaticos da Store. O impacto e apenas funcional para apps UWP."
Set-TweakRiskMeta "123" "MODERADO" "Impede apps em segundo plano. Pode reduzir consumo, mas afeta sincronizacao, notificacoes e tarefas silenciosas."
Set-TweakRiskMeta "124" "BAIXO RISCO" "Desativa o Centro de Acoes. O impacto e principalmente visual e de notificacoes."
Set-TweakRiskMeta "125" "BAIXO RISCO" "Desativa historico de atividades. O impacto costuma ser pequeno fora de recursos de produtividade."
Set-TweakRiskMeta "126" "BAIXO RISCO" "Desativa a Timeline do Windows. O efeito e funcional e facil de reverter."
Set-TweakRiskMeta "127" "BAIXO RISCO" "Impede instalacao silenciosa de apps sugeridos. Em geral so remove comportamento promocional do Windows."
Set-TweakRiskMeta "128" "MODERADO" "Ajusta privacidade e localizacao. Pode melhorar privacidade, mas afeta apps baseados em local."
Set-TweakRiskMeta "129" "BAIXO RISCO" "Desativa Consumer Features do Windows. Normalmente so remove sugestoes e conteudo promocional."
Set-TweakRiskMeta "130" "BAIXO RISCO" "Limpa itens da barra de tarefas. O impacto e basicamente visual e de usabilidade."
Set-TweakRiskMeta "131" "BAIXO RISCO" "Remove sugestoes do menu Iniciar. O efeito e apenas de interface."
Set-TweakRiskMeta "132" "BAIXO RISCO" "Ajusta comportamento do Explorer. O impacto e de preferencia visual e de navegacao."
Set-TweakRiskMeta "133" "BAIXO RISCO" "Desativa historico do Acesso Rapido. O efeito e pequeno e ligado a privacidade/usabilidade."
Set-TweakRiskMeta "134" "EXPERIMENTAL" "Forca aceleracao por hardware para WPF/DX. Em drivers problemáticos pode causar artefatos ou instabilidade visual."
Set-TweakRiskMeta "135" "BAIXO RISCO" "Desativa transparencia do Windows. O impacto e so visual."
Set-TweakRiskMeta "136" "BAIXO RISCO" "Desativa animacoes de janela e barra. O impacto e visual e reversivel."
Set-TweakRiskMeta "137" "BAIXO RISCO" "Reduz sombras e alguns efeitos visuais. O impacto e basicamente estetico."
Set-TweakRiskMeta "138" "BAIXO RISCO" "Define o Windows para melhor desempenho visual. O risco e baixo e a mudanca e principalmente estetica."
Set-TweakRiskMeta "139" "BAIXO RISCO" "Desativa sons do sistema. O impacto e apenas funcional e de preferencia pessoal."
foreach ($t in $global:TweaksMaster) {
    if ([string]::IsNullOrWhiteSpace([string]$t.BenefitMessage)) {
        $t["BenefitMessage"] = Get-AutoBenefitMessage -Tweak $t
    }
}
$global:Profiles = [ordered]@{
    # ── LEVE: ajustes de baixo risco, visuais, entrada e pequenas limpezas ─
    "Leve" = @(
        "09","11","18",
        "35","36","37","43","47","50","51","52","62",
        "87","90",
        "98","101","112","114","116","117","118","122","124","125","126","127","129","130","131","132","133","135","136","137","138","139"
    )
    # ── AGRESSIVO: desempenho geral sem itens de ALTO RISCO ───────────────
    "Agressivo" = @(
        "01","02","05","06","07","09","10","11",
        "15","16","18","19","27","34","35","36","39",
        "40","41","42","43","44","45","47","48","50","51","52","53",
        "58","59","62","63","67",
        "70","71","73","75","85",
        "86","87","90",
        "98","99","101","102","103","107","108","112","113","114","116","117","119","120","123","125","126","127","128","129","130","131","132","133","135","136","137","138","139"
    )
    # ── E-SPORT: baixa latencia para jogos competitivos, sem ALTO RISCO ───
    "E-sport" = @(
        "01","02","05","06","07","09","10","11",
        "15","16","18","19","27","32","35","36","38","39",
        "42","43","44","45","47","58",
        "70","71","73","75","85","87",
        "99","101","102","107","117","119","123","135","136","137","138","139"
    )
    # ── COMPETITIVO: E-sport + timer/kernel/rede/driver experimentais ─────
    "Competitivo" = @(
        "01","02","04","05","06","07","09","10","11","12",
        "13","14","15","16","17","18","19","20","21","22","23","24",
        "25","26","27","29","30","31","32","33","34",
        "35","36","38","39","40","41","42","43","44","45","46","47",
        "58","61","63","67","69",
        "70","71","72","73","74","75","76","77","78","79","80","82","83","84","85",
        "86","87","92","93",
        "99","101","102","107","108","115","117","119","120","123",
        "131","133","135","136","137","138","139"
    )
}
$out = @{
  tweaks = @($global:TweaksMaster | ForEach-Object {
    @{ id=$_.Id; cat=$_.Cat; nome=$_.Nome; desc=$_.Desc; apply=$_.Apply.ToString().Trim(); remove=$_.Remove.ToString().Trim();
       risk=$_.RiskLevel; riskMsg=$_.RiskMessage; benefit=$_.BenefitMessage }
  })
  profiles = $global:Profiles
}
$out | ConvertTo-Json -Depth 6 | Set-Content -Encoding UTF8 -Path (Join-Path $PSScriptRoot '..\data\tweaks.json')
Write-Host ("tweaks: " + $global:TweaksMaster.Count)
