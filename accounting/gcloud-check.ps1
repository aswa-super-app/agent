$gcloudCmd = "C:\Users\USER\AppData\Local\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd"
$outFile = "C:\Users\USER\OneDrive\Desktop\aswa.agent\accounting\gcloud-result.txt"

# Get auth status
"=== AUTH STATUS ===" | Out-File $outFile
& $gcloudCmd auth list --format="value(account,status)" 2>&1 | Out-File $outFile -Append

# Get image URI
"`n=== IMAGE URI ===" | Out-File $outFile -Append
& $gcloudCmd run revisions describe aswa-accounting-00047-gl4 --region=asia-southeast1 --project=aswa-super-app --format="value(image)" 2>&1 | Out-File $outFile -Append

"`n=== DONE ===" | Out-File $outFile -Append
Write-Host "Script complete. Check $outFile"
