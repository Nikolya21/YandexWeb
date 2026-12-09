import { apiFetch } from './client';

export interface SubjectFolder {
    id: string;
    faculty: string;
    course: string;
    name: string;
    goal: string;
    authorName: string;
    authorEmail: string;
}

export const subjectsApi = {
    getAll: () => apiFetch<SubjectFolder[]>('/subjects'),

    create: (dto: { faculty: string; course: string; name: string; goal: string }) =>
        apiFetch<SubjectFolder>('/subjects', {
            method: 'POST',
            body: JSON.stringify(dto),
        }),

    update: (id: string, dto: { name?: string; goal?: string }) =>
        apiFetch<SubjectFolder>(`/subjects/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(dto),
        }),

    delete: (id: string) =>
        apiFetch<{ deletedId: string }>(`/subjects/${id}`, {
            method: 'DELETE',
        }),
};
