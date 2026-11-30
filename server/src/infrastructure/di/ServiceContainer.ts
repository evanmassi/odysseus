/**
 * Service Container
 *
 * Thin compositor that creates shared services and delegates to domain-specific DI modules.
 */

import type { AuthMiddleware } from '@application/contracts/AuthMiddleware';
import type { ConfigurationService } from '@application/contracts/ConfigurationService';
import type { PasswordService } from '@application/contracts/PasswordService';
import type { SessionService } from '@application/contracts/SessionService';
import type { AuditEventHandler } from '@application/event-handlers/AuditEventHandler';
import type { SocketEventHandler } from '@application/event-handlers/SocketEventHandler';
import { AccessControlService } from '@domain/services/AccessControlService';
import type { EmailService } from '@domain/services/EmailService';
import { TubePositionService } from '@domain/services/TubePositionService';
import { ValidationService } from '@domain/services/ValidationService';
import { AttributeModule } from '@infrastructure/di/modules/AttributeModule';
import { AuditModule } from '@infrastructure/di/modules/AuditModule';
import { AuthModule } from '@infrastructure/di/modules/AuthModule';
import { BarcodeModule } from '@infrastructure/di/modules/BarcodeModule';
import { CustomUnitModule } from '@infrastructure/di/modules/CustomUnitModule';
import { DonorModule } from '@infrastructure/di/modules/DonorModule';
import { EquipmentModule } from '@infrastructure/di/modules/EquipmentModule';
import { EventModule } from '@infrastructure/di/modules/EventModule';
import { LabLocationModule } from '@infrastructure/di/modules/LabLocationModule';
import { LabModule } from '@infrastructure/di/modules/LabModule';
import { ReagentModule } from '@infrastructure/di/modules/ReagentModule';
import { ReferenceListModule } from '@infrastructure/di/modules/ReferenceListModule';
import { StorageModule } from '@infrastructure/di/modules/StorageModule';
import { SupplyModule } from '@infrastructure/di/modules/SupplyModule';
import { TubeModule } from '@infrastructure/di/modules/TubeModule';
import { UserModule } from '@infrastructure/di/modules/UserModule';
import type { RepositoryFactory } from '@infrastructure/di/RepositoryFactory';
import type { SharedServices } from '@infrastructure/di/SharedServices';
import { InMemoryEventBus } from '@infrastructure/events/InMemoryEventBus';
import type { AuditArchivalJob } from '@infrastructure/jobs/AuditArchivalJob';
import type { ReferenceListLoadJob } from '@infrastructure/jobs/ReferenceListLoadJob';
import { BcryptPasswordService } from '@infrastructure/services/BcryptPasswordService';
import { ConsoleEmailService } from '@infrastructure/services/ConsoleEmailService';
import { JwtSessionService } from '@infrastructure/services/JwtSessionService';
import type { AdminConfigController } from '@presentation/controllers/admin/AdminConfigController';
import type { AdminUserController } from '@presentation/controllers/admin/AdminUserController';
import type { AttributeController } from '@presentation/controllers/AttributeController';
import type { AuditController } from '@presentation/controllers/AuditController';
import type { AuthController } from '@presentation/controllers/auth/AuthController';
import type { PublicAuthController } from '@presentation/controllers/auth/PublicAuthController';
import type { BarcodeController } from '@presentation/controllers/BarcodeController';
import type { CustomUnitController } from '@presentation/controllers/CustomUnitController';
import { DemoController } from '@presentation/controllers/DemoController';
import type { DonorController } from '@presentation/controllers/DonorController';
import type { EquipmentController } from '@presentation/controllers/EquipmentController';
import type { ExportController } from '@presentation/controllers/ExportController';
import type { InviteCodeController } from '@presentation/controllers/InviteCodeController';
import type { LabController } from '@presentation/controllers/LabController';
import type { LabLocationController } from '@presentation/controllers/LabLocationController';
import type { LookupValueController } from '@presentation/controllers/LookupValueController';
import type { PersonController } from '@presentation/controllers/PersonController';
import type { ReagentController } from '@presentation/controllers/ReagentController';
import type { ReferenceListController } from '@presentation/controllers/ReferenceListController';
import type { ResearcherController } from '@presentation/controllers/ResearcherController';
import type { SearchController } from '@presentation/controllers/SearchController';
import type { StorageController } from '@presentation/controllers/StorageController';
import type { SupplyController } from '@presentation/controllers/SupplyController';
import type { SecurityMonitoringController } from '@presentation/controllers/system/SecurityMonitoringController';
import type { StorageAnalyticsController } from '@presentation/controllers/system/StorageAnalyticsController';
import type { SystemAdminUserController } from '@presentation/controllers/system/SystemAdminUserController';
import type { TubeController } from '@presentation/controllers/TubeController';
import type { TubeLockController } from '@presentation/controllers/TubeLockController';
import type { UserController } from '@presentation/controllers/UserController';
import type { UserSessionController } from '@presentation/controllers/UserSessionController';

import type { Server as SocketIOServer } from 'socket.io';

export class ServiceContainer {
  private repositoryFactory: RepositoryFactory;
  private configurationService: ConfigurationService;

  // Shared services
  private _shared?: SharedServices;
  private eventBus?: InMemoryEventBus;
  private passwordService?: PasswordService;
  private sessionService?: SessionService;
  private emailService?: EmailService;
  private tubePositionService?: TubePositionService;
  private accessControlService?: AccessControlService;
  private validationService?: ValidationService;

  // Modules
  private _eventModule?: EventModule;
  private _auditModule?: AuditModule;
  private _demoController?: DemoController;
  private _tubeModule?: TubeModule;
  private _labModule?: LabModule;
  private _userModule?: UserModule;
  private _storageModule?: StorageModule;
  private _authModule?: AuthModule;
  private _donorModule?: DonorModule;
  private _referenceListModule?: ReferenceListModule;
  private _attributeModule?: AttributeModule;
  private _customUnitModule?: CustomUnitModule;
  private _locationModule?: LabLocationModule;
  private _barcodeModule?: BarcodeModule;
  private _supplyModule?: SupplyModule;
  private _reagentModule?: ReagentModule;
  private _equipmentModule?: EquipmentModule;

  constructor(repositoryFactory: RepositoryFactory, configurationService: ConfigurationService) {
    this.repositoryFactory = repositoryFactory;
    this.configurationService = configurationService;
  }

  // Shared services builders

  private getShared(): SharedServices {
    if (!this._shared) {
      this._shared = {
        eventBus: this.getEventBus(),
        passwordService: this.getPasswordService(),
        sessionService: this.getSessionService(),
        emailService: this.getEmailService(),
        configurationService: this.configurationService,
        accessControlService: this.getAccessControlService(),
        tubePositionService: this.getTubePositionService(),
        validationService: this.getValidationService(),
      };
    }
    return this._shared;
  }

  getEventBus(): InMemoryEventBus {
    if (!this.eventBus) {
      this.eventBus = new InMemoryEventBus();
    }
    return this.eventBus;
  }

  private getPasswordService(): PasswordService {
    if (!this.passwordService) {
      this.passwordService = new BcryptPasswordService();
    }
    return this.passwordService;
  }

  getSessionService(): SessionService {
    if (!this.sessionService) {
      const repositories = this.repositoryFactory.getRepositories();
      this.sessionService = new JwtSessionService(
        this.configurationService,
        repositories.users,
        repositories.refreshTokens,
        repositories.storage,
        repositories.userSessions,
        this.repositoryFactory,
        repositories.labs
      );
    }
    return this.sessionService;
  }

  private getEmailService(): EmailService {
    if (!this.emailService) {
      this.emailService = new ConsoleEmailService(
        this.configurationService.get('email').verificationBaseUrl
      );
    }
    return this.emailService;
  }

  private getTubePositionService(): TubePositionService {
    if (!this.tubePositionService) {
      const repositories = this.repositoryFactory.getRepositories();
      this.tubePositionService = new TubePositionService(repositories.tubes, repositories.storage);
    }
    return this.tubePositionService;
  }

  private getAccessControlService(): AccessControlService {
    if (!this.accessControlService) {
      const repositories = this.repositoryFactory.getRepositories();
      this.accessControlService = new AccessControlService(repositories.tubes);
    }
    return this.accessControlService;
  }

  private getValidationService(): ValidationService {
    if (!this.validationService) {
      const repositories = this.repositoryFactory.getRepositories();
      this.validationService = new ValidationService(
        repositories.tubes,
        this.getAccessControlService()
      );
    }
    return this.validationService;
  }

  // Module accessors

  private getEventModule(): EventModule {
    if (!this._eventModule) {
      this._eventModule = new EventModule(this.getShared());
    }
    return this._eventModule;
  }

  private getAuditModule(): AuditModule {
    if (!this._auditModule) {
      this._auditModule = new AuditModule(this.getShared(), this.repositoryFactory);
    }
    return this._auditModule;
  }

  private getDonorModule(): DonorModule {
    if (!this._donorModule) {
      this._donorModule = new DonorModule(this.getShared(), this.repositoryFactory);
    }
    return this._donorModule;
  }

  private getReferenceListModule(): ReferenceListModule {
    if (!this._referenceListModule) {
      this._referenceListModule = new ReferenceListModule(this.repositoryFactory);
    }
    return this._referenceListModule;
  }

  private getAttributeModule(): AttributeModule {
    if (!this._attributeModule) {
      this._attributeModule = new AttributeModule(this.getShared(), this.repositoryFactory);
    }
    return this._attributeModule;
  }

  private getCustomUnitModule(): CustomUnitModule {
    if (!this._customUnitModule) {
      this._customUnitModule = new CustomUnitModule(this.getShared(), this.repositoryFactory);
    }
    return this._customUnitModule;
  }

  private getLabLocationModule(): LabLocationModule {
    if (!this._locationModule) {
      this._locationModule = new LabLocationModule(this.getShared(), this.repositoryFactory);
    }
    return this._locationModule;
  }

  private getBarcodeModule(): BarcodeModule {
    if (!this._barcodeModule) {
      this._barcodeModule = new BarcodeModule(this.repositoryFactory);
    }
    return this._barcodeModule;
  }

  private getSupplyModule(): SupplyModule {
    if (!this._supplyModule) {
      this._supplyModule = new SupplyModule(this.getShared(), this.repositoryFactory);
    }
    return this._supplyModule;
  }

  private getReagentModule(): ReagentModule {
    if (!this._reagentModule) {
      this._reagentModule = new ReagentModule(this.getShared(), this.repositoryFactory);
    }
    return this._reagentModule;
  }

  private getEquipmentModule(): EquipmentModule {
    if (!this._equipmentModule) {
      this._equipmentModule = new EquipmentModule(this.getShared(), this.repositoryFactory);
    }
    return this._equipmentModule;
  }

  private getTubeModule(): TubeModule {
    if (!this._tubeModule) {
      this._tubeModule = new TubeModule(this.getShared(), this.repositoryFactory, {
        getDonorApplicationService: () => this.getDonorModule().getDonorApplicationService(),
      });
    }
    return this._tubeModule;
  }

  private getLabModule(): LabModule {
    if (!this._labModule) {
      this._labModule = new LabModule(this.getShared(), this.repositoryFactory);
    }
    return this._labModule;
  }

  private getUserModule(): UserModule {
    if (!this._userModule) {
      this._userModule = new UserModule(this.getShared(), this.repositoryFactory);
    }
    return this._userModule;
  }

  private getStorageModule(): StorageModule {
    if (!this._storageModule) {
      this._storageModule = new StorageModule(this.getShared(), this.repositoryFactory);
    }
    return this._storageModule;
  }

  private getAuthModule(): AuthModule {
    if (!this._authModule) {
      this._authModule = new AuthModule(this.getShared(), this.repositoryFactory, {
        getCheckFirstTimeHandler: () => this.getUserModule().getCheckFirstTimeHandler(),
        getChangeRoleHandler: () => this.getUserModule().getChangeRoleHandler(),
        getUserApplicationService: () => this.getUserModule().getUserApplicationService(),
        getResearcherApplicationService: () =>
          this.getUserModule().getResearcherApplicationService(),
        getPersonApplicationService: () => this.getUserModule().getPersonApplicationService(),
        getSecurityConfigApplicationService: () =>
          this.getStorageModule().getSecurityConfigApplicationService(),
      });
    }
    return this._authModule;
  }

  // Public API — EventModule

  setSocketIO(io: SocketIOServer): void {
    this.getEventModule().setSocketIO(io);
  }

  getSocketEventHandler(): SocketEventHandler | null {
    return this.getEventModule().getSocketEventHandler();
  }

  // Public API — AuditModule

  getAuditArchivalJob(): AuditArchivalJob {
    return this.getAuditModule().getAuditArchivalJob();
  }

  getAuditEventHandler(): AuditEventHandler {
    return this.getAuditModule().getAuditEventHandler();
  }

  getAuditController(): AuditController {
    return this.getAuditModule().getAuditController();
  }

  getExportController(): ExportController {
    return this.getAuditModule().getExportController();
  }

  // Public API — TubeModule

  getTubeController(): TubeController {
    return this.getTubeModule().getTubeController();
  }

  getTubeLockController(): TubeLockController {
    return this.getTubeModule().getTubeLockController();
  }

  getSearchController(): SearchController {
    return this.getTubeModule().getSearchController();
  }

  // Public API — LabModule

  getLabController(): LabController {
    return this.getLabModule().getLabController();
  }

  getInviteCodeController(): InviteCodeController {
    return this.getLabModule().getInviteCodeController();
  }

  // Public API — UserModule

  getUserController(): UserController {
    return this.getUserModule().getUserController();
  }

  getPersonController(): PersonController {
    return this.getUserModule().getPersonController();
  }

  getUserSessionController(): UserSessionController {
    return this.getUserModule().getUserSessionController();
  }

  getSystemAdminUserController(): SystemAdminUserController {
    return this.getUserModule().getSystemAdminUserController();
  }

  getSecurityMonitoringController(): SecurityMonitoringController {
    return this.getUserModule().getSecurityMonitoringController();
  }

  getResearcherController(): ResearcherController {
    return this.getUserModule().getResearcherController();
  }

  // Public API — DonorModule

  getDonorController(): DonorController {
    return this.getDonorModule().getDonorController();
  }

  // Public API — ReferenceListModule

  getReferenceListController(): ReferenceListController {
    return this.getReferenceListModule().getReferenceListController();
  }

  getReferenceListLoadJob(): ReferenceListLoadJob {
    return this.getReferenceListModule().getReferenceListLoadJob();
  }

  // Public API — AttributeModule

  getAttributeController(): AttributeController {
    return this.getAttributeModule().getAttributeController();
  }

  // Public API — CustomUnitModule

  getCustomUnitController(): CustomUnitController {
    return this.getCustomUnitModule().getCustomUnitController();
  }

  // Public API — LabLocationModule

  getLabLocationController(): LabLocationController {
    return this.getLabLocationModule().getLabLocationController();
  }

  // Public API — BarcodeModule

  getBarcodeController(): BarcodeController {
    return this.getBarcodeModule().getBarcodeController();
  }

  // Public API — SupplyModule

  getSupplyController(): SupplyController {
    return this.getSupplyModule().getSupplyController();
  }

  // Public API — ReagentModule

  getReagentController(): ReagentController {
    return this.getReagentModule().getReagentController();
  }

  // Public API — EquipmentModule

  getEquipmentController(): EquipmentController {
    return this.getEquipmentModule().getEquipmentController();
  }

  // Public API — StorageModule

  getStorageController(): StorageController {
    return this.getStorageModule().getStorageController();
  }

  getAdminConfigController(): AdminConfigController {
    return this.getStorageModule().getAdminConfigController();
  }

  getLookupValueController(): LookupValueController {
    return this.getStorageModule().getLookupValueController();
  }

  getStorageAnalyticsController(): StorageAnalyticsController {
    return this.getStorageModule().getStorageAnalyticsController();
  }

  // Composed here rather than in a module: it is the only consumer that spans storage's reset
  // handler and the user module's services.
  getDemoController(): DemoController {
    if (!this._demoController) {
      this._demoController = new DemoController({
        resetDemoDataHandler: this.getStorageModule().getResetDemoDataHandler(),
        userApplicationService: this.getUserModule().getUserApplicationService(),
        securityMonitoring: this.getUserModule().getSecurityMonitoringApplicationService(),
        configurationService: this.configurationService,
      });
    }
    return this._demoController;
  }

  // Public API — AuthModule

  getPublicAuthController(): PublicAuthController {
    return this.getAuthModule().getPublicAuthController();
  }

  getAuthController(): AuthController {
    return this.getAuthModule().getAuthController();
  }

  getAdminUserController(): AdminUserController {
    return this.getAuthModule().getAdminUserController();
  }

  getAuthMiddleware(): AuthMiddleware {
    return this.getAuthModule().getAuthMiddleware();
  }
}
