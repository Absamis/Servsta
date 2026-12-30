Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
electronExe = dir & "\node_modules\electron\dist\electron.exe"
shell.CurrentDirectory = dir
If fso.FileExists(electronExe) Then
  shell.Run """" & electronExe & """ .", 0, False
Else
  shell.Run """" & dir & "\node_modules\.bin\electron.cmd"" .", 0, False
End If