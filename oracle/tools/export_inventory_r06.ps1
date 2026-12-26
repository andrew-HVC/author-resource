# Windows PowerShell 5.1 or PowerShell 7. Read-only inventory for Oracle 0.3.
& {
    $ErrorActionPreference = 'Stop'
    $storeId = (Read-Host 'Vector store ID (vs_...)').Trim()
    if ($storeId -cnotmatch '^vs_[A-Za-z0-9]+$') { throw 'Invalid vector store ID' }
    $path = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Oracle_inventory_20261226.json'
    $key = Read-Host 'OpenAI project API key (hidden)' -AsSecureString
    $headers = @{}
    try {
        $headers.Authorization = 'Bearer ' + ([System.Net.NetworkCredential]::new('', $key)).Password.Trim()
        function Get-OracleInventoryData([string]$endpoint) {
            $res = Invoke-WebRequest -UseBasicParsing -Method Get -Uri ('https://api.openai.com/v1/' + $endpoint) -Headers $headers -MaximumRedirection 0 -TimeoutSec 60
            $buf = [System.IO.MemoryStream]::new()
            try {
                $res.RawContentStream.Position = 0
                $res.RawContentStream.CopyTo($buf)
                return ([Text.Encoding]::UTF8.GetString($buf.ToArray()) | ConvertFrom-Json)
            } finally { $buf.Dispose() }
        }
        $base = "vector_stores/$storeId"
        $store = Get-OracleInventoryData $base
        if ($store.name -cne 'oracle-v03-corpus-20261226' -or $store.id -cne $storeId) { throw 'Wrong store. Expected oracle-v03-corpus-20261226' }
        $store.file_counts | Format-List
        if ($store.file_counts.in_progress -gt 0) { throw 'Still indexing. Wait and run again.' }
        $items = @()
        $seen = @{}
        $next = "$base/files?limit=100"
        do {
            $page = Get-OracleInventoryData $next
            foreach ($entry in $page.data) {
                $id = $entry.id
                if ($id -cnotmatch '^file-[a-zA-Z0-9_-]+$' -or $seen.ContainsKey($id)) { throw 'Invalid or repeated ID' }
                $seen[$id] = $true
                Write-Progress -Activity 'Checking Oracle files' -Status "$($seen.Count) / $($store.file_counts.total)"
                $meta = Get-OracleInventoryData "files/$id"
                if ($meta.id -cne $id -or !$meta.filename) { throw 'File metadata missing' }
                $items += [ordered]@{ file_id=$id; filename=$meta.filename; bytes=$meta.bytes; status=$entry.status }
            }
            if ($page.has_more) {
                if (!$page.data.Count -or $page.last_id -cne $id) { throw 'Invalid page cursor' }
                $next = "$base/files?limit=100&after=$id"
            }
        } while ($page.has_more)
        Write-Progress -Activity 'Checking Oracle files' -Completed
        $report = [ordered]@{vector_store_id=$storeId; store_status=$store.status; actual_count=$items.Count; file_counts=$store.file_counts; files=$items}
        if (Test-Path -LiteralPath $path) { $path = $path.Replace('.json', ('-' + [guid]::NewGuid().ToString('N') + '.json')) }
        [IO.File]::WriteAllText($path, ($report | ConvertTo-Json -Depth 6), [Text.UTF8Encoding]::new($false))
        Write-Host "Saved $($items.Count) entries: $path"
        if ($items.Count -ne 106 -or $store.file_counts.completed -ne 106 -or $store.status -ne 'completed') { Write-Warning 'Check the inventory before any switch.' }
    } finally {
        $headers.Clear()
        $key.Dispose()
    }
}
