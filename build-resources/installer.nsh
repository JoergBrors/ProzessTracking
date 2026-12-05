; ARM64 only: electron-builder's PowerShell probe (Get-ExecutionPolicy) did not return on Windows ARM64, so the
; silent installer hung without installing anything. The check for a running app then uses tasklist, which
; electron-builder already does on systems without PowerShell. Other architectures keep the default.
!ifdef APP_ARM64
  !include "getProcessInfo.nsh"
  Var pid

  !macro customCheckAppRunning
    Var /GLOBAL IsPowerShellAvailable
    StrCpy $IsPowerShellAvailable 1
    !insertmacro _CHECK_APP_RUNNING
  !macroend
!endif
