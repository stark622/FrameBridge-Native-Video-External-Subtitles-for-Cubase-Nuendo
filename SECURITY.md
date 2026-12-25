# Security — what FrameBridge changes on your PC

FrameBridge Beta 4 is installed by `INSTALL.cmd` and removed by `UNINSTALL.cmd`. This page lists exactly what the installer touches, what it never does, and how you can check it yourself. It describes the public release `FrameBridge Native Video and Subtitles for Cubase and Nuendo Beta v4.zip` (SHA-256 below).

## What the installer changes

Only in the Cubase or Nuendo installations you select, and only if the program is recognised as Steinberg Cubase/Nuendo and its video engine is a supported version. Anything else is not offered and not changed.

| Location | Change |
|---|---|
| `<program folder>\Components\videoengine.dll` | Replaced by the FrameBridge video engine. The original is saved first (see below). |
| `<program folder>\Components\MXFHandler\mxfhandler.dll` | Not replaced any more: MXF import stays the program's own. If an earlier FrameBridge beta replaced it, the original is put back. |
| `<program folder>\Components\avisupport.dll` | Replaced the same way as the video engine, only in Cubase 16 and Nuendo 15.0.40. |
| `<program folder>\Components\csvfilter.dll` | Replaced the same way, only in Nuendo: the CSV Marker import, which then also takes subtitle files and dubbing scripts. |
| `<program folder>\_dsreader\` | New folder: the saved original files, FrameBridge's FFmpeg libraries and, in older versions only, copies of some of the program's own video helper files. |
| `%ProgramData%\CubaseNuendoDirectShow\install_state.json` | Small record of what was installed and the SHA-256 of each original, used by `UNINSTALL.cmd`. |

The installer asks for administrator rights (Windows UAC) only because the Steinberg program folder is under `Program Files`.

## What it never does

- No services, scheduled tasks, startup entries, drivers or browser extensions.
- No antivirus or Windows Defender exclusions, no firewall rules, no changes to system settings.
- No registry changes. (`UNINSTALL.cmd` only removes media-type entries that an early pre-release build may have added, and only if they still have exactly that value.)
- No network access: the installer, the FrameBridge DLLs and the bundled FFmpeg libraries do not use the internet. No telemetry, no licence server, no update checks.
- It does not touch your projects, media files, preferences, plug-ins or other programs. Your video and subtitle files are only read.

## How install and uninstall stay safe

- Every original file is copied to `_dsreader` and checked by SHA-256 **before** anything is replaced, and that record is written to disk first. If the installation is interrupted at any point (crash, power loss, closed window), `UNINSTALL.cmd` can always restore the original.
- Files are replaced in one step and checked by SHA-256 after copying.
- `UNINSTALL.cmd` restores the original files byte for byte and checks them again. It refuses to change anything it does not recognise: if a Cubase/Nuendo update has meanwhile installed a new original, uninstall leaves it alone instead of putting an old file back.
- **Updating Cubase/Nuendo:** after the Steinberg update simply run `INSTALL.cmd` again. The installer sees the update over FrameBridge and backs up the new original files. A new major version with a different video engine is not offered, and nothing is changed. If something does not work after an update, write to support (address below).

## Local diagnostic log

To help diagnose problems, FrameBridge writes a technical log to `%TEMP%\cubase_dsreader.log` (for example program and media file paths, video format and timing details). It stays on your computer, is never sent anywhere, is limited to 5 MB (one previous log is kept) and can be deleted at any time. Two small settings files, `booth.ini` (second window) and `markers.ini` (marker import), are kept in `%APPDATA%\FrameBridge`.

## Check it yourself

- **Release file:** `FrameBridge Native Video and Subtitles for Cubase and Nuendo Beta v4.zip`, SHA-256 `41723741420211785b0c7da0713923af1d0bb39442f86551432d3b5818064614`. In Windows: `certutil -hashfile "<file>.zip" SHA256`. [VirusTotal report](https://www.virustotal.com/gui/file/41723741420211785b0c7da0713923af1d0bb39442f86551432d3b5818064614/detection).
- **No network libraries:** any PE viewer (for example `dumpbin /imports` from Visual Studio) shows that none of the DLLs or the EXE in `_runtime` import Windows networking libraries (`ws2_32`, `wininet`, `winhttp`).
- **FFmpeg:** the libraries are built under LGPL 2.1 without network support (`--disable-network`, visible in the build configuration embedded in the DLLs). The exact FFmpeg source and the build recipe are included in the package under `_runtime\ffmpeg\SOURCE`; licences are in `_runtime\ffmpeg\LICENSES`.
- **Installer script:** `_runtime\setup.ps1` is a plain PowerShell script you can read before running it.

## Limits — said honestly

- FrameBridge Beta is **not code-signed** yet, so Windows may show "Unknown publisher", and some heuristic antivirus engines may flag the pattern of replacing a program DLL.
- The FrameBridge engine is closed-source commercial software. There has been no independent security audit; the statements above describe its observable behaviour and can be checked as shown.

## Reporting a problem

Write to **stark622@ukr.net** with your Windows and Cubase/Nuendo version and what happened. Please report security issues privately by email first.
