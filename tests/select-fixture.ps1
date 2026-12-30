# Target only visible file dialogs owned by this exact runner process.
# The CI build sets the initial folder. React and SQLite check what was returned.
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class ProjectFixtureDialog {
    private delegate bool Visit(IntPtr hwnd, IntPtr state);
    [DllImport("user32.dll")] private static extern bool EnumWindows(Visit callback, IntPtr state);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetClassName(IntPtr hwnd, StringBuilder name, int size);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] private static extern bool IsWindowEnabled(IntPtr hwnd);
    [DllImport("user32.dll")] private static extern IntPtr GetDlgItem(IntPtr hwnd, int id);
    [DllImport("user32.dll")] private static extern bool PostMessage(IntPtr hwnd, uint message, IntPtr w, IntPtr l);

    public static bool Submit(uint process, bool cancel) {
        bool sent = false;
        EnumWindows((hwnd, _) => {
            GetWindowThreadProcessId(hwnd, out uint owner);
            if (owner != process || !IsWindowVisible(hwnd)) return true;
            var name = new StringBuilder(128);
            GetClassName(hwnd, name, name.Capacity);
            if (name.ToString() != "#32770") return true;
            IntPtr ok = GetDlgItem(hwnd, 1), back = GetDlgItem(hwnd, 2);
            if (ok == IntPtr.Zero || back == IntPtr.Zero)
                return true;
            IntPtr button = cancel ? back : ok;
            if (!IsWindowEnabled(button) || !IsWindowVisible(button)) return true;
            GetWindowThreadProcessId(button, out uint buttonOwner);
            if (buttonOwner != process) return true;
            sent = PostMessage(button, 0x00F5, IntPtr.Zero, IntPtr.Zero); // BM_CLICK
            return !sent;
        }, IntPtr.Zero);
        return sent;
    }
}
'@
function Select-FixtureFolder([int]$DesktopId, [bool]$Cancel) {
    $sent = [ProjectFixtureDialog]::Submit($DesktopId, $Cancel)
    if ($sent) {
        Write-Host "Submitted native folder button (cancel=$Cancel)"
        Start-Sleep -Milliseconds 500
    }
    return $sent
}
