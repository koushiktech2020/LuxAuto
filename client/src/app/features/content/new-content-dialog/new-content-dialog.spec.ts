import { TestBed } from '@angular/core/testing';
import { AuthService } from '@app/core/auth/auth.service';
import { ContentDraft, ContentItem } from '@app/features/content/content.data';
import { NewContentDialog } from '@app/features/content/new-content-dialog/new-content-dialog';
import { fullAccessAdmin } from '@app/testing/auth-fixtures';

interface DialogInternals {
  form: { controls: Record<string, { value: unknown }>; patchValue(value: object): void };
  authors(): { value: string }[];
  submit(): void;
}

function create(inputs: Record<string, unknown> = {}) {
  TestBed.inject(AuthService).adopt({
    accessToken: 't',
    admin: fullAccessAdmin({ fullName: 'Maya Fernandes' }),
  });
  const fixture = TestBed.createComponent(NewContentDialog);
  fixture.componentRef.setInput('open', true);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  const saved: ContentDraft[] = [];
  fixture.componentInstance.save.subscribe((draft) => saved.push(draft));
  return { fixture, dialog: fixture.componentInstance as unknown as DialogInternals, saved };
}

describe('NewContentDialog', () => {
  it('makes the signed-in person the author of a new piece', () => {
    const { dialog } = create();
    expect(dialog.form.controls['author']?.value).toBe('Maya Fernandes');
  });

  it('offers that person first, then the authors already in the library, without repeats', () => {
    const { dialog } = create({ knownAuthors: ['Priya Nair', 'Maya Fernandes', 'Dev Patel'] });
    expect(dialog.authors().map((a) => a.value)).toEqual([
      'Maya Fernandes',
      'Priya Nair',
      'Dev Patel',
    ]);
  });

  it('sends a trimmed draft of exactly four fields: no views, no dates', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({
      title: '  Spring promo ',
      type: 'Banner',
      author: ' Priya Nair ',
      status: 'Scheduled',
    });
    dialog.submit();

    expect(saved).toEqual([
      { title: 'Spring promo', type: 'Banner', author: 'Priya Nair', status: 'Scheduled' },
    ]);
  });

  it('keeps the existing author when editing, rather than replacing it with the signed-in person', () => {
    const item = {
      id: 'c1',
      title: 'Old post',
      type: 'Blog post',
      author: 'Dev Patel',
      status: 'Published',
      views: 10,
    } as ContentItem;
    const { dialog } = create({ item });
    expect(dialog.form.controls['author']?.value).toBe('Dev Patel');
    expect(dialog.form.controls['title']?.value).toBe('Old post');
  });

  it('refuses a missing title', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({ title: '   ' });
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
