import type { ReferenceListApplicationService } from '@application/services/ReferenceListApplicationService';
import { BaseController } from '@presentation/controllers/BaseController';
import { handleControllerError } from '@presentation/utils/errorHandler';
import { ResponseBuilder } from '@presentation/utils/responseBuilder';

import type { Request, Response } from 'express';

export interface ReferenceListControllerDeps {
  referenceListApplicationService: ReferenceListApplicationService;
}

export class ReferenceListController extends BaseController {
  constructor(private deps: ReferenceListControllerDeps) {
    super();
  }

  async lookup(req: Request, res: Response): Promise<void> {
    try {
      const matches = await this.deps.referenceListApplicationService.lookup(req.body.keys);
      res.json(ResponseBuilder.success({ matches }));
    } catch (error) {
      handleControllerError(error, res, 'Failed to look up reference lists', req.requestId);
    }
  }
}
