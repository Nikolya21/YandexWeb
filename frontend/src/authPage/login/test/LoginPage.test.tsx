import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { LoginPage } from '../LoginPage';
import * as authStorage from '../../mainAuthStorage';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
    const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
    return {
        ...actual,
        useNavigate: () => mockNavigate,
    };
});

describe('LoginPage — вход через серверное API', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        mockNavigate.mockClear();
    });

    it('проверяет валидацию почты (@phystech.edu) и пустого пароля', async () => {
        render(
            <MemoryRouter>
                <LoginPage />
            </MemoryRouter>
        );

        const submitButton = screen.getByRole('button', { name: /Войти/i });

        // Некорректный или не-физтеховский email
        fireEvent.change(screen.getByLabelText(/Учебная или личная почта/i), {
            target: { value: 'student@gmail.com' },
        });
        fireEvent.click(submitButton);
        expect(await screen.findByText(/Используйте физтеховскую почту \(@phystech\.edu\)/i)).toBeInTheDocument();

        // Пустой пароль при валидной почте @phystech.edu
        fireEvent.change(screen.getByLabelText(/Учебная или личная почта/i), {
            target: { value: 'student@phystech.edu' },
        });
        fireEvent.click(submitButton);
        expect(await screen.findByText(/Введите пароль/i)).toBeInTheDocument();
    });

    it('выполняет успешный вход и обрабатывает ошибку сервера (неверный пароль)', async () => {
        const spyLogin = vi.spyOn(authStorage, 'loginOnServer');

        render(
            <MemoryRouter>
                <LoginPage />
            </MemoryRouter>
        );

        // 1. Ошибка от сервера
        spyLogin.mockRejectedValueOnce(new Error('Неверный пароль'));
        fireEvent.change(screen.getByLabelText(/Учебная или личная почта/i), {
            target: { value: 'student@phystech.edu' },
        });
        fireEvent.change(screen.getByLabelText(/Пароль/i), {
            target: { value: 'wrongpass' },
        });
        fireEvent.click(screen.getByRole('button', { name: /Войти/i }));

        expect(await screen.findByText(/Неверный пароль/i)).toBeInTheDocument();

        // 2. Успешный вход
        spyLogin.mockResolvedValueOnce({
            id: 1,
            username: 'Николя',
            email: 'student@phystech.edu',
        });
        fireEvent.change(screen.getByLabelText(/Пароль/i), {
            target: { value: 'correctpass' },
        });
        fireEvent.click(screen.getByRole('button', { name: /Войти/i }));

        await waitFor(() => {
            expect(mockNavigate).toHaveBeenCalledWith('/');
        });
    });
});
