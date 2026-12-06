# SPDX-License-Identifier: GPL-2.0-or-later
# D1Loopback.ps1 - installs the "Microsoft KM-TEST Loopback Adapter" without the Add Hardware wizard.
# Windows ships no cmdlet that creates this root-enumerated device; this does what devcon's "install netloop.inf *MSLOOP"
# does, through SetupAPI and newdev.dll (no external binary, nothing downloaded). Dot-sourced by d1-lab-net.ps1.
# Needs administrator. Nothing runs when this file is dot-sourced: it only defines functions.
$D1LoopbackHardwareId = '*MSLOOP'
$D1LoopbackInfName = 'netloop.inf'
# Test hook: when this environment variable is 1, Install-D1LoopbackAdapter throws before it touches the system, so the
# tests can exercise the failure path. Only tests set it.
$D1LoopbackTestFailVar = 'D1_TEST_LOOPBACK_FAIL'

function Initialize-D1Loopback {
    if ('D1.LoopbackInstaller' -as [type]) { return }
    Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
namespace D1 {
    public static class LoopbackInstaller {
        [StructLayout(LayoutKind.Sequential)]
        struct SP_DEVINFO_DATA { public uint cbSize; public Guid ClassGuid; public uint DevInst; public UIntPtr Reserved; }
        const uint DICD_GENERATE_ID = 1;
        const uint SPDRP_HARDWAREID = 1;
        const uint DIF_REMOVE = 0x05;
        const uint DIF_REGISTERDEVICE = 0x19;
        const uint INSTALLFLAG_FORCE = 1;
        static readonly IntPtr InvalidHandle = new IntPtr(-1);

        [DllImport("setupapi.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern bool SetupDiGetINFClassW(string inf, ref Guid classGuid, StringBuilder className, uint size, out uint required);
        [DllImport("setupapi.dll", SetLastError = true)]
        static extern IntPtr SetupDiCreateDeviceInfoList(ref Guid classGuid, IntPtr hwnd);
        [DllImport("setupapi.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern bool SetupDiCreateDeviceInfoW(IntPtr set, string name, ref Guid classGuid, string description, IntPtr hwnd, uint flags, ref SP_DEVINFO_DATA data);
        [DllImport("setupapi.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern bool SetupDiSetDeviceRegistryPropertyW(IntPtr set, ref SP_DEVINFO_DATA data, uint property, byte[] buffer, uint size);
        [DllImport("setupapi.dll", SetLastError = true)]
        static extern bool SetupDiCallClassInstaller(uint function, IntPtr set, ref SP_DEVINFO_DATA data);
        [DllImport("setupapi.dll", SetLastError = true)]
        static extern bool SetupDiDestroyDeviceInfoList(IntPtr set);
        [DllImport("newdev.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern bool UpdateDriverForPlugAndPlayDevicesW(IntPtr hwnd, string hardwareId, string inf, uint flags, out bool rebootRequired);

        static Win32Exception Fail(string what) { return new Win32Exception(Marshal.GetLastWin32Error(), what); }

        // Creates the device and installs the driver. Returns true when Windows asks for a reboot; throws on failure
        // (after removing the half-made device, if it got that far).
        public static bool Install(string infPath, string hardwareId) {
            Guid classGuid = Guid.Empty;
            StringBuilder className = new StringBuilder(256);
            uint required;
            if (!SetupDiGetINFClassW(infPath, ref classGuid, className, (uint)className.Capacity, out required)) throw Fail("SetupDiGetINFClass");
            IntPtr set = SetupDiCreateDeviceInfoList(ref classGuid, IntPtr.Zero);
            if (set == InvalidHandle) throw Fail("SetupDiCreateDeviceInfoList");
            try {
                SP_DEVINFO_DATA data = new SP_DEVINFO_DATA();
                data.cbSize = (uint)Marshal.SizeOf(typeof(SP_DEVINFO_DATA));
                if (!SetupDiCreateDeviceInfoW(set, className.ToString(), ref classGuid, null, IntPtr.Zero, DICD_GENERATE_ID, ref data)) throw Fail("SetupDiCreateDeviceInfo");
                byte[] id = Encoding.Unicode.GetBytes(hardwareId + "\0\0");   // REG_MULTI_SZ
                if (!SetupDiSetDeviceRegistryPropertyW(set, ref data, SPDRP_HARDWAREID, id, (uint)id.Length)) throw Fail("SetupDiSetDeviceRegistryProperty");
                if (!SetupDiCallClassInstaller(DIF_REGISTERDEVICE, set, ref data)) throw Fail("SetupDiCallClassInstaller(DIF_REGISTERDEVICE)");
                // From here on the device exists: remove it again if the driver does not install.
                bool reboot = false;
                Exception failure = null;
                try {
                    if (!UpdateDriverForPlugAndPlayDevicesW(IntPtr.Zero, hardwareId, infPath, INSTALLFLAG_FORCE, out reboot)) failure = Fail("UpdateDriverForPlugAndPlayDevices");
                } catch (Exception e) { failure = e; }
                if (failure != null) {
                    SetupDiCallClassInstaller(DIF_REMOVE, set, ref data);
                    throw failure;
                }
                return reboot;
            } finally {
                SetupDiDestroyDeviceInfoList(set);
            }
        }
    }
}
'@
}

# Installs the adapter. Returns $true when a reboot is required, $false otherwise; throws when it cannot install.
function Install-D1LoopbackAdapter {
    if ($env:D1_TEST_LOOPBACK_FAIL -eq '1') { throw 'simulated install failure (D1_TEST_LOOPBACK_FAIL)' }
    $inf = Join-Path (Join-Path $env:SystemRoot 'INF') $D1LoopbackInfName
    if (-not (Test-Path -LiteralPath $inf -PathType Leaf)) { throw "$inf is not there" }
    Initialize-D1Loopback
    [D1.LoopbackInstaller]::Install($inf, $D1LoopbackHardwareId)
}
