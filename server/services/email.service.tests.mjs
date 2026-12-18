import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPasswordResetEmail, buildVolunteerEmail, escapeHtml } from './email.service.mjs';

test('password reset email escapes runner id and URL in HTML and keeps text readable', () => {
  const resetUrl = 'https://example.test/5k-verde/reset-password?token=abc123&x="><script>';
  const msg = buildPasswordResetEmail({ runnerId: '<img src=x onerror=alert(1)>', resetUrl });
  assert.ok(msg.html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!msg.html.includes('<img'));
  assert.ok(msg.html.includes('https://example.test/5k-verde/reset-password?token=abc123&amp;x=&quot;&gt;&lt;script&gt;'));
  assert.ok(msg.text.includes('<img src=x onerror=alert(1)>'));
  assert.ok(msg.text.includes(resetUrl));
  assert.equal(escapeHtml(`"'&<>`), '&quot;&#39;&amp;&lt;&gt;');
});

test('volunteer email escapes name, email and multiline message', () => {
  const msg = buildVolunteerEmail({
    name: '<b>Ana</b>',
    email: 'ana@example.test<script>',
    message: 'Hola\n<script>alert(1)</script>',
  });
  assert.ok(!msg.html.includes('<b>Ana</b>'));
  assert.ok(!msg.html.includes('<script>'));
  assert.ok(msg.html.includes('Hola<br>&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(msg.text.includes('Nombre: <b>Ana</b>'));
  assert.ok(msg.text.includes('Hola\n<script>alert(1)</script>'));
  assert.equal(msg.subject, 'Nuevo voluntario 5K La Vuelta Verde');
});
