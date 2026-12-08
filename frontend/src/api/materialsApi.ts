import { apiFetch } from './client';
import { Material, FeedbackEntry } from '../../material.types.ts';

export interface UploadMaterialPayload {
  subjectId: string;
  file: File;
}

export const materialsApi = {
  async getAll(): Promise<{ materials: Material[]; starredIds: string[] }> {
    return apiFetch<{ materials: Material[]; starredIds: string[] }>('/materials');
  },

  async create(payload: UploadMaterialPayload): Promise<Material> {
    const formData = new FormData();
    formData.append('subjectId', payload.subjectId);
    formData.append('file', payload.file);

    return apiFetch<Material>('/materials', {
      method: 'POST',
      body: formData,
    });
  },

  async delete(id: string): Promise<void> {
    await apiFetch(`/materials/${id}`, { method: 'DELETE' });
  },

  async toggleStar(materialId: string) {
    return apiFetch<{ materialId: string; starsCount: number; starredIds: string[] }>(
        `/materials/${materialId}/star`,
        { method: 'POST' }
    );
  },

  async addTypo(materialId: string, text: string, authorName: string): Promise<FeedbackEntry> {
    return apiFetch<FeedbackEntry>(`/materials/${materialId}/feedback/typo`, {
      method: 'POST',
      body: JSON.stringify({ text, authorName }),
    });
  },

  async addReport(materialId: string, text: string, authorName: string): Promise<FeedbackEntry> {
    return apiFetch<FeedbackEntry>(`/materials/${materialId}/feedback/report`, {
      method: 'POST',
      body: JSON.stringify({ text, authorName }),
    });
  },
};
