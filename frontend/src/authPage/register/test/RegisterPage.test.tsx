import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { RegisterPage } from '../RegisterPage';
import * as authStorage from '../../mainAuthStorage';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
    const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
    return {
        ...actual,
        useNavigate: () => mockNavigate,
    };
});

describe('RegisterPage — регистрация нового аккаунта', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        mockNavigate.mockClear();
    });

    it('проверяет валидацию полей при регистрации и успешно создает аккаунт', async () => {
        const spyRegister = vi.spyOn(authStorage, 'registerOnServer').mockResolvedValueOnce({
            id: 1,
            username: 'Николя Хачатрян',
            email: 'nikola@phystech.edu',
        });

        render(
            <MemoryRouter>
                <RegisterPage />
            </MemoryRouter>
        );

        const submitButton = screen.getByRole('button', { name: /Зарегистрироваться/i });

        // Слишком короткое имя
        fireEvent.change(screen.getByLabelText(/Имя и фамилия/i), { target: { value: 'А' } });
        fireEvent.click(submitButton);
        expect(await screen.findByText(/Имя должно содержать минимум 2 символа/i)).toBeInTheDocument();

        // Почта не @phystech.edu
        fireEvent.change(screen.getByLabelText(/Имя и фамилия/i), { target: { value: 'Николя Хачатрян' } });
        fireEvent.change(screen.getByLabelText(/Учебная или личная почта/i), { target: { value: 'wrong@mail.ru' } });
        fireEvent.click(submitButton);
        expect(await screen.findByText(/Используйте физтеховскую почту \(@phystech\.edu\)/i)).toBeInTheDocument();

        // Короткий пароль
        fireEvent.change(screen.getByLabelText(/Учебная или личная почта/i), { target: { value: 'nikola@phystech.edu' } });
        fireEvent.change(screen.getByLabelText(/Пароль/i), { target: { value: '123' } });
        fireEvent.click(submitButton);
        expect(await screen.findByText(/Пароль должен быть не короче 6 символов/i)).toBeInTheDocument();

        // Корректная регистрация
        fireEvent.change(screen.getByLabelText(/Пароль/i), { target: { value: 'secret123' } });
        fireEvent.click(submitButton);

        await waitFor(() => {
            expect(spyRegister).toHaveBeenCalledWith('Николя Хачатрян', 'nikola@phystech.edu', 'secret123');
            expect(mockNavigate).toHaveBeenCalledWith('/');
        });
    });

    it('отображает ошибку сервера при повторной регистрации на уже занятый email', async () => {
        vi.spyOn(authStorage, 'registerOnServer').mockRejectedValueOnce(
            new Error('Аккаунт с такой почтой уже зарегистрирован')
        );

        render(
            <MemoryRouter>
                <RegisterPage />
            </MemoryRouter>
        );

        fireEvent.change(screen.getByLabelText(/Имя и фамилия/i), { target: { value: 'Николя' } });
        fireEvent.change(screen.getByLabelText(/Учебная или личная почта/i), { target: { value: 'nikola@phystech.edu' } });
        fireEvent.change(screen.getByLabelText(/Пароль/i), { target: { value: 'secret123' } });
        fireEvent.click(screen.getByRole('button', { name: /Зарегистрироваться/i }));

        expect(await screen.findByText(/Аккаунт с такой почтой уже зарегистрирован/i)).toBeInTheDocument();
    });
});
