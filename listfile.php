<?php

$allowedFiles = ['icons.png', 'logo.png'];

$file = $_GET['file'] ?? '';

if (!in_array($file, $allowedFiles, true)) {
    http_response_code(403);
    exit('Forbidden');
}

$path = __DIR__ . '/files/' . $file;

if (!is_file($path) || !is_readable($path)) {
    http_response_code(404);
    exit('Image not found');
}

header('Content-Type: image/png');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: public, max-age=3600');

readfile($path);
exit;