<?php
/* docs.php → the docs edits made in admin.php (banner, chapter notes, text fixes), read by /docs. */
declare(strict_types=1);
require __DIR__ . '/lib.php';

header('Access-Control-Allow-Origin: *');
$d = docs_settings();
$body = json_encode(['banner' => $d['banner'], 'notes' => (object) $d['notes'], 'fixes' => $d['fixes'], 'edits' => $d['edits']], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
$etag = '"' . substr(sha1($body), 0, 16) . '"';
header('Cache-Control: public, max-age=120');
header("ETag: $etag");
if (trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) { http_response_code(304); exit; }
header('Content-Type: application/json; charset=utf-8');
echo $body;
