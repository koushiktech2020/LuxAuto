import { TestBed } from '@angular/core/testing';
import { ScheduleDraft, ScheduledReport } from '@app/features/reports/reports.data';
import { ScheduleDialog } from '@app/features/reports/schedule-dialog/schedule-dialog';

const REPORTS = ['Monthly sales report', 'Inventory snapshot'];

interface Control {
  value: unknown;
  setValue(value: unknown): void;
}
interface DialogInternals {
  form: { controls: Record<string, Control>; patchValue(value: object): void };
  submit(): void;
  reportOptions(): { value: string }[];
}

function create(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(ScheduleDialog);
  fixture.componentRef.setInput('open', true);
  fixture.componentRef.setInput('reports', REPORTS);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  const saved: ScheduleDraft[] = [];
  fixture.componentInstance.save.subscribe((draft) => saved.push(draft));
  return { fixture, dialog: fixture.componentInstance as unknown as DialogInternals, saved };
}

const entry = (over: Partial<ScheduledReport> = {}): ScheduledReport => ({
  id: 's1',
  name: 'Inventory snapshot',
  frequency: 'Weekly',
  nextRunAt: new Date('2099-11-02T08:30:00').toISOString(),
  recipients: 'Sales team',
  status: 'Active',
  createdAt: '',
  updatedAt: '',
  ...over,
});

describe('ScheduleDialog', () => {
  it('offers the reports the server lists, starting on the first', () => {
    const { dialog } = create();

    expect(dialog.reportOptions().map((o) => o.value)).toEqual(REPORTS);
    expect(dialog.form.controls['report']?.value).toBe('Monthly sales report');
  });

  it('turns the chosen day and time into the exact moment the report should first run', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({
      report: 'Inventory snapshot',
      frequency: 'Daily',
      date: '2099-11-02',
      time: '07:15',
      recipients: '  Finance ',
    });
    dialog.submit();

    expect(saved).toEqual([
      {
        name: 'Inventory snapshot',
        frequency: 'Daily',
        nextRunAt: new Date('2099-11-02T07:15').toISOString(),
        recipients: 'Finance',
        status: 'Active',
      },
    ]);
  });

  it('refuses a missing or blank recipient', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({ recipients: '   ' });
    dialog.submit();

    expect(saved).toEqual([]);
  });

  it('refuses a first run in the past, but lets an existing schedule keep its old date', () => {
    const creating = create();
    creating.dialog.form.patchValue({ recipients: 'Finance', date: '2020-01-01' });
    creating.dialog.submit();
    expect(creating.saved).toEqual([]);

    const editing = create({ entry: entry({ nextRunAt: new Date('2020-01-01T09:00').toISOString() }) });
    editing.dialog.submit();
    expect(editing.saved).toHaveLength(1);
  });

  it('shows an edited schedule as it is: its report, day, time and recipients', () => {
    const { dialog } = create({ entry: entry() });

    expect(dialog.form.controls['report']?.value).toBe('Inventory snapshot');
    expect(dialog.form.controls['date']?.value).toBe('2099-11-02');
    expect(dialog.form.controls['time']?.value).toBe('08:30');
    expect(dialog.form.controls['recipients']?.value).toBe('Sales team');
  });

  it('still lists the name of a schedule whose report is no longer in the catalogue', () => {
    const { dialog } = create({ entry: entry({ name: 'Daily order digest' }) });

    expect(dialog.reportOptions().map((o) => o.value)).toEqual([...REPORTS, 'Daily order digest']);
  });

  it('disables the button while saving', () => {
    const { fixture } = create({ saving: true });
    const button = fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Saving');
  });
});
