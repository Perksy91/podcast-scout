$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
git status -s
git pull --ff-only
node scout.mjs
git add episodes.json
git commit -m "Refresh Podcast Scout picks"
git push
Write-Host "Updated https://perksy91.github.io/podcast-scout/"
