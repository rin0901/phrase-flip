param([int]$Port = 8123)

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$mime = @{
    ".html" = "text/html; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".png"  = "image/png"
    ".ico"  = "image/x-icon"
}

$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Any, $Port)
$listener.Start()
Write-Host "Serving $root on port $Port (all network interfaces)"

while ($true) {
    try {
        $client = $listener.AcceptTcpClient()
    } catch {
        continue
    }
    $runspace = [runspacefactory]::CreateRunspace()
    $runspace.Open()
    $ps = [powershell]::Create()
    $ps.Runspace = $runspace
    [void]$ps.AddScript({
        param($client, $root, $mime)
        try {
            $stream = $client.GetStream()
            $stream.ReadTimeout = 5000
            $stream.WriteTimeout = 5000
            $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII)

            $requestLine = $reader.ReadLine()
            if (-not [string]::IsNullOrEmpty($requestLine)) {
                while (-not [string]::IsNullOrEmpty($reader.ReadLine())) {}

                $relPath = "index.html"
                if ($requestLine -match '^(GET|HEAD)\s+(\S+)\s+HTTP') {
                    $urlPath = $matches[2].Split('?')[0]
                    $decoded = [System.Uri]::UnescapeDataString($urlPath).TrimStart("/")
                    if (-not [string]::IsNullOrEmpty($decoded)) { $relPath = $decoded }
                }

                $filePath = Join-Path $root $relPath
                $fullFile = [System.IO.Path]::GetFullPath($filePath)
                $fullRoot = [System.IO.Path]::GetFullPath($root)

                if ($fullFile.StartsWith($fullRoot) -and (Test-Path $fullFile -PathType Leaf)) {
                    $ext = [System.IO.Path]::GetExtension($fullFile)
                    $contentType = $mime[$ext]
                    if (-not $contentType) { $contentType = "application/octet-stream" }
                    $bytes = [System.IO.File]::ReadAllBytes($fullFile)
                    $header = "HTTP/1.1 200 OK`r`nContent-Type: $contentType`r`nContent-Length: $($bytes.Length)`r`nConnection: close`r`n`r`n"
                    $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($header)
                    $stream.Write($headerBytes, 0, $headerBytes.Length)
                    $stream.Write($bytes, 0, $bytes.Length)
                } else {
                    $msg = [System.Text.Encoding]::UTF8.GetBytes("Not Found")
                    $header = "HTTP/1.1 404 Not Found`r`nContent-Type: text/plain`r`nContent-Length: $($msg.Length)`r`nConnection: close`r`n`r`n"
                    $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($header)
                    $stream.Write($headerBytes, 0, $headerBytes.Length)
                    $stream.Write($msg, 0, $msg.Length)
                }
                $stream.Flush()
            }
        } catch {
        } finally {
            $client.Close()
        }
    })
    [void]$ps.AddArgument($client)
    [void]$ps.AddArgument($root)
    [void]$ps.AddArgument($mime)
    [void]$ps.BeginInvoke()
}
