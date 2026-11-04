import { TestBed } from '@angular/core/testing';
import { Role, RoleDraft } from '@app/features/roles/roles.data';
import { RoleDialog } from '@app/features/roles/role-dialog/role-dialog';

const MODULES = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'cars', label: 'Car Management' },
] as const;

interface Control {
  value: unknown;
  hasError(code: string): boolean;
}
interface DialogInternals {
  form: { controls: Record<string, Control>; patchValue(value: object): void };
  submit(): void;
  setAccess(key: string, value: string): void;
  setAll(value: string): void;
  access(): Record<string, string>;
}

function create(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(RoleDialog);
  fixture.componentRef.setInput('open', true);
  fixture.componentRef.setInput('modules', MODULES);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  const saved: RoleDraft[] = [];
  fixture.componentInstance.save.subscribe((draft) => saved.push(draft));
  return { fixture, dialog: fixture.componentInstance as unknown as DialogInternals, saved };
}

const role: Role = {
  id: 'r2',
  name: 'Manager',
  description: 'Oversees inventory.',
  tone: 'success',
  locked: false,
  access: { dashboard: 'full', cars: 'view' } as Role['access'],
  members: 5,
  createdAt: '',
  updatedAt: '',
};

describe('RoleDialog', () => {
  it('starts a new role with no access to anything', () => {
    const { dialog } = create();

    expect(dialog.access()).toEqual({ dashboard: 'none', cars: 'none' });
  });

  it('hands over the chosen access for every module, and the badge colour as a tone', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({ name: '  Finance Officer ', description: ' Reviews payments ', tone: 'Green' });
    dialog.setAccess('dashboard', 'view');
    dialog.submit();

    expect(saved).toEqual([
      {
        name: 'Finance Officer',
        description: 'Reviews payments',
        tone: 'success',
        access: { dashboard: 'view', cars: 'none' },
      },
    ]);
  });

  it('can give every module the same access at once', () => {
    const { dialog } = create();
    dialog.setAll('full');

    expect(dialog.access()).toEqual({ dashboard: 'full', cars: 'full' });
  });

  it('refuses a blank name or description', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({ name: '   ', description: '' });
    dialog.submit();

    expect(saved).toEqual([]);
  });

  it('refuses a name another role uses, whatever its case', () => {
    const { dialog, saved } = create({ takenNames: ['Manager'] });
    dialog.form.patchValue({ name: ' manager ', description: 'x' });
    dialog.submit();

    expect(dialog.form.controls['name']?.hasError('taken')).toBe(true);
    expect(saved).toEqual([]);
  });

  it('shows an edited role as it is now', () => {
    const { dialog } = create({ role });

    expect(dialog.form.controls['name']?.value).toBe('Manager');
    expect(dialog.form.controls['tone']?.value).toBe('Green');
    expect(dialog.access()).toEqual({ dashboard: 'full', cars: 'view' });
  });

  it('disables the button while saving', () => {
    const { fixture } = create({ saving: true });
    const button = fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Saving');
  });
});
