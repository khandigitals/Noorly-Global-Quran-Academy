export interface FirebaseAppletConfigShape {
  projectId?: string;
  appId?: string;
  apiKey?: string;
  authDomain?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  measurementId?: string;
  oAuthClientId?: string;
  recaptchaSiteKey?: string;
}

export interface MalformedConfigFieldIssue {
  field: keyof FirebaseAppletConfigShape | string;
  value: unknown;
  reason: string;
}

export interface FirebaseConfigDiagnosticReport {
  valid: boolean;
  missingRequiredFields: string[];
  malformedFields: MalformedConfigFieldIssue[];
  warnings: string[];
  resolvedDatabaseId: string;
  normalizedConfig: FirebaseAppletConfigShape;
}

const REQUIRED_CONFIG_FIELDS: Array<keyof FirebaseAppletConfigShape> = [
  'projectId',
  'appId',
  'apiKey',
  'authDomain',
  'storageBucket',
  'messagingSenderId',
];

const PLACEHOLDER_VALUES = new Set([
  'remixed-project-id',
  'remixed-database-id',
  'your_api_key',
  'your_project_id',
  'your_app_id',
  'your_database_id',
  'placeholder',
  'replace_me',
  'undefined',
  'null',
]);

const DEFAULT_DB_ALIASES = new Set(['', 'default', '(default)']);

/**
 * Diagnostic utility that validates a raw `firebase-applet-config.json` payload
 * against `FirebaseAppletConfigShape` and logs any missing or malformed fields
 * to the console for easier debugging.
 */
export function validateAndDiagnoseFirebaseAppletConfig(
  rawConfig: unknown,
  options: { silent?: boolean; logger?: Pick<Console, 'warn' | 'error' | 'info'> } = {}
): FirebaseConfigDiagnosticReport {
  const logger = options.logger || console;
  const silent = Boolean(options.silent);

  const missingRequiredFields: string[] = [];
  const malformedFields: MalformedConfigFieldIssue[] = [];
  const warnings: string[] = [];

  if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
    malformedFields.push({
      field: 'root',
      value: rawConfig,
      reason: 'Expected firebase-applet-config.json to be a non-null JSON object.',
    });

    if (!silent) {
      logger.error(
        '[FirebaseConfigDiagnostics] Invalid firebase-applet-config.json root structure:',
        malformedFields
      );
    }

    return {
      valid: false,
      missingRequiredFields: [...REQUIRED_CONFIG_FIELDS],
      malformedFields,
      warnings,
      resolvedDatabaseId: '(default)',
      normalizedConfig: {},
    };
  }

  const record = rawConfig as Record<string, unknown>;

  // 1. Check required string fields for presence and type
  for (const field of REQUIRED_CONFIG_FIELDS) {
    const rawVal = record[field];
    if (rawVal === undefined || rawVal === null) {
      missingRequiredFields.push(field);
      continue;
    }
    if (typeof rawVal !== 'string') {
      malformedFields.push({
        field,
        value: rawVal,
        reason: `Expected "${field}" to be a string, but received ${typeof rawVal}.`,
      });
      continue;
    }
    const trimmed = rawVal.trim();
    if (trimmed.length === 0) {
      missingRequiredFields.push(field);
      continue;
    }
    if (PLACEHOLDER_VALUES.has(trimmed.toLowerCase())) {
      malformedFields.push({
        field,
        value: rawVal,
        reason:FieldContainsPlaceholderReason(field, trimmed),
      });
    }
  }

  // 2. Field-specific format checks
  const projectId = typeof record.projectId === 'string' ? record.projectId.trim() : '';
  if (
    projectId &&
    !PLACEHOLDER_VALUES.has(projectId.toLowerCase()) &&
    !/^[a-z0-9][a-z0-9-]{2,62}$/i.test(projectId)
  ) {
    malformedFields.push({
      field: 'projectId',
      value: record.projectId,
      reason:
        'Must be 3-63 characters containing only letters, digits, and hyphens (e.g. "my-project-123").',
    });
  }

  const apiKey = typeof record.apiKey === 'string' ? record.apiKey.trim() : '';
  if (
    apiKey &&
    !PLACEHOLDER_VALUES.has(apiKey.toLowerCase()) &&
    (apiKey.length < 20 || /\s/.test(apiKey))
  ) {
    malformedFields.push({
      field: 'apiKey',
      value: record.apiKey,
      reason: 'Firebase Web API key appears truncated or contains whitespace.',
    });
  }

  const authDomain = typeof record.authDomain === 'string' ? record.authDomain.trim() : '';
  if (
    authDomain &&
    !PLACEHOLDER_VALUES.has(authDomain.toLowerCase()) &&
    !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(authDomain)
  ) {
    malformedFields.push({
      field: 'authDomain',
      value: record.authDomain,
      reason: 'Expected a valid domain hostname (e.g. "<project-id>.firebaseapp.com").',
    });
  }

  const appId = typeof record.appId === 'string' ? record.appId.trim() : '';
  if (
    appId &&
    !PLACEHOLDER_VALUES.has(appId.toLowerCase()) &&
    !/^\d+:\d+:(web|ios|android):[a-f0-9]+$/i.test(appId)
  ) {
    malformedFields.push({
      field: 'appId',
      value: record.appId,
      reason: 'Expected standard Firebase App ID format (e.g. "1:123456789:web:abcdef123456").',
    });
  }

  const messagingSenderId =
    typeof record.messagingSenderId === 'string' ? record.messagingSenderId.trim() : '';
  if (
    messagingSenderId &&
    !PLACEHOLDER_VALUES.has(messagingSenderId.toLowerCase()) &&
    !/^\d{4,24}$/.test(messagingSenderId)
  ) {
    malformedFields.push({
      field: 'messagingSenderId',
      value: record.messagingSenderId,
      reason: 'Expected a numeric GCP project number string (digits only).',
    });
  }

  const storageBucket = typeof record.storageBucket === 'string' ? record.storageBucket.trim() : '';
  if (
    storageBucket &&
    !PLACEHOLDER_VALUES.has(storageBucket.toLowerCase()) &&
    !/^[a-z0-9._-]+\.[a-z]{2,}$/i.test(storageBucket)
  ) {
    malformedFields.push({
      field: 'storageBucket',
      value: record.storageBucket,
      reason:
        'Expected a valid storage bucket host (e.g. "<project-id>.firebasestorage.app" or "<project-id>.appspot.com").',
    });
  }

  // 3. Validate & resolve `firestoreDatabaseId`
  let resolvedDatabaseId = '(default)';
  const rawDbId = record.firestoreDatabaseId;
  if (rawDbId !== undefined && rawDbId !== null) {
    if (typeof rawDbId !== 'string') {
      malformedFields.push({
        field: 'firestoreDatabaseId',
        value: rawDbId,
        reason: `Expected "firestoreDatabaseId" to be a string, received ${typeof rawDbId}. Falling back to "(default)".`,
      });
    } else {
      const trimmedDbId = rawDbId.trim();
      if (DEFAULT_DB_ALIASES.has(trimmedDbId.toLowerCase())) {
        resolvedDatabaseId = '(default)';
      } else if (PLACEHOLDER_VALUES.has(trimmedDbId.toLowerCase())) {
        malformedFields.push({
          field: 'firestoreDatabaseId',
          value: rawDbId,
          reason: `Contains placeholder database ID "${trimmedDbId}". Falling back to "(default)".`,
        });
        resolvedDatabaseId = '(default)';
      } else if (!/^[a-z0-9][a-z0-9-]{2,62}$/i.test(trimmedDbId)) {
        malformedFields.push({
          field: 'firestoreDatabaseId',
          value: rawDbId,
          reason:
            'Malformed Firestore database ID (must be 3-63 alphanumeric/hyphen characters or "(default)"). Falling back to "(default)".',
        });
        resolvedDatabaseId = '(default)';
      } else {
        resolvedDatabaseId = trimmedDbId;
      }
    }
  }

  // 4. Validate optional string fields if present
  const optionalStringFields: Array<keyof FirebaseAppletConfigShape> = [
    'measurementId',
    'oAuthClientId',
    'recaptchaSiteKey',
  ];
  for (const optField of optionalStringFields) {
    const val = record[optField];
    if (val !== undefined && val !== null && typeof val !== 'string') {
      malformedFields.push({
        field: optField,
        value: val,
        reason: `Optional field "${optField}" must be a string when provided.`,
      });
    }
  }

  const normalizedConfig: FirebaseAppletConfigShape = {
    projectId,
    appId,
    apiKey,
    authDomain,
    storageBucket,
    messagingSenderId,
    firestoreDatabaseId: resolvedDatabaseId,
    measurementId: typeof record.measurementId === 'string' ? record.measurementId.trim() : '',
    oAuthClientId: typeof record.oAuthClientId === 'string' ? record.oAuthClientId.trim() : '',
    recaptchaSiteKey:
      typeof record.recaptchaSiteKey === 'string' ? record.recaptchaSiteKey.trim() : '',
  };

  const valid = missingRequiredFields.length === 0 && malformedFields.length === 0;

  if (!silent && !valid) {
    if (missingRequiredFields.length > 0) {
      logger.warn(
        `[FirebaseConfigDiagnostics] Missing required fields in firebase-applet-config.json: ${missingRequiredFields.join(', ')}`
      );
    }
    if (malformedFields.length > 0) {
      for (const issue of malformedFields) {
        logger.warn(
          `[FirebaseConfigDiagnostics] Malformed field "${issue.field}" (${JSON.stringify(issue.value)}): ${issue.reason}`
        );
      }
    }
  }

  return {
    valid,
    missingRequiredFields,
    malformedFields,
    warnings,
    resolvedDatabaseId,
    normalizedConfig,
  };
}

function FieldContainsPlaceholderReason(field: string, value: string): string {
  return `Field "${field}" contains unconfigured placeholder value "${value}".`;
}
