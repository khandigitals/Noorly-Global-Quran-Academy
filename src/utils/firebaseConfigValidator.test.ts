import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAndDiagnoseFirebaseAppletConfig } from './firebaseConfigValidator';

test('validateAndDiagnoseFirebaseAppletConfig passes a valid provisioned firebase-applet-config.json', () => {
  const report = validateAndDiagnoseFirebaseAppletConfig(
    {
      projectId: 'angular-wall-r2w8r',
      appId: '1:138373769349:web:53f8b21b262ea4a6ca61ec',
      apiKey: 'AIzaSyAlZ1-h09sWb6o1InHPXPfJyXgYw7cptVo',
      authDomain: 'angular-wall-r2w8r.firebaseapp.com',
      firestoreDatabaseId: 'ai-studio-remixnoorlygloba-a36795f2-974a-46ae-bf76-ca1e6e438c41',
      storageBucket: 'angular-wall-r2w8r.firebasestorage.app',
      messagingSenderId: '138373769349',
      measurementId: '',
      oAuthClientId: '138373769349-2mpk7c1r53jj9er1d7jpunkot3m5q9u4.apps.googleusercontent.com',
      recaptchaSiteKey: '',
    },
    { silent: true }
  );

  assert.equal(report.valid, true);
  assert.deepEqual(report.missingRequiredFields, []);
  assert.deepEqual(report.malformedFields, []);
  assert.equal(
    report.resolvedDatabaseId,
    'ai-studio-remixnoorlygloba-a36795f2-974a-46ae-bf76-ca1e6e438c41'
  );
});

test('validateAndDiagnoseFirebaseAppletConfig detects missing required fields and logs warnings', () => {
  const loggedWarnings: string[] = [];
  const mockLogger = {
    warn: (...args: unknown[]) => loggedWarnings.push(args.map(String).join(' ')),
    error: (...args: unknown[]) => loggedWarnings.push(args.map(String).join(' ')),
    info: () => {},
  };

  const report = validateAndDiagnoseFirebaseAppletConfig(
    {
      projectId: 'angular-wall-r2w8r',
      apiKey: '',
    },
    { silent: false, logger: mockLogger }
  );

  assert.equal(report.valid, false);
  assert.ok(report.missingRequiredFields.includes('apiKey'));
  assert.ok(report.missingRequiredFields.includes('appId'));
  assert.ok(report.missingRequiredFields.includes('authDomain'));
  assert.ok(loggedWarnings.some((msg) => msg.includes('Missing required fields')));
});

test('validateAndDiagnoseFirebaseAppletConfig detects malformed fields and placeholder firestoreDatabaseId', () => {
  const loggedWarnings: string[] = [];
  const mockLogger = {
    warn: (...args: unknown[]) => loggedWarnings.push(args.map(String).join(' ')),
    error: (...args: unknown[]) => loggedWarnings.push(args.map(String).join(' ')),
    info: () => {},
  };

  const report = validateAndDiagnoseFirebaseAppletConfig(
    {
      projectId: 'remixed-project-id',
      appId: 'invalid-app-id',
      apiKey: 'short',
      authDomain: 'not_a_domain',
      firestoreDatabaseId: 'remixed-database-id',
      storageBucket: 'bad bucket',
      messagingSenderId: 'abc-not-digits',
    },
    { silent: false, logger: mockLogger }
  );

  assert.equal(report.valid, false);
  assert.equal(report.resolvedDatabaseId, '(default)');
  assert.ok(report.malformedFields.some((f) => f.field === 'projectId'));
  assert.ok(report.malformedFields.some((f) => f.field === 'appId'));
  assert.ok(report.malformedFields.some((f) => f.field === 'apiKey'));
  assert.ok(report.malformedFields.some((f) => f.field === 'firestoreDatabaseId'));
  assert.ok(loggedWarnings.some((msg) => msg.includes('Malformed field "firestoreDatabaseId"')));
});
