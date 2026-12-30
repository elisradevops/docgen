# Read-only production inventory for the migration plan.
# Prints tool versions and yes/no answers only: no host names, user names, paths or tokens.
# Run it on a build agent (as a pipeline script step) and on any machine that has kubectl access.
# Works in Windows PowerShell 5.1 and PowerShell 7, and changes nothing.
$ErrorActionPreference = 'SilentlyContinue'

"== Machine"
"PowerShell: $($PSVersionTable.PSVersion)"
"OS: $([Environment]::OSVersion.Platform) $([Environment]::OSVersion.Version)"
"Free disk GB: $([math]::Round((Get-Item .).PSDrive.Free / 1GB))"
"Proxy variable set: $([bool]($env:HTTPS_PROXY -or $env:https_proxy))"

"== Tools"
foreach ($tool in 'git', 'node', 'npm', 'dotnet', 'python', 'python3', 'docker', 'podman', 'buildah', 'kubectl', 'helm', 'jf', 'trivy') {
  if (-not (Get-Command $tool)) { "${tool}: missing"; continue }
  $toolArgs = @('--version')
  if ($tool -eq 'kubectl') { $toolArgs = @('version', '--client') }
  if ($tool -eq 'helm') { $toolArgs = @('version', '--short') }
  # Characters that could form a path or address are removed from the version line.
  "${tool}: " + ((& $tool @toolArgs 2>$null | Select-Object -First 1) -replace '[^\w\.\-\+ ,:]', '')
}

"== Container engine"
foreach ($engine in 'docker', 'podman') {
  if (Get-Command $engine) {
    & $engine info *> $null
    "$engine usable: $($LASTEXITCODE -eq 0)"
  }
}
if (Get-Command docker) { "docker server: $(& docker version --format '{{.Server.Os}}/{{.Server.Arch}}' 2>$null)" }

"== Package sources"
if (Get-Command npm) { "npm uses a private registry: $((& npm config get registry) -notmatch 'registry\.npmjs\.org')" }
if (Get-Command pip) { "pip uses a private index: $([bool](& pip config list 2>$null | Select-String 'index-url'))" }
if (Get-Command dotnet) { "NuGet uses only nuget.org: $(-not (& dotnet nuget list source 2>$null | Select-String '^\s+https?://' | Where-Object { $_ -notmatch 'api\.nuget\.org' }))" }

"== Running images (name and tag only, registry removed)"
if (Get-Command kubectl) {
  $images = & kubectl get pods --all-namespaces -o "jsonpath={range .items[*]}{range .spec.containers[*]}{.image}{'\n'}{end}{end}" 2>$null
  if ($images) {
    $images |
      ForEach-Object { ($_ -split '/')[-1] } |
      Where-Object { $_ -match 'docgen|dg-|req2ado|vcrm|hierarchy|mongo|minio|postgres|valkey|chroma|json-to-word|content-control|api-gate|download-manager' } |
      Sort-Object -Unique
  }
  else { "no access to the cluster from this machine" }
}
else { "kubectl missing: run this part where kubectl works" }
