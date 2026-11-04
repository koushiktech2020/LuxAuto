import { TestBed } from '@angular/core/testing';
import { CarSuggestion, LeadDraft, NewLead } from '@app/features/crm/crm.data';
import { AddLeadDialog, StageChoice } from '@app/features/crm/add-lead-dialog/add-lead-dialog';

const STAGES: StageChoice[] = [
  { id: 's1', name: 'New lead' },
  { id: 's2', name: 'Contacted' },
];
const CARS: CarSuggestion[] = [
  { label: 'Ferrari Roma', price: 258000 },
  { label: 'Bentley Bentayga', price: 246000 },
];

interface Control {
  value: unknown;
  setValue(value: unknown): void;
  markAsDirty(): void;
}
interface DialogInternals {
  form: { controls: Record<string, Control>; patchValue(value: object): void };
  submit(): void;
  stageOptions(): { value: string }[];
  carOptions(): { value: string; hint?: string }[];
}

function create(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(AddLeadDialog);
  fixture.componentRef.setInput('open', true);
  fixture.componentRef.setInput('stages', STAGES);
  fixture.componentRef.setInput('cars', CARS);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  const saved: LeadDraft[] = [];
  fixture.componentInstance.save.subscribe((draft) => saved.push(draft));
  return { fixture, dialog: fixture.componentInstance as unknown as DialogInternals, saved };
}

describe('AddLeadDialog', () => {
  it('starts a new lead in the first column and offers every column', () => {
    const { dialog } = create();
    expect(dialog.form.controls['stage']?.value).toBe('New lead');
    expect(dialog.stageOptions().map((o) => o.value)).toEqual(['New lead', 'Contacted']);
  });

  it('suggests cars with their prices, and fills the deal value from the chosen one', () => {
    const { dialog } = create();
    expect(dialog.carOptions()).toEqual([
      { value: 'Ferrari Roma', hint: '$258,000' },
      { value: 'Bentley Bentayga', hint: '$246,000' },
    ]);

    dialog.form.patchValue({ car: 'ferrari roma' });
    expect(dialog.form.controls['value']?.value).toBe(258000);
  });

  it('keeps a value that was typed by hand when a car is chosen', () => {
    const { dialog } = create();
    dialog.form.controls['value']?.setValue(100000);
    dialog.form.controls['value']?.markAsDirty();
    dialog.form.patchValue({ car: 'Ferrari Roma' });
    expect(dialog.form.controls['value']?.value).toBe(100000);
  });

  it('accepts a car that is not in the list: a buyer may ask about anything', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({ name: 'Aarav', car: 'Aston Martin DB12', value: 190000 });
    dialog.submit();
    expect(saved[0]).toMatchObject({ car: 'Aston Martin DB12', value: 190000 });
  });

  it('turns the chosen column into its id, and a blank note into the usual default', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({
      name: '  Aarav Shah ',
      car: ' Ferrari Roma ',
      value: 258000,
      stage: 'Contacted',
      note: '   ',
    });
    dialog.submit();

    expect(saved).toEqual([
      {
        name: 'Aarav Shah',
        car: 'Ferrari Roma',
        value: 258000,
        stageId: 's2',
        note: 'Added manually',
        followUpAt: null,
      },
    ]);
  });

  it('turns a follow-up day into the start of that day, so it is due all day', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({ name: 'A', car: 'B', value: 1, followUp: '2026-11-02' });
    dialog.submit();

    expect(saved[0]?.followUpAt).toBe(new Date('2026-11-02T00:00:00').toISOString());
  });

  it('shows an edited lead as it is now: its column and its follow-up day', () => {
    const entry: NewLead = {
      stage: 'Contacted',
      lead: {
        id: 'l1',
        name: 'Rohan Das',
        car: 'Ferrari 296 GTB',
        value: 322000,
        note: 'Follow up today',
        stageId: 's1', // stale on purpose: the card was dragged since
        position: 0,
        won: false,
        followUpAt: new Date('2026-11-02T00:00:00').toISOString(),
        createdAt: '',
        updatedAt: '',
      },
    };
    const { dialog } = create({ entry });

    expect(dialog.form.controls['stage']?.value).toBe('Contacted');
    expect(dialog.form.controls['followUp']?.value).toBe('2026-11-02');
    expect(dialog.form.controls['value']?.value).toBe(322000);
    expect(dialog.form.controls['name']?.value).toBe('Rohan Das');
  });

  it('refuses a missing name, car or value', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({ name: '', car: '' });
    dialog.submit();
    expect(saved).toEqual([]);
  });

  it('disables the button while saving', () => {
    const { fixture } = create({ saving: true });
    const button = fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Saving');
  });
});
