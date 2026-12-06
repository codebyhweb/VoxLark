import type { InstalledModel, ModelInstallStatus, ModelType } from '../types';
import { db } from './client';

interface ModelRow {
  model_uuid: string;
  model_id: string;
  model_name: string;
  model_type: string;
  model_version: string;
  model_path: string;
  model_size: number;
  installed_at: string;
  status: string;
}

function map(row: ModelRow): InstalledModel {
  return {
    modelUuid: row.model_uuid,
    modelId: row.model_id,
    modelName: row.model_name,
    modelType: row.model_type as ModelType,
    modelVersion: row.model_version,
    modelPath: row.model_path,
    modelSize: Number(row.model_size),
    installedAt: row.installed_at,
    status: row.status as ModelInstallStatus,
  };
}

export async function listModels(): Promise<InstalledModel[]> {
  const rows = await db.query<ModelRow>(
    'SELECT * FROM installed_models ORDER BY installed_at DESC',
  );
  return rows.map(map);
}

export async function getModel(modelId: string): Promise<InstalledModel | null> {
  const rows = await db.query<ModelRow>(
    'SELECT * FROM installed_models WHERE model_id = ? LIMIT 1',
    [modelId],
  );
  const row = rows[0];
  return row ? map(row) : null;
}

export async function upsertModel(model: InstalledModel): Promise<void> {
  await db.execute(
    `INSERT INTO installed_models
       (model_uuid, model_id, model_name, model_type, model_version, model_path,
        model_size, installed_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(model_id) DO UPDATE SET
       model_name = excluded.model_name,
       model_type = excluded.model_type,
       model_version = excluded.model_version,
       model_path = excluded.model_path,
       model_size = excluded.model_size,
       installed_at = excluded.installed_at,
       status = excluded.status`,
    [
      model.modelUuid,
      model.modelId,
      model.modelName,
      model.modelType,
      model.modelVersion,
      model.modelPath,
      model.modelSize,
      model.installedAt,
      model.status,
    ],
  );
}

export async function updateModelStatus(
  modelId: string,
  status: ModelInstallStatus,
): Promise<void> {
  await db.execute('UPDATE installed_models SET status = ? WHERE model_id = ?', [
    status,
    modelId,
  ]);
}

export async function deleteModelRecord(modelId: string): Promise<void> {
  await db.execute('DELETE FROM installed_models WHERE model_id = ?', [modelId]);
}
