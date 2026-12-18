import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { finalize } from 'rxjs';
import { apiErrorCode, apiErrorSummary, apiFieldProblems } from '@app/core/api/api-response';
import { liveResource } from '@app/core/api/resources';
import { AuthService } from '@app/core/auth/auth.service';
import { NotificationService } from '@app/core/services/notifications';
import { ThemeService, Theme } from '@app/core/services/theme';
import { ToastService } from '@app/core/services/toast';
import {
  ChangePasswordDialog,
  PasswordChange,
} from '@app/features/settings/change-password-dialog/change-password-dialog';
import { SettingsApi } from '@app/features/settings/settings.api';
import {
  AppSettings,
  CURRENCIES,
  NOTIFICATION_OPTIONS,
  TIMEZONES,
  settingsChanges,
} from '@app/features/settings/settings.data';
import { Icon } from '@app/shared/icons/icon';
import { Avatar } from '@app/shared/ui/avatar/avatar';
import { Combobox, toOptions } from '@app/shared/ui/combobox/combobox';
import { PageToolbar } from '@app/shared/ui/page-toolbar/page-toolbar';
import { Panel } from '@app/shared/ui/panel/panel';
import { Segmented, SegmentedOption } from '@app/shared/ui/segmented/segmented';

/** Text that is only spaces counts as empty (the server trims it and would refuse it). */
const filledIn = (control: AbstractControl): ValidationErrors | null =>
  String(control.value ?? '').trim() === '' ? { required: true } : null;

/** A pasted address often has a space at either end; that is not what makes it wrong. */
const wellFormed = (control: AbstractControl): ValidationErrors | null => {
  const trimmed = String(control.value ?? '').trim();
  return trimmed === '' ? null : Validators.email({ value: trimmed } as AbstractControl);
};

@Component({
  selector: 'app-settings',
  imports: [
    ReactiveFormsModule,
    Avatar,
    ChangePasswordDialog,
    Combobox,
    Icon,
    PageToolbar,
    Panel,
    Segmented,
  ],
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class Settings {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(SettingsApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly notifications = inject(NotificationService);
  protected readonly themeService = inject(ThemeService);

  /** Bumped by the Refresh button to read the settings from the server again. */
  private readonly reloads = signal(0);

  private readonly loaded = liveResource(
    () => this.api.get(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The settings could not be loaded.'), {
        title: 'Settings',
      }),
  );

  /** The settings as the server has them; what "changed" is measured against. */
  private readonly saved = signal<AppSettings | null>(null);
  protected readonly ready = computed(() => this.saved() !== null);
  protected readonly refreshing = computed(() => this.loaded.loading());
  protected readonly saving = signal(false);

  /** Business settings are shared by everyone, so the server wants full Settings access. */
  protected readonly canEditBusiness = computed(() => this.auth.can('settings', 'full'));
  protected readonly roleName = computed(() => this.auth.admin()?.role.name ?? '');

  /** The email the server refused as already registered, so the field can say so. */
  private readonly takenEmail = signal<string | null>(null);

  protected readonly form = this.fb.group({
    profile: this.fb.group({
      fullName: ['', filledIn],
      email: ['', [Validators.required, wellFormed, (c: AbstractControl) => this.unique(c)]],
      phone: [''],
    }),
    business: this.fb.group({
      businessName: ['', filledIn],
      currency: ['USD'],
      timezone: ['America/New_York'],
    }),
    notifications: this.fb.group({
      orders: [false],
      payments: [false],
      signups: [false],
      inventory: [false],
      weeklySummary: [false],
    }),
    security: this.fb.group({ twoFactorEnabled: [false] }),
  });

  protected readonly themes: readonly SegmentedOption<Theme>[] = [
    { value: 'dark', label: 'Dark' },
    { value: 'light', label: 'Light' },
  ];

  protected readonly currencies = toOptions(CURRENCIES);
  /** The usual zones, plus the one already saved if it is something else. */
  protected readonly timezones = computed(() => {
    const zone = this.saved()?.business.timezone;
    return toOptions(zone && !TIMEZONES.some((z) => z === zone) ? [...TIMEZONES, zone] : TIMEZONES);
  });

  protected readonly notificationOptions = NOTIFICATION_OPTIONS;

  protected readonly changingPassword = signal(false);
  protected readonly passwordSaving = signal(false);
  protected readonly refusedPassword = signal<string | null>(null);

  constructor() {
    // The form stays locked until the saved settings arrive, so nothing typed can be overwritten.
    this.form.disable({ emitEvent: false });

    effect(() => {
      const settings = this.loaded.value();
      if (settings) {
        untracked(() => this.show(settings));
      }
    });
  }

  private unique(control: AbstractControl): ValidationErrors | null {
    const taken = this.takenEmail();
    return taken !== null && String(control.value ?? '').trim().toLowerCase() === taken
      ? { taken: true }
      : null;
  }

  /** Fills the form with `settings` and treats them as the saved state. */
  private show(settings: AppSettings): void {
    this.saved.set(settings);
    this.takenEmail.set(null);
    this.form.enable({ emitEvent: false });
    if (!this.canEditBusiness()) {
      this.form.controls.business.disable({ emitEvent: false });
    }
    this.form.reset(settings);
  }

  protected invalid(control: AbstractControl): boolean {
    return control.touched && control.invalid;
  }

  /** The form as it will be sent: names and email tidied, the rest as typed. */
  private current(): AppSettings {
    const value = this.form.getRawValue();
    return {
      ...value,
      profile: {
        fullName: value.profile.fullName.trim(),
        email: value.profile.email.trim().toLowerCase(),
        phone: value.profile.phone.trim(),
      },
      business: { ...value.business, businessName: value.business.businessName.trim() },
    };
  }

  /** Reads everything from the server again, dropping any edit that was not saved. */
  protected refresh(): void {
    this.reloads.update((count) => count + 1);
  }

  protected save(): void {
    const saved = this.saved();
    if (!saved || this.saving()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const changes = settingsChanges(saved, this.current());
    if (Object.keys(changes).length === 0) {
      // Nothing was changed, so there is nothing to send.
      this.form.markAsPristine();
      return;
    }

    this.saving.set(true);
    this.api
      .update(changes)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (settings) => {
          this.show(settings);
          this.auth.updateProfile(settings.profile);
          if (changes.notifications) {
            // Switching a kind off (or on) changes which notifications the bell lists.
            this.notifications.load();
          }
          this.toast.success('Your changes have been saved.', { title: 'Settings saved' });
        },
        // The form keeps what was typed, so the problem can be fixed and resent.
        error: (error: unknown) => {
          const emailTaken =
            apiErrorCode(error) === 'CONFLICT' &&
            apiFieldProblems(error).some((problem) => problem.path === 'email');
          if (emailTaken) {
            this.takenEmail.set(this.current().profile.email);
            const email = this.form.controls.profile.controls.email;
            email.updateValueAndValidity();
            email.markAsTouched();
            return;
          }
          this.toast.error(apiErrorSummary(error), { title: 'Could not save the settings' });
        },
      });
  }

  /** Puts back what the server has, without asking it again. */
  protected reset(): void {
    const saved = this.saved();
    if (saved) {
      this.show(saved);
      this.toast.warning('Changes discarded');
    }
  }

  protected changePassword(change: PasswordChange): void {
    this.passwordSaving.set(true);
    this.auth
      .changePassword(change.currentPassword, change.newPassword)
      .pipe(finalize(() => this.passwordSaving.set(false)))
      .subscribe({
        next: () => {
          this.closePassword();
          this.toast.success('Every other device has been signed out.', {
            title: 'Password changed',
          });
        },
        error: (error: unknown) => {
          if (apiErrorCode(error) === 'FORBIDDEN') {
            // Shown on the field itself ("not your current password"), so no toast on top of it.
            this.refusedPassword.set(change.currentPassword);
            return;
          }
          this.toast.error(apiErrorSummary(error), { title: 'Could not change the password' });
        },
      });
  }

  protected closePassword(): void {
    this.changingPassword.set(false);
    this.refusedPassword.set(null);
  }
}
