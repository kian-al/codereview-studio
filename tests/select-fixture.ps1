# Only operate on the owned test process's native folder picker.
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
function Select-FixtureFolder([int]$DesktopId, [bool]$Cancel) {
    $root = [System.Windows.Automation.AutomationElement]::RootElement
    $owned = [System.Windows.Automation.PropertyCondition]::new(
        [System.Windows.Automation.AutomationElement]::ProcessIdProperty, $DesktopId)
    $windows = $root.FindAll([System.Windows.Automation.TreeScope]::Children, $owned)
    foreach ($dialog in $windows) {
        if ($dialog.Current.ClassName -ne '#32770' -or
            $dialog.Current.Name -ne 'Select repository folder') { continue }
        $scope = [System.Windows.Automation.TreeScope]::Descendants
        $id = [System.Windows.Automation.AutomationElement]::AutomationIdProperty
        if ($Cancel) {
            $button = $dialog.FindFirst($scope, [System.Windows.Automation.PropertyCondition]::new($id, '2'))
            if (!$button -or !$button.Current.IsEnabled) { continue }
            $button.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
            Write-Host 'Native Windows folder dialog cancellation submitted'
            return $true
        }
        $edit = $dialog.FindFirst($scope, [System.Windows.Automation.PropertyCondition]::new($id, '1001'))
        $ok = $dialog.FindFirst($scope, [System.Windows.Automation.PropertyCondition]::new($id, '1'))
        if (!$edit -or !$ok -or !$edit.Current.IsEnabled) { continue }
        Write-Host "Found native picker controls in the desktop process"
        $value = $edit.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
        $value.SetValue($env:CRS_TEST_REPO)
        if ($value.Current.Value -ne $env:CRS_TEST_REPO) { throw 'Picker input mismatch' }
        $ok.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
        Write-Host 'Native Windows folder selection submitted'
        return $true
    }
    return $false
}
