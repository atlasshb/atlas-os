<?php
// AtlasOS enrollment endpoint.
// Validates a shared out-of-band token, appends the device record to the
// operator registry, and stores the SSH public key for provisioning.
header('Content-Type: application/json');

$tokenFile = '/srv/atlas/secrets/atlas-enroll-token.txt';
$registry  = __DIR__ . '/enroll-registry.json';
$pubkeyDir = '/srv/atlas/secrets/atlas-enroll-pubkeys';

$token    = isset($_SERVER['HTTP_X_ATLAS_TOKEN']) ? $_SERVER['HTTP_X_ATLAS_TOKEN'] : '';
$expected = is_file($tokenFile) ? trim(file_get_contents($tokenFile)) : '';
if ($expected === '' || !hash_equals($expected, $token)) {
  http_response_code(403);
  echo json_encode(['error' => 'bad token']);
  exit;
}

$body = json_decode(file_get_contents('php://input'), true);
if (!$body || empty($body['email'])) {
  http_response_code(400);
  echo json_encode(['error' => 'bad body']);
  exit;
}

$keep = ['email','tag','host','os','pubkey','fingerprint','mac','tailscale_ip','apps'];
$rec  = ['ts' => gmdate('c'), 'role' => 'tenant'];
foreach ($keep as $k) { if (isset($body[$k])) { $rec[$k] = $body[$k]; } }
if (isset($body['steps'])) { $rec['steps'] = $body['steps']; }

if (!empty($rec['pubkey']) && !empty($rec['fingerprint'])) {
  if (!is_dir($pubkeyDir)) { @mkdir($pubkeyDir, 0700, true); }
  $safe = preg_replace('/[^a-z0-9@._-]/i', '_', $rec['email']);
  file_put_contents("$pubkeyDir/$safe.pub", $rec['pubkey'] . "\n", LOCK_EX);
}

$reg = is_file($registry) ? (json_decode(file_get_contents($registry), true) ?: []) : [];
$reg[$rec['email']] = $rec;
file_put_contents($registry, json_encode($reg, JSON_PRETTY_PRINT), LOCK_EX);

echo json_encode(['ok' => true, 'registered' => $rec['email']]);
