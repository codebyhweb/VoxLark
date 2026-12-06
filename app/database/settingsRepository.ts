import { db } from './client';

export async function getSetting(key: string): Promise<string | null> {
  const rows = await db.query<{ setting_value: string }>(
    'SELECT setting_value FROM app_settings WHERE setting_key = ? LIMIT 1',
    [key],
  );
  return rows[0]?.setting_value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await db.execute(
    `INSERT INTO app_settings (setting_key, setting_value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(setting_key) DO UPDATE SET
       setting_value = excluded.setting_value,
       updated_at = excluded.updated_at`,
    [key, value, new Date().toISOString()],
  );
}

export async function getAllSettings(): Promise<Record<string, string>> {
  const rows = await db.query<{ setting_key: string; setting_value: string }>(
    'SELECT setting_key, setting_value FROM app_settings',
  );
  const map: Record<string, string> = {};
  for (const row of rows) map[row.setting_key] = row.setting_value;
  return map;
}
