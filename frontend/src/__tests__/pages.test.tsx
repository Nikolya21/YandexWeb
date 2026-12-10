import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { LoginPage } from '../authPage/login/LoginPage';
import { OnboardingModal } from '../components/OnboardingModal';
import { ProfilePage } from '../pages/ProfilePage/ProfilePage';
import { LeaderboardPage } from '../pages/LeaderboardPage/LeaderboardPage';
import * as authStorage from '../authPage/mainAuthStorage';

describe('Компоненты CampusNode', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        localStorage.clear();
    });

    it('LoginPage блокирует не-физтеховскую почту на клиенте', async () => {
        render(
            <MemoryRouter>
                <LoginPage />
            </MemoryRouter>
        );

        fireEvent.change(screen.getByLabelText(/почта/i), { target: { value: 'user@yandex.ru' } });
        fireEvent.change(screen.getByLabelText(/пароль/i), { target: { value: '123456' } });
        fireEvent.click(screen.getByRole('button', { name: /Войти/i }));

        expect(await screen.findByText(/@phystech\.edu/i)).toBeInTheDocument();
    });

    it('OnboardingModal проверяет факультет из списка и вызывает updateProfileOnServer', async () => {
        const mockComplete = vi.fn();
        const spyUpdate = vi.spyOn(authStorage, 'updateProfileOnServer').mockResolvedValue({
            id: 1,
            username: 'Николай',
            email: 'nik@phystech.edu',
            course: 2,
            faculty: 'ВШПИ',
        });

        render(
            <OnboardingModal
                user={{ id: 1, username: 'Николай', email: 'nik@phystech.edu' }}
                onComplete={mockComplete}
            />
        );

        fireEvent.change(screen.getByLabelText(/Курс/i), { target: { value: '2' } });
        fireEvent.change(screen.getByLabelText(/Факультет/i), { target: { value: 'Несуществующий' } });
        fireEvent.click(screen.getByRole('button', { name: /Подтвердить/i }));

        expect(await screen.findByText(/Такого факультета нет в списке/i)).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText(/Факультет/i), { target: { value: 'ВШПИ' } });
        fireEvent.click(screen.getByRole('button', { name: /Подтвердить/i }));

        await waitFor(() => {
            expect(spyUpdate).toHaveBeenCalledWith({ course: 2, faculty: 'ВШПИ', bio: '' });
            expect(mockComplete).toHaveBeenCalled();
        });
    });

    it('ProfilePage отображает рейтинг, лайки и сохраняет новое имя через PATCH', async () => {
        authStorage.saveCurrentUser({ id: 1, username: 'Старое Имя', email: 'st@phystech.edu', course: 2, faculty: 'ВШПИ' });

        vi.spyOn(authStorage, 'getProfileFromServer').mockResolvedValue({
            user: { id: 1, username: 'Старое Имя', email: 'st@phystech.edu', course: 2, faculty: 'ВШПИ', bio: 'О себе' },
            totalStars: 15,
            rank: 2,
            reviews: [],
        });

        const spyPatch = vi.spyOn(authStorage, 'updateProfileOnServer').mockResolvedValue({
            id: 1,
            username: 'Новое Имя',
            email: 'st@phystech.edu',
            course: 2,
            faculty: 'ВШПИ',
            bio: 'Новый текст',
        });

        render(
            <MemoryRouter>
                <ProfilePage />
            </MemoryRouter>
        );

        expect(await screen.findByText('★ 15')).toBeInTheDocument();
        expect(screen.getByText('🏆 #2')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /Изменить имя/i }));
        const inputs = screen.getAllByRole('textbox');
        fireEvent.change(inputs[0]!, { target: { value: 'Новое Имя' } });
        fireEvent.change(inputs[1]!, { target: { value: 'Новый текст' } });
        fireEvent.click(screen.getByRole('button', { name: /Сохранить изменения/i }));

        await waitFor(() => {
            expect(spyPatch).toHaveBeenCalledWith({ username: 'Новое Имя', bio: 'Новый текст' });
            expect(screen.getByText(/Профиль успешно обновлён/i)).toBeInTheDocument();
        });
    });

    it('LeaderboardPage отрисовывает таблицу топ-10 авторов', async () => {
        vi.spyOn(authStorage, 'getLeaderboardFromServer').mockResolvedValue([
            { rank: 1, userId: 1, username: 'Лидер МФТИ', faculty: 'ФПМИ', course: 3, totalStars: 42 },
        ]);

        render(
            <MemoryRouter>
                <LeaderboardPage />
            </MemoryRouter>
        );

        expect(await screen.findByText('Лидер МФТИ')).toBeInTheDocument();
        expect(screen.getByText('★ 42')).toBeInTheDocument();
    });
});
