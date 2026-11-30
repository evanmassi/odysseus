import { ReferenceListApplicationService } from '@application/services/ReferenceListApplicationService';
import type { RepositoryFactory } from '@infrastructure/di/RepositoryFactory';
import { ReferenceListLoadJob } from '@infrastructure/jobs/ReferenceListLoadJob';
import { ReferenceListController } from '@presentation/controllers/ReferenceListController';

export class ReferenceListModule {
  private referenceListController?: ReferenceListController;
  private referenceListLoadJob?: ReferenceListLoadJob;

  constructor(private repositoryFactory: RepositoryFactory) {}

  getReferenceListController(): ReferenceListController {
    if (!this.referenceListController) {
      this.referenceListController = new ReferenceListController({
        referenceListApplicationService: new ReferenceListApplicationService(
          this.repositoryFactory.getReferenceListRepository()
        ),
      });
    }
    return this.referenceListController;
  }

  getReferenceListLoadJob(): ReferenceListLoadJob {
    if (!this.referenceListLoadJob) {
      this.referenceListLoadJob = new ReferenceListLoadJob(
        this.repositoryFactory.getReferenceListRepository()
      );
    }
    return this.referenceListLoadJob;
  }
}
