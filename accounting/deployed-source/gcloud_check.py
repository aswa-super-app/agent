import subprocess, os

gcloud = r'C:\Users\USER\AppData\Local\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd'
outfile = os.path.join(os.path.dirname(__file__), 'debug-output.txt')

results = []

# Auth check
try:
    r = subprocess.run([gcloud, 'auth', 'list', '--format=value(account,status)'], 
                       capture_output=True, text=True, timeout=15)
    results.append(f'=== AUTH ===\nstdout: {r.stdout}\nstderr: {r.stderr}\n')
except Exception as e:
    results.append(f'=== AUTH ERROR ===\n{e}\n')

# Image URI
try:
    r = subprocess.run([gcloud, 'run', 'revisions', 'describe', 'aswa-accounting-00047-gl4',
                        '--region=asia-southeast1', '--project=aswa-super-app', 
                        '--format=value(image)'],
                       capture_output=True, text=True, timeout=15)
    results.append(f'=== IMAGE ===\nstdout: {r.stdout}\nstderr: {r.stderr}\n')
except Exception as e:
    results.append(f'=== IMAGE ERROR ===\n{e}\n')

with open(outfile, 'w') as f:
    f.write('\n'.join(results))

print(f'Written to {outfile}')
