import { describe, it, expect, beforeEach, vi } from 'vitest';
import { materialsApi } from '../materialsApi';
import { setAuthToken, clearAuthToken } from '../client';

describe('materialsApi и apiFetch — работа с REST API через fetch', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearAuthToken();
  });

  it('getAll отправляет GET /materials с JWT-токеном и возвращает список материалов', async () => {
    setAuthToken('test-jwt-123');

    const mockResponse = {
      materials: [{ id: 'mat-1', fileName: 'test.pdf', starsCount: 5 }],
      starredIds: ['mat-1'],
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify(mockResponse), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
    );

    const data = await materialsApi.getAll();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, options] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toContain('/materials');
    expect((options?.headers as Headers).get('Authorization')).toBe('Bearer test-jwt-123');
    expect(data.materials).toHaveLength(1);
    expect(data.starredIds).toEqual(['mat-1']);
  });

  it('выбрасывает понятную ошибку при ответе сервера 503 / 404', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Ошибка загрузки материалов (503 Service Unavailable)' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        })
    );

    await expect(materialsApi.getAll()).rejects.toThrow(
        'Ошибка загрузки материалов (503 Service Unavailable)'
    );

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Файл не найден' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        })
    );

    await expect(materialsApi.toggleStar('non-existent')).rejects.toThrow('Файл не найден');
  });

  it('create отправляет FormData с файлом и subjectId методом POST', async () => {
    const mockCreated = { id: 'mat-new', fileName: 'lecture.pdf' };
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify(mockCreated), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        })
    );

    const file = new File(['hello'], 'lecture.pdf', { type: 'application/pdf' });
    const res = await materialsApi.create({ subjectId: 'subj-1', file });

    expect(res.id).toBe('mat-new');
    const [, options] = fetchSpy.mock.calls[0]!;
    expect(options?.method).toBe('POST');
    expect(options?.body).toBeInstanceOf(FormData);
  });

  it('addTypo, addReport и delete отправляют корректные HTTP-методы', async () => {
    const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(
            new Response(JSON.stringify({ id: 't1', text: 'опечатка' }), { status: 201 })
        )
        .mockResolvedValueOnce(
            new Response(JSON.stringify({ id: 'r1', text: 'жалоба' }), { status: 201 })
        )
        .mockResolvedValueOnce(
            new Response(JSON.stringify({ deletedId: 'mat-1' }), { status: 200 })
        );

    await materialsApi.addTypo('mat-1', 'опечатка', 'Иван');
    expect(String(fetchSpy.mock.calls[0]![0])).toContain('/materials/mat-1/feedback/typo');

    await materialsApi.addReport('mat-1', 'жалоба', 'Иван');
    expect(String(fetchSpy.mock.calls[1]![0])).toContain('/materials/mat-1/feedback/report');

    await materialsApi.delete('mat-1');
    expect(fetchSpy.mock.calls[2]![1]?.method).toBe('DELETE');
  });
});
