#if SEANIME_BUNDLE
using Microsoft.Win32;
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography.X509Certificates;
using System.Security.Principal;
using System.Windows.Forms;

// Microsoft Evergreen deployment: https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution
internal static class WebViewRuntime
{
    const string Client = @"Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";

    static bool Installed()
    {
        // The helper is always x64. The per-machine updater writes the 32-bit registry view.
        bool Present(RegistryKey root, string path)
        {
            using var key = root.OpenSubKey(path);
            return Version.TryParse(key?.GetValue("pv") as string, out var version)
                && version > new Version(0, 0, 0, 0);
        }
        return Present(Registry.LocalMachine, @"SOFTWARE\WOW6432Node\" + Client)
            || Present(Registry.CurrentUser, @"Software\" + Client);
    }

    internal static int Ensure()
    {
        int error = 41;
        try
        {
            if (Installed()) return 0;
            using var user = WindowsIdentity.GetCurrent();
            // Never initiate an elevated, machine-wide install.
            if (new WindowsPrincipal(user).IsInRole(WindowsBuiltInRole.Administrator)) return 41;

            bool german = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "de";
            string prompt = german
                ? "Hentai.tv benötigt Microsoft Edge WebView2. Das Programm fehlt auf diesem PC. Jetzt das mitgelieferte Microsoft-Setup starten? Es lädt die Laufzeit aus dem Internet. Windows kann die Laufzeit auch für andere Apps verwenden."
                : "Hentai.tv requires Microsoft Edge WebView2, which is missing on this PC. Open the bundled Microsoft setup now? It downloads the runtime from the internet. Other apps may also use this runtime.";
            if (MessageBox.Show(prompt, "Seanime · Hentai.tv", MessageBoxButtons.YesNo, MessageBoxIcon.Question,
                    MessageBoxDefaultButton.Button2) != DialogResult.Yes) return 47;
            error = 42;
            string file = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "MicrosoftEdgeWebview2Setup.exe");
            if (!File.Exists(file) || (File.GetAttributes(file) & FileAttributes.ReparsePoint) != 0) return 42;
            error = 43;
            // Hold a read-only lock across validation and launch so the verified file cannot be swapped.
            using var locked = File.Open(file, FileMode.Open, FileAccess.Read, FileShare.Read);
            if (!TrustedBootstrapper(file)) return 43;
            if (Installed()) return 0;
            error = 44;
            using var process = Process.Start(new ProcessStartInfo(file) {
                WorkingDirectory = Environment.SystemDirectory, UseShellExecute = false
            });
            if (process == null) return 44;
            if (!process.WaitForExit(240000)) return 45;
            if (Installed()) return 0;
            return process.ExitCode == 0 ? 46 : 44;
        }
        catch (Exception) { return error; }
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct TrustFile
    {
        public uint Size;
        public string Path;
        public IntPtr File, Subject;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct TrustData
    {
        public uint Size;
        public IntPtr Policy, ClientData;
        public uint UI, Revocation, Choice;
        public IntPtr File;
        public uint Action;
        public IntPtr State, Url;
        public uint Flags, Context;
        public IntPtr Settings;
    }

    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("wintrust.dll", ExactSpelling = true)]
    static extern int WinVerifyTrust(IntPtr window, ref Guid action, ref TrustData data);
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("wintrust.dll", ExactSpelling = true)]
    static extern IntPtr WTHelperProvDataFromStateData(IntPtr state);
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("wintrust.dll", ExactSpelling = true)]
    static extern IntPtr WTHelperGetProvSignerFromChain(IntPtr provider, uint index, int counter, uint counterIndex);
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("wintrust.dll", ExactSpelling = true)]
    static extern IntPtr WTHelperGetProvCertFromChain(IntPtr signer, uint index);

    static bool TrustedBootstrapper(string file)
    {
        var policy = new Guid("00AAC56B-CD44-11D0-8CC2-00C04FC295EE"); // WINTRUST_ACTION_GENERIC_VERIFY_V2
        var info = new TrustFile { Size = (uint)Marshal.SizeOf<TrustFile>(), Path = file };
        var data = new TrustData {
            Size = (uint)Marshal.SizeOf<TrustData>(), UI = 2, Choice = 1, Action = 1,
            Flags = 0x80, // WTD_REVOCATION_CHECK_CHAIN_EXCLUDE_ROOT
            File = Marshal.AllocHGlobal((int)info.Size)
        };
        try
        {
            Marshal.StructureToPtr(info, data.File, false);
            if (WinVerifyTrust(new IntPtr(-1), ref policy, ref data) != 0) return false;
            // Read the actual validated Authenticode signer from the trust provider's state.
            var provider = WTHelperProvDataFromStateData(data.State);
            if (provider == IntPtr.Zero) return false;
            var signer = WTHelperGetProvSignerFromChain(provider, 0, 0, 0);
            if (signer == IntPtr.Zero) return false;
            var cert = WTHelperGetProvCertFromChain(signer, 0);
            if (cert == IntPtr.Zero) return false;
            // CRYPT_PROVIDER_CERT begins with cbStruct followed by the aligned pCert pointer.
            using var leaf = new X509Certificate2(Marshal.ReadIntPtr(cert, IntPtr.Size));
            return leaf.GetNameInfo(X509NameType.SimpleName, false) == "Microsoft Corporation"
                && FileVersionInfo.GetVersionInfo(file).OriginalFilename == "MicrosoftEdgeUpdateSetup.exe";
        }
        finally
        {
            if (data.State != IntPtr.Zero)
            {
                data.Action = 2; // WTD_STATEACTION_CLOSE
                WinVerifyTrust(new IntPtr(-1), ref policy, ref data);
            }
            Marshal.DestroyStructure<TrustFile>(data.File);
            Marshal.FreeHGlobal(data.File);
        }
    }
}
#endif
