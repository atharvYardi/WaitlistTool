import { ApplicationConfig, importProvidersFrom, provideAppInitializer, inject, provideZoneChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideRouter, withHashLocation } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { provideTranslateService } from '@ngx-translate/core';
import { provideToastr } from 'ngx-toastr';
import {
  ApiPrefixModule,
  AppStateModule,
  AuthModule,
  LayoutModule,
  SimpleDialogService,
  YardiToasterService
} from 'yardi-angular-framework-bootstrap';

import { registerIcons } from './icon-provider';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    /**
     * Hash URLs so routing works when the app is loaded from `file://` in the Electron wrapper.
     * In the browser (`ng serve`), routes look like `http://localhost:4200/#/source-data`.
     */
    provideRouter(routes, withHashLocation()),
    // CM `app.module.ts`: BrowserAnimationsModule + ToastrModule.forRoot() + NgbModule + FontAwesomeModule.
    provideAnimations(),
    // CM `AppModule` constructor: closeButton = false, disableTimeOut = false, timeOut = 5000.
    provideToastr({ closeButton: false, disableTimeOut: false, timeOut: 5000 }),
    // Framework services used exactly as CM uses them (`YardiToasterService`, `SimpleDialogService`).
    YardiToasterService,
    SimpleDialogService,
    // The framework's dialog/validation templates use the ngx-translate `translate` directive.
    provideTranslateService({ fallbackLang: 'en' }),
    /**
     * Framework root modules, as in CM `app.module.ts`. `yardi-control-*` inject `AppStateService` and
     * `UserProfileService`. CM's login `APP_INITIALIZER` is not used: this tool has no backend.
     */
    provideHttpClient(withInterceptorsFromDi()),
    importProvidersFrom(
      AuthModule.forRoot({ loginUrl: '' }),
      ApiPrefixModule.forRoot({ rootPath: '', coreRootPath: '', connect: '', localI18nPath: '' }),
      AppStateModule.forRoot({ year: new Date().getFullYear(), dateAutoFormat: 'MM/dd/yyyy', dateYearPrefix: '' }),
      LayoutModule.forRoot()
    ),
    // CM registers every icon once in `icon-provider.module.ts`.
    provideAppInitializer(() => registerIcons(inject(FaIconLibrary)))
  ]
};
