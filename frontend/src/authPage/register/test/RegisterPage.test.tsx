import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { RegisterPage } from '../RegisterPage.tsx';

describe('RegisterPage — регистрация нового аккаунта', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('проверяет валидацию при регистрации и успешно создает новый аккаунт', () => {
        render(
            <MemoryRouter initialEntries={['/register']}>
                <Routes>
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/" element={<div>Главная страница каталога</div>} />
                </Routes>
            </MemoryRouter>
        );

        const submitButton = screen.getByRole('button', { name: /Зарегистрироваться/i });

        fireEvent.click(submitButton);
        expect(screen.getByText(/Имя должно содержать минимум 2 символа/i)).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText(/Имя и фамилия/i), {
            target: { value: 'Николя Хачатрян' },
        });
        fireEvent.change(screen.getByLabelText(/Учебная или личная почта/i), {
            target: { value: 'wrong-email' },
        });
        fireEvent.click(submitButton);
        expect(screen.getByText(/Введите корректный адрес электронной почты/i)).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText(/Учебная или личная почта/i), {
            target: { value: 'nikolya@phystech.edu' },
        });
        fireEvent.change(screen.getByLabelText(/Пароль/i), {
            target: { value: '123' },
        });
        fireEvent.click(submitButton);
        expect(screen.getByText(/Пароль должен быть не короче 6 символов/i)).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText(/Пароль/i), {
            target: { value: '123456' },
        });
        fireEvent.click(submitButton);

        expect(screen.getByText('Главная страница каталога')).toBeInTheDocument();
        expect(localStorage.getItem('campusnode_current_user')).toContain('nikolya@phystech.edu');
    });

    it('запрещает повторную регистрацию на уже занятый email', () => {
        localStorage.setItem(
            'campusnode_accounts',
            JSON.stringify([
                { username: 'Николя', email: 'nikolya@phystech.edu', password: 'password123' },
            ])
        );

        render(
            <MemoryRouter>
                <RegisterPage />
            </MemoryRouter>
        );

        fireEvent.change(screen.getByLabelText(/Имя и фамилия/i), { target: { value: 'Другой' } });
        fireEvent.change(screen.getByLabelText(/Учебная или личная почта/i), {
            target: { value: 'nikolya@phystech.edu' },
        });
        fireEvent.change(screen.getByLabelText(/Пароль/i), { target: { value: 'password123' } });
        fireEvent.click(screen.getByRole('button', { name: /Зарегистрироваться/i }));

        expect(
            screen.getByText(/Аккаунт с такой почтой уже зарегистрирован/i)
        ).toBeInTheDocument();
    });
});
