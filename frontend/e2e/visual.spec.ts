import { test, expect } from '@playwright/test';

test.describe('Скриншотные тесты интерфейса CampusNode', () => {
    test('Страница входа визуально соответствует эталону', async ({ page }) => {
        await page.goto('/app.html#/login');
        await page.waitForLoadState('networkidle');
        await expect(page).toHaveScreenshot('login-page.png', {
            maxDiffPixelRatio: 0.02,
        });
    });

    test('Страница регистрации визуально соответствует эталону', async ({ page }) => {
        await page.goto('/app.html#/register');
        await page.waitForLoadState('networkidle');
        await expect(page).toHaveScreenshot('register-page.png', {
            maxDiffPixelRatio: 0.02,
        });
    });

    test('Страница профиля студента визуально соответствует эталону', async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem('campusnode_token', 'fake-visual-token');
            localStorage.setItem(
                'campusnode_current_user',
                JSON.stringify({
                    id: 1,
                    username: 'Николай Физтехов',
                    email: 'nikolay@phystech.edu',
                    course: 2,
                    faculty: 'ВШПИ',
                    bio: 'Изучаю алгоритмы и распределённые системы.',
                    telegramLinked: true,
                })
            );
        });

        await page.route('**/api/profile', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    user: {
                        id: 1,
                        username: 'Николай Физтехов',
                        email: 'nikolay@phystech.edu',
                        course: 2,
                        faculty: 'ВШПИ',
                        bio: 'Изучаю алгоритмы и распределённые системы.',
                        telegramLinked: true,
                    },
                    totalStars: 24,
                    rank: 1,
                    reviews: [
                        {
                            id: 'rev-1',
                            materialName: 'Лекция_01_Энтропия.pdf',
                            type: 'typo',
                            authorName: 'Анна Смирнова',
                            text: 'На 4-й странице в определении пропущен знак минуса перед суммой.',
                            createdAt: '2026-12-09T12:00:00Z',
                        },
                    ],
                }),
            });
        });

        await page.goto('/app.html#/profile');
        await expect(page.getByText('Николай Физтехов').first()).toBeVisible();
        await expect(page).toHaveScreenshot('profile-page.png', {
            maxDiffPixelRatio: 0.02,
        });
    });

    test('Таблица Топ-10 авторов визуально соответствует эталону', async ({ page }) => {
        await page.route('**/api/leaderboard', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify([
                    { rank: 1, userId: 1, username: 'Николай Физтехов', faculty: 'ВШПИ', course: 2, totalStars: 24 },
                    { rank: 2, userId: 2, username: 'Анна Смирнова', faculty: 'ФПМИ', course: 3, totalStars: 18 },
                    { rank: 3, userId: 3, username: 'Дмитрий Волков', faculty: 'ЛФИ', course: 1, totalStars: 11 },
                ]),
            });
        });

        await page.goto('/app.html#/leaderboard');
        await expect(page.getByText('Топ-10 авторов CampusNode')).toBeVisible();
        await expect(page).toHaveScreenshot('leaderboard-page.png', {
            maxDiffPixelRatio: 0.02,
        });
    });
});
