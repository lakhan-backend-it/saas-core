import type { Request, Response } from 'express';
import { sendCreated, sendSuccess } from '../../../common/http/api-response';
import { writeAudit } from '../../../common/helpers/audit.helper';
import { readPage } from '../../../common/helpers/pagination.helper';
import * as service from '../services/features.service';

export async function list(req: Request, res: Response) {
  const { items, meta } = await service.listFeatures(readPage(req));
  sendSuccess(res, items, { meta });
}

export async function create(req: Request, res: Response) {
  const feature = await service.createFeature(req.body);
  await writeAudit(req, { action: 'feature.create', resource: 'Feature', resourceId: feature.id });
  sendCreated(res, feature);
}

export async function update(req: Request, res: Response) {
  const feature = await service.updateFeature(req.params.id, req.body);
  await writeAudit(req, { action: 'feature.update', resource: 'Feature', resourceId: feature.id });
  sendSuccess(res, feature);
}
