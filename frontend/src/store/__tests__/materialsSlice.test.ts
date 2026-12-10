import { configureStore } from '@reduxjs/toolkit';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import materialsReducer, {
  fetchMaterials,
  createMaterial,
  deleteMaterial,
  toggleStar,
  submitTypo,
  submitReport,
} from '../materialsSlice';
import { materialsApi } from '../../api/materialsApi';

vi.mock('../../api/materialsApi');

const mockMaterial = {
  id: 'mat-1',
  subjectId: 'subj-1',
  authorName: 'Иван',
  authorEmail: 'ivan@phystech.edu',
  fileName: 'lecture1.pdf',
  fileSize: '1.2 МБ',
  fileExtension: 'PDF',
  starsCount: 3,
  typos: [],
  reports: [],
  createdAt: new Date().toISOString(),
};

describe('materialsSlice async thunks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetchMaterials переводит статус в succeeded и загружает список', async () => {
    vi.mocked(materialsApi.getAll).mockResolvedValue({
      materials: [mockMaterial],
      starredIds: ['mat-1'],
    });

    const store = configureStore({ reducer: { materials: materialsReducer } });
    await store.dispatch(fetchMaterials(false));

    const state = store.getState().materials;
    expect(state.status).toBe('succeeded');
    expect(state.items).toHaveLength(1);
    expect(state.starredIds).toEqual(['mat-1']);
  });

  it('fetchMaterials сохраняет ошибку при сбое API', async () => {
    vi.mocked(materialsApi.getAll).mockRejectedValue(new Error('Сервер недоступен'));

    const store = configureStore({ reducer: { materials: materialsReducer } });
    await store.dispatch(fetchMaterials(false));

    const state = store.getState().materials;
    expect(state.status).toBe('failed');
    expect(state.error).toBe('Сервер недоступен');
  });

  it('createMaterial, toggleStar, submitTypo, submitReport и deleteMaterial корректно обновляют стор', async () => {
    vi.mocked(materialsApi.create).mockResolvedValue(mockMaterial);
    vi.mocked(materialsApi.toggleStar).mockResolvedValue({
      materialId: 'mat-1',
      starsCount: 4,
      starredIds: ['mat-1'],
    });
    vi.mocked(materialsApi.addTypo).mockResolvedValue({
      id: 't-1',
      text: 'Опечатка в формуле 2',
      authorName: 'Пётр',
      createdAt: new Date().toISOString(),
    });
    vi.mocked(materialsApi.addReport).mockResolvedValue({
      id: 'r-1',
      text: 'Битый файл',
      authorName: 'Анна',
      createdAt: new Date().toISOString(),
    });
    vi.mocked(materialsApi.delete).mockResolvedValue();

    const store = configureStore({ reducer: { materials: materialsReducer } });
    const fakeFile = new File(['content'], 'lecture1.pdf', { type: 'application/pdf' });

    await store.dispatch(createMaterial({ subjectId: 'subj-1', file: fakeFile }));
    expect(store.getState().materials.items).toHaveLength(1);

    await store.dispatch(toggleStar('mat-1'));
    expect(store.getState().materials.items[0]?.starsCount).toBe(4);

    await store.dispatch(submitTypo({ materialId: 'mat-1', text: 'Опечатка в формуле 2', authorName: 'Пётр' }));
    expect(store.getState().materials.items[0]?.typos).toHaveLength(1);

    await store.dispatch(submitReport({ materialId: 'mat-1', text: 'Битый файл', authorName: 'Анна' }));
    expect(store.getState().materials.items[0]?.reports).toHaveLength(1);

    await store.dispatch(deleteMaterial('mat-1'));
    expect(store.getState().materials.items).toHaveLength(0);
  });
});
