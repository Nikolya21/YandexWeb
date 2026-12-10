import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import materialsReducer from '../../../store/materialsSlice';
import { SubjectPage } from '../SubjectPage';
import { subjectsApi } from '../../../api/subjectsApi';
import { materialsApi } from '../../../api/materialsApi';
import * as authStorage from '../../../authPage/mainAuthStorage';

const renderSubjectPage = () => {
    const store = configureStore({ reducer: { materials: materialsReducer } });
    return render(
        <Provider store={store}>
            <MemoryRouter initialEntries={['/subject/subj-1']}>
                <Routes>
                    <Route path="/subject/:subjectId" element={<SubjectPage />} />
                </Routes>
            </MemoryRouter>
        </Provider>
    );
};

describe('SubjectPage — просмотр и загрузка файлов в папку предмета', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        localStorage.clear();
    });

    it('отображает список файлов, блокирует .exe и загружает валидный .pdf через API', async () => {
        authStorage.saveCurrentUser({
            id: 1,
            username: 'Николай',
            email: 'nik@phystech.edu',
            faculty: 'ВШПИ',
            course: 2,
        });

        vi.spyOn(subjectsApi, 'getAll').mockResolvedValue([
            {
                id: 'subj-1',
                faculty: 'ВШПИ',
                course: '2 курс',
                name: 'Математический анализ',
                goal: 'Лекции',
                authorName: 'Николай',
                authorEmail: 'nik@phystech.edu',
            },
        ]);

        vi.spyOn(materialsApi, 'getAll').mockResolvedValue({
            materials: [],
            starredIds: [],
        });

        const spyCreate = vi.spyOn(materialsApi, 'create').mockResolvedValue({
            id: 'mat-1',
            subjectId: 'subj-1',
            authorName: 'Николай',
            authorEmail: 'nik@phystech.edu',
            fileName: 'notes.pdf',
            fileSize: '500.0 КБ',
            fileExtension: 'PDF',
            starsCount: 0,
            typos: [],
            reports: [],
            createdAt: new Date().toISOString(),
        });

        renderSubjectPage();

        expect(await screen.findByText('Математический анализ')).toBeInTheDocument();

        const fileInput = screen.getByLabelText(/Добавить файл с компьютера/i);

        // 1. Попытка загрузить запрещенный .exe файл
        const badFile = new File(['MZ'], 'virus.exe', { type: 'application/x-msdownload' });
        fireEvent.change(fileInput, { target: { files: [badFile] } });
        expect(await screen.findByText(/запрещена из соображений безопасности/i)).toBeInTheDocument();

        // 2. Успешная загрузка .pdf файла
        const goodFile = new File(['%PDF-1.4'], 'notes.pdf', { type: 'application/pdf' });
        fireEvent.change(fileInput, { target: { files: [goodFile] } });

        await waitFor(() => {
            expect(spyCreate).toHaveBeenCalledWith({ subjectId: 'subj-1', file: goodFile });
            expect(screen.getByText('notes.pdf')).toBeInTheDocument();
        });
    });
});
