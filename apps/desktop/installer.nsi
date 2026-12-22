Unicode true
RequestExecutionLevel user
Name "Forja"
VIProductVersion "${FORJA_NUMERIC_VERSION}.0"
VIAddVersionKey "ProductName" "Forja"
VIAddVersionKey "FileDescription" "Instalador do Forja"
VIAddVersionKey "LegalCopyright" "Forja · MIT"
VIAddVersionKey "FileVersion" "${FORJA_VERSION}"
VIAddVersionKey "ProductVersion" "${FORJA_VERSION}"
OutFile "../../dist/desktop/Forja-Windows-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Forja"
SetCompressor zlib
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Forja"
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "x64.nsh"
!include "Win\COM.nsh"
!define MUI_ICON "forja.ico"
!define MUI_UNICON "forja.ico"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Este pacote requer Windows de 64 bits." /SD IDOK
    Abort
  ${EndIf}
FunctionEnd

Section "Forja"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "../../dist/desktop/Forja-win32-x64/*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  FileOpen $0 "$INSTDIR\forja-installed.txt" w
  FileWrite $0 "${FORJA_VERSION}"
  FileClose $0
  ; The update helper validates this separate stage before switching directories.
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/ForjaStage" $1
  IfErrors register
  Return
  register:
  CreateShortcut "$SMPROGRAMS\Forja.lnk" "$INSTDIR\Forja.exe" "" "$INSTDIR\resources\app\forja.ico" 0
  IfFileExists "$DESKTOP\Forja.lnk" +2
    CreateShortcut "$DESKTOP\Forja.lnk" "$INSTDIR\Forja.exe" "" "$INSTDIR\resources\app\forja.ico" 0
  WriteRegStr HKCU "${KEY}" "DisplayName" "Forja"
  WriteRegStr HKCU "${KEY}" "Publisher" "Forja"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${FORJA_VERSION}"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Forja.exe"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd
; A shortcut may have been replaced by the user or synced from another PC.
Function un.RemoveForjaShortcut
  Pop $0
  IfFileExists "$0" 0 done
  !insertmacro ComHlpr_CreateInProcInstance ${CLSID_ShellLink} ${IID_IShellLink} r1 ""
  ${If} $1 P<> 0
    ${IUnknown::QueryInterface} $1 '("${IID_IPersistFile}",.r2)'
    ${If} $2 P<> 0
      ${IPersistFile::Load} $2 '("$0",${STGM_READ}).r3'
      ${If} $3 = 0
        ${IShellLink::GetPath} $1 '(.r4,${NSIS_MAX_STRLEN},0,4).r3'
        ${If} $3 = 0
        ${AndIf} $4 == "$INSTDIR\Forja.exe"
          Delete "$0"
        ${EndIf}
      ${EndIf}
      ${IUnknown::Release} $2 ""
    ${EndIf}
    ${IUnknown::Release} $1 ""
  ${EndIf}
  done:
FunctionEnd

Section "Uninstall"
  SetShellVarContext current
  Push "$SMPROGRAMS\Forja.lnk"
  Call un.RemoveForjaShortcut
  Push "$DESKTOP\Forja.lnk"
  Call un.RemoveForjaShortcut
  !include "../../dist/desktop/installed-files.nsh"
  Delete "$INSTDIR\Desinstalar.exe"
  Delete "$INSTDIR\forja-installed.txt"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
SectionEnd
