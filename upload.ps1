# KIDAPro Auto-Upload Script
# This script automates the git add, commit, and push process.

$message = Read-Host "Enter commit message (e.g., Update Cart Logic)"
if (-not $message) { $message = "Manual Update from Script" }

git add .
git commit -m "$message"
git push

Write-Host "`nSuccessfully uploaded to GitHub! ✅" -ForegroundColor Green
Read-Host "Press Enter to close this window..."