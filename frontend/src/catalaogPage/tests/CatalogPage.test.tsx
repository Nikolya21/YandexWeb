import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { CatalogPage } from '../CatalogPage';
import { subjectsApi } from '../../api/subjectsApi';
import * as authStorage from '../../authPage/mainAuthStorage';

describe('CatalogPage — работа с серверным API предметов', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('отображает состояния загрузки, ошибки API и пустого списка', async () => {
    const spyGetAll = vi
        .spyOn(subjectsApi, 'getAll')
        .mockRejectedValueOnce(new Error('Ошибка сети'))
        .mockResolvedValueOnce([]);

    render(
        <MemoryRouter>
          <CatalogPage />
        </MemoryRouter>
    );

    // Переходим ВШПИ -> 2 курс
    fireEvent.click(screen.getByText('ВШПИ'));
    fireEvent.click(screen.getByText('2 курс'));

    // Видим ошибку и нажимаем «Повторить»
    expect(await screen.findByText(/Ошибка сети/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Повторить/i));

    // После повтора видим пустое состояние
    expect(await screen.findByText(/пока нет созданных предметов/i)).toBeInTheDocument();
    expect(spyGetAll).toHaveBeenCalledTimes(2);
  });

  it('разрешает создавать папку только на своём факультете и курсе', async () => {
    authStorage.saveCurrentUser({
      id: 1,
      username: 'Николай',
      email: 'nik@phystech.edu',
      faculty: 'ВШПИ',
      course: 2,
    });

    vi.spyOn(subjectsApi, 'getAll').mockResolvedValue([]);
    const spyCreate = vi.spyOn(subjectsApi, 'create').mockResolvedValue({
      id: 'subj-uuid-1',
      faculty: 'ВШПИ',
      course: '2 курс',
      name: 'Алгоритмы',
      goal: 'Подготовка к экзамену',
      authorName: 'Николай',
      authorEmail: 'nik@phystech.edu',
    });

    render(
        <MemoryRouter>
          <CatalogPage />
        </MemoryRouter>
    );

    // Открываем свой факультет и курс (ВШПИ -> 2 курс)
    fireEvent.click(screen.getByText('ВШПИ'));
    fireEvent.click(screen.getByText('2 курс'));

    await screen.findByText(/пока нет созданных предметов/i);
    fireEvent.click(screen.getByTitle('Добавить предмет'));

    fireEvent.change(screen.getByLabelText(/Какой предмет/i), { target: { value: 'Алгоритмы' } });
    fireEvent.change(screen.getByLabelText(/С какой целью/i), { target: { value: 'Подготовка к экзамену' } });
    fireEvent.click(screen.getByRole('button', { name: /Создать папку предмета/i }));

    await waitFor(() => {
      expect(spyCreate).toHaveBeenCalledWith({
        faculty: 'ВШПИ',
        course: '2 курс',
        name: 'Алгоритмы',
        goal: 'Подготовка к экзамену',
      });
      expect(screen.getByText('Алгоритмы')).toBeInTheDocument();
    });
  });
});
