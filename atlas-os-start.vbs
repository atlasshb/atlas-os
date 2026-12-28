Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "C:\Users\Gebruiker\atlas-electron"
WshShell.Run "cmd /c npx electron .", 0, False
