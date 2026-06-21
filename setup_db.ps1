Write-Host "🛑 Stopping any running Node/Wrangler processes..."
Stop-Process -Name "node" -ErrorAction SilentlyContinue

Write-Host "🧹 Cleaning up local database..."
if (Test-Path ".wrangler\state\v3\d1") {
    Remove-Item -Path ".wrangler\state\v3\d1" -Recurse -Force
    Write-Host "✅ Database cache cleared."
}

Write-Host "🚀 Initializing database..."
cmd /c "npx wrangler d1 execute DB --local --file=./init.sql"

if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Database setup complete!" -ForegroundColor Green
    Write-Host "👉 You can now run: npx wrangler dev" -ForegroundColor Cyan
} else {
    Write-Host "❌ Database setup failed." -ForegroundColor Red
}