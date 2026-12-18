import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from '@app/app.routes';
import { authInterceptor } from '@app/core/auth/auth.interceptor';
import { AuthService } from '@app/core/auth/auth.service';
import { ThemeService } from '@app/core/services/theme';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
    // Before the first screen: if the refresh cookie is still good, sign the user straight back in.
    provideAppInitializer(() => inject(AuthService).restore()),
    // The saved dark/light choice must apply on the login page too, not only once the header exists.
    provideAppInitializer(() => void inject(ThemeService)),
  ],
};
