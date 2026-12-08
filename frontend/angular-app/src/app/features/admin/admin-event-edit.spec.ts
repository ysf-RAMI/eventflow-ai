import { TestBed } from '@angular/core/testing';
import {
  provideRouter,
  ActivatedRoute,
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  convertToParamMap,
} from '@angular/router';
import { of, throwError } from 'rxjs';
import { AdminEventEditPage, unsavedChangesGuard } from './admin-event-edit';
import { EventsApi } from '../../core/api/events.api';
import { EventResponse } from '../../core/models';

const draft: EventResponse = {
  id: 'e-1',
  createdBy: 'a-1',
  title: 'Old title',
  description: 'Old description',
  date: '2027-05-20T19:30:00',
  status: 'DRAFT',
  artworkUrl: '/api/events/e-1/artwork?v=1',
};

const published: EventResponse = { ...draft, status: 'PUBLISHED' };

describe('AdminEventEditPage — draft journey', () => {
  let eventsApi: {
    get: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    publish: ReturnType<typeof vi.fn>;
  };
  let fixture: ReturnType<typeof TestBed.createComponent<AdminEventEditPage>>;

  function setup(getResult: () => ReturnType<EventsApi['get']>): void {
    eventsApi = {
      get: vi.fn(getResult),
      update: vi.fn(),
      publish: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: EventsApi, useValue: eventsApi },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ eventId: 'e-1' }) } },
        },
      ],
    });
    fixture = TestBed.createComponent(AdminEventEditPage);
  }

  function loaded(): AdminEventEditPage {
    fixture.componentInstance.ngOnInit();
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('loads a draft and prefills the form fields', () => {
    setup(() => of(draft));
    const cmp = loaded();
    expect(cmp['title']).toBe('Old title');
    expect(cmp['description']).toBe('Old description');
    expect(cmp['date']).toBe('2027-05-20T19:30');
    expect(cmp.hasUnsavedChanges()).toBe(false);
    expect(cmp['event']()?.status).toBe('DRAFT');
  });

  it('reports unsaved changes after an edit and saves via PUT', () => {
    setup(() => of(draft));
    eventsApi.update.mockReturnValue(of({ ...draft, title: 'New title' }));
    const cmp = loaded();
    cmp['title'] = 'New title';
    expect(cmp.hasUnsavedChanges()).toBe(true);
    cmp['save']();
    expect(eventsApi.update).toHaveBeenCalledWith('e-1', {
      title: 'New title',
      description: 'Old description',
      date: '2027-05-20T19:30:00',
    });
    expect(cmp.hasUnsavedChanges()).toBe(false);
    expect(cmp['savedAt']()).toBe(true);
  });

  it('publishes only after confirmation and surfaces the published state', () => {
    setup(() => of(draft));
    eventsApi.publish.mockReturnValue(of({ ...draft, status: 'PUBLISHED' }));
    const cmp = loaded();
    cmp['onPublish'](true);
    expect(eventsApi.publish).toHaveBeenCalledWith('e-1');
    expect(cmp['event']()?.status).toBe('PUBLISHED');
  });

  it('refuses to publish with unsaved changes', () => {
    setup(() => of(draft));
    const cmp = loaded();
    cmp['title'] = 'Changed';
    cmp['onPublish'](true);
    expect(eventsApi.publish).not.toHaveBeenCalled();
    expect(cmp['publishError']()).toContain('unsaved');
  });

  it('keeps the draft and reports the error when publishing fails', () => {
    setup(() => of(draft));
    eventsApi.publish.mockReturnValue(throwError(() => ({ status: 503 })));
    const cmp = loaded();
    cmp['onPublish'](true);
    expect(cmp['event']()?.status).toBe('DRAFT');
    expect(cmp['publishError']()).toContain('seat provisioning');
  });

  it('shows the locked state for published events', () => {
    setup(() => of(published));
    const cmp = loaded();
    expect(cmp['event']()?.status).toBe('PUBLISHED');
    expect(cmp.hasUnsavedChanges()).toBe(false);
  });

  it('shows a not-found state when the event cannot be loaded', () => {
    setup(() => throwError(() => ({ status: 404 })));
    const cmp = loaded();
    expect(cmp['notFound']()).toBe(true);
    expect(cmp['loading']()).toBe(false);
  });

  it('blocks navigation while there are unsaved changes', () => {
    setup(() => of(draft));
    const cmp = loaded();
    const routeSnap = {} as ActivatedRouteSnapshot;
    const state = {} as RouterStateSnapshot;
    expect(unsavedChangesGuard(cmp as never, routeSnap, state, state)).toBe(true);
    cmp['title'] = 'Changed';
    expect(unsavedChangesGuard(cmp as never, routeSnap, state, state)).toBe(false);
  });
});
