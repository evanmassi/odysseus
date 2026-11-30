import type { AuthMiddleware } from '@application/contracts/AuthMiddleware';
import type { ReferenceListController } from '@presentation/controllers/ReferenceListController';
import { validateBody } from '@presentation/middleware/requestValidation';
import type { RouteModule } from '@presentation/routes/RouteModule';
import { ReferenceLookupHttpSchema } from '@presentation/validation/httpValidationSchemas';

import type { Router, RequestHandler } from 'express';

export class ReferenceListRouteModule implements RouteModule {
  constructor(
    private referenceListController: ReferenceListController,
    private authMiddleware: AuthMiddleware
  ) {}

  getBasePath(): string {
    return '/api/reference-lists';
  }

  getMiddleware(): RequestHandler[] {
    return [this.authMiddleware.authenticate.bind(this.authMiddleware)];
  }

  configure(router: Router): void {
    router.post(
      '/lookup',
      validateBody(ReferenceLookupHttpSchema),
      this.referenceListController.lookup.bind(this.referenceListController)
    );
  }
}
