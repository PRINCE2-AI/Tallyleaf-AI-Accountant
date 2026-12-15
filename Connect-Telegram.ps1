$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName Microsoft.VisualBasic
Add-Type -AssemblyName System.Windows.Forms
$vault = Join-Path $env:LOCALAPPDATA 'Tallyleaf'
$null = New-Item -ItemType Directory -Path $vault -Force
$form = New-Object Windows.Forms.Form
$form.Text = 'Tallyleaf | Connect Telegram'
$form.ClientSize = New-Object Drawing.Size(476,224)
$form.StartPosition = 'CenterScreen'
$form.Font = New-Object Drawing.Font('Segoe UI',10)
$form.TopMost = $true
$msg = New-Object Windows.Forms.Label
$msg.SetBounds(20,16,438,89)
$msg.Text = "Use a NEW bot for this demo. In Telegram, open @BotFather, send /newbot, then choose a name and username ending in bot. Paste its token below. Only your Windows account can decrypt the saved token."
$field = New-Object Windows.Forms.TextBox
$field.SetBounds(20,105,433,30)
$field.UseSystemPasswordChar = $true
$btn = New-Object Windows.Forms.Button
$btn.SetBounds(280,159,173,39)
$btn.Text = 'Save token'
$btn.Add_Click({
    if ($field.Text.Trim() -notmatch '^\d{5,15}:[a-zA-Z0-9_-]{25,80}$') {
        $msg.Text = 'Check the token and try again. Copy the full token from BotFather.'
        return
    }
    $secret = ConvertTo-SecureString $field.Text.Trim() -AsPlainText -Force
    ConvertFrom-SecureString $secret | Set-Content -LiteralPath (Join-Path $vault 'bot.secure') -Encoding ascii
    $field.Clear()
    $form.Close()
})
$form.Controls.AddRange(@($msg,$field,$btn))
$form.AcceptButton = $btn
$null = $form.ShowDialog()
