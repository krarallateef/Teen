# 1. Clear Screen
Clear-Host
Write-Host "--- [1/5] Running Snyk Security Scan... ---" -ForegroundColor Cyan

# 2. Run Snyk Test
npx snyk test

if ($LASTEXITCODE -ne 0) {
    Write-Host "--- [!] STOP: Security vulnerabilities found! Push canceled. ---" -ForegroundColor Red
    Read-Host "Press Enter to exit and fix issues..."
    exit
}

Write-Host "--- [2/5] Code is Secure! Preparing for Git... ---" -ForegroundColor Green

# 3. Git Add
git add .

# 4. Get Commit Message
$commitMsg = Read-Host "Enter Commit Message (e.g., Update Kida Shop)"
if ([string]::IsNullOrWhiteSpace($commitMsg)) { $commitMsg = "Automatic Secure Update" }

# 5. Git Commit and Push
Write-Host "--- [3/5] Committing changes... ---" -ForegroundColor Yellow
git commit -m "$commitMsg"

Write-Host "--- [4/5] Pushing to GitHub... ---" -ForegroundColor Yellow
git push

Write-Host "--- [5/5] SUCCESS! Kida Shop is Secure & Live. ---" -ForegroundColor Green

# Pause at the end
Read-Host "--- Done! Press Enter to close this terminal... ---"