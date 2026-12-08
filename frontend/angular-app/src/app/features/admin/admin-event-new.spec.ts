import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HttpEventType } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { AdminEventNewPage } from './admin-event-new';
import { EventsApi } from '../../core/api/events.api';
import { EventResponse } from '../../core/models';

const created: EventResponse = {
  id: 'e-new',
  createdBy: 'a-1',
  title: 'Test Gala',
  description: 'A night out.',
  date: '2027-06-01T20:00:00',
  status: 'DRAFT',
  artworkUrl: null,
};

function pngFile(size = 1000): File {
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  return new File([bytes], 'cover.png', { type: 'image/png' }) as File & { size: number };
}

function validForm(cmp: AdminEventNewPage): void {
  cmp['title'] = 'Test Gala';
  cmp['date'] = '2027-06-01T20:00';
  cmp['description'] = 'A night out.';
}

describe('AdminEventNewPage — create form', () => {
  let eventsApi: {
    create: ReturnType<typeof vi.fn>;
    publish: ReturnType<typeof vi.fn>;
    uploadArtwork: ReturnType<typeof vi.fn>;
  };
  let fixture: ReturnType<typeof TestBed.createComponent<AdminEventNewPage>>;

  function setup(): void {
    eventsApi = {
      create: vi.fn(() => of(created)),
      publish: vi.fn(() => of({ ...created, status: 'PUBLISHED' })),
      uploadArtwork: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: EventsApi, useValue: eventsApi }],
    });
    fixture = TestBed.createComponent(AdminEventNewPage);
    fixture.detectChanges();
  }

  it('rejects an empty title and does not call the API', () => {
    setup();
    const cmp = fixture.componentInstance;
    cmp['date'] = '2027-06-01T20:00';
    cmp['saveAndPublish']();
    expect(cmp['titleInvalid']()).toBe(true);
    expect(eventsApi.create).not.toHaveBeenCalled();
  });

  it('rejects an empty date and does not call the API', () => {
    setup();
    const cmp = fixture.componentInstance;
    cmp['title'] = 'Test Gala';
    cmp['saveAndPublish']();
    expect(cmp['dateInvalid']()).toBe(true);
    expect(eventsApi.create).not.toHaveBeenCalled();
  });

  it('creates with trimmed title, description and seconds-appended date', () => {
    setup();
    const cmp = fixture.componentInstance;
    cmp['title'] = '  Test Gala  ';
    cmp['date'] = '2027-06-01T20:00';
    cmp['description'] = '  A night out.  ';
    cmp['saveAndPublish']();
    expect(eventsApi.create).toHaveBeenCalledWith({
      title: 'Test Gala',
      description: 'A night out.',
      date: '2027-06-01T20:00:00',
    });
    expect(cmp['result']()?.title).toBe('Test Gala');
  });

  it('publishes automatically after create when no image is selected', () => {
    setup();
    const cmp = fixture.componentInstance;
    validForm(cmp);
    cmp['saveAndPublish']();
    expect(eventsApi.publish).toHaveBeenCalledWith('e-new');
    expect(cmp['result']()?.status).toBe('PUBLISHED');
  });
});

describe('AdminEventNewPage — cover image', () => {
  let eventsApi: {
    create: ReturnType<typeof vi.fn>;
    publish: ReturnType<typeof vi.fn>;
    uploadArtwork: ReturnType<typeof vi.fn>;
  };
  let fixture: ReturnType<typeof TestBed.createComponent<AdminEventNewPage>>;

  function setup(): void {
    eventsApi = {
      create: vi.fn(() => of(created)),
      publish: vi.fn(() => of({ ...created, status: 'PUBLISHED' })),
      uploadArtwork: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: EventsApi, useValue: eventsApi }],
    });
    fixture = TestBed.createComponent(AdminEventNewPage);
    fixture.detectChanges();
  }

  function pickFile(cmp: AdminEventNewPage, file: File): Promise<void> {
    const input = document.createElement('input');
    input.type = 'file';
    Object.defineProperty(input, 'files', { value: [file] });
    const evt = new Event('change');
    input.dispatchEvent(evt);
    return cmp['onFile']({ target: input } as unknown as Event) as unknown as Promise<void>;
  }

  it('accepts a valid PNG, previews it and reports the file', async () => {
    setup();
    const cmp = fixture.componentInstance;
    await pickFile(cmp, pngFile());
    expect(cmp['selectedFile']()).not.toBeNull();
    expect(cmp['previewObjectUrl']()).toBeTruthy();
    expect(cmp['imageError']()).toBe('');
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.preview-note')?.textContent).toContain('selected cover image');
  });

  it('rejects a non-image extension/type', async () => {
    setup();
    const cmp = fixture.componentInstance;
    await pickFile(cmp, new File([new Uint8Array(10)], 'notes.txt', { type: 'text/plain' }));
    expect(cmp['selectedFile']()).toBeNull();
    expect(cmp['imageError']()).toContain('PNG, JPEG or WebP');
  });

  it('rejects an oversized file', async () => {
    setup();
    const cmp = fixture.componentInstance;
    const big = new File([new Uint8Array(10)], 'big.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 });
    await pickFile(cmp, big);
    expect(cmp['selectedFile']()).toBeNull();
    expect(cmp['imageError']()).toContain('5 MB');
  });

  it('rejects a fake image whose bytes are not PNG/JPEG/WebP', async () => {
    setup();
    const cmp = fixture.componentInstance;
    const fake = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'fake.png', { type: 'image/png' });
    await pickFile(cmp, fake);
    expect(cmp['selectedFile']()).toBeNull();
    expect(cmp['imageError']()).toContain('not a valid');
  });

  it('removes the selected image before submission', async () => {
    setup();
    const cmp = fixture.componentInstance;
    await pickFile(cmp, pngFile());
    cmp['clearFile']();
    expect(cmp['selectedFile']()).toBeNull();
    expect(cmp['previewObjectUrl']()).toBeNull();
  });

  it('uploads the image through the artwork endpoint after create, then publishes', async () => {
    setup();
    eventsApi.uploadArtwork.mockReturnValue(
      of({ type: HttpEventType.UploadProgress, loaded: 10, total: 10 }, { type: HttpEventType.Response, body: created }),
    );
    const cmp = fixture.componentInstance;
    validForm(cmp);
    await pickFile(cmp, pngFile());
    const file = cmp['selectedFile']();
    cmp['saveAndPublish']();
    expect(eventsApi.create).toHaveBeenCalledTimes(1);
    expect(eventsApi.uploadArtwork).toHaveBeenCalledWith('e-new', file);
    expect(eventsApi.publish).toHaveBeenCalledWith('e-new');
    expect(cmp['artworkError']()).toBe('');
    expect(cmp['selectedFile']()).toBeNull();
  });

  it('reports partial failure honestly and retries without recreating the event', async () => {
    setup();
    eventsApi.uploadArtwork.mockReturnValueOnce(throwError(() => ({ status: 500 })));
    const cmp = fixture.componentInstance;
    validForm(cmp);
    await pickFile(cmp, pngFile());
    cmp['saveAndPublish']();
    expect(cmp['result']()).toEqual(created);
    expect(cmp['artworkError']()).toContain('event was created');
    expect(cmp['artworkError']()).toContain('not be duplicated');
    expect(eventsApi.publish).not.toHaveBeenCalled();

    eventsApi.uploadArtwork.mockReturnValueOnce(of({ type: HttpEventType.Response, body: created }));
    cmp['retryArtwork']();
    expect(eventsApi.create).toHaveBeenCalledTimes(1);
    expect(eventsApi.uploadArtwork).toHaveBeenCalledTimes(2);
    expect(eventsApi.publish).toHaveBeenCalledWith('e-new');
    expect(cmp['artworkError']()).toBe('');
  });
});
