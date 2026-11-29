import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../../common/middleware/authenticate';
import { resolveTenant, requireTenant } from '../../../common/middleware/resolve-tenant';
import { requireFeature } from '../../../common/middleware/require-feature';
import { asyncHandler } from '../../../common/middleware/async-handler';
import { sendCreated, sendSuccess } from '../../../common/http/api-response';
import { FEATURES } from '../../../common/constants/features';
import { writeAudit } from '../../../common/helpers/audit.helper';
import { readPage } from '../../../common/helpers/pagination.helper';
import { idParamSchema } from '../../../common/schemas/id.schema';
import { validate } from '../../../common/middleware/validate.middleware';
import { AppError } from '../../../common/errors/app-error';
import * as service from '../services/files.service';

const uploadSchema = z.object({
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(3).max(120),
  contentBase64: z.string().min(1),
});

export const filesRouter = Router();

filesRouter.use(
  authenticate,
  resolveTenant,
  requireTenant,
  requireFeature(FEATURES.FILE_UPLOADS)
);

filesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { items, meta } = await service.listFiles(req.tenant!.id, readPage(req));
    sendSuccess(res, items, { meta });
  })
);

filesRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    if (!req.user) throw AppError.unauthorized();
    const body = uploadSchema.parse(req.body);
    const tenantId = req.tenant!.id;
    const row = await service.uploadFile({
      tenantId,
      userId: req.user.id,
      fileName: body.fileName,
      mimeType: body.mimeType,
      contentBase64: body.contentBase64,
      limit: req.tenant!.limits[FEATURES.FILE_UPLOADS],
    });
    await service.recordUpload(tenantId);
    await writeAudit(req, {
      action: 'file.upload',
      resource: 'FileObject',
      resourceId: row.id,
      tenantId,
    });
    sendCreated(res, row);
  })
);

filesRouter.get(
  '/:id/download',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const row = await service.downloadFile(req.tenant!.id, req.params.id);
    const filename = row.fileName.replace(/["\r\n]/g, '');
    res.setHeader('Content-Type', row.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(row.content);
  })
);

filesRouter.delete(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const row = await service.deleteFile(req.tenant!.id, req.params.id);
    sendSuccess(res, row);
  })
);
