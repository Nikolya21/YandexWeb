import { test, expect } from '@playwright/test';

test('Полный E2E-сценарий: регистрация @phystech.edu, онбординг, создание папки, PATCH имени в профиле и сохранение после перезагрузки', async ({ page }) => {
    const uniqueEmail = `e2e_student_${Date.now()}@phystech.edu`;

    // 1. Регистрация через реальный POST /api/register
    await page.goto('/app.html#/register');
    await page.fill('#username', 'Студент Физтеха');
    await page.fill('#email', uniqueEmail);
    await page.fill('#password', 'password123');
    await page.click('button[type="submit"]');

    // 2. Обязательный онбординг: ввод курса (2) и факультета (ВШПИ) -> PATCH /api/profile
    await expect(page.getByText('Укажите ваш курс и факультет')).toBeVisible();
    await page.fill('#onb-course', '2');
    await page.fill('#onb-faculty', 'ВШПИ');
    await page.click('button:has-text("Подтвердить и войти")');

    // Проверяем, что окно закрылось, а в сайдбаре появились факультет и курс
    await expect(page.getByText('ВШПИ · 2 курс')).toBeVisible();

    // 3. Создание новой папки предмета на своём курсе -> POST /api/subjects
    await page.getByText('ВШПИ', { exact: true }).click();
    await page.getByText('2 курс', { exact: true }).click();
    await page.click('button.btn-plus');

    await page.fill('#subj-name', 'Алгоритмы E2E Тест');
    await page.fill('#subj-goal', 'Проверка сквозного сценария');
    await page.click('button:has-text("Создать папку предмета")');

    await expect(page.getByText('Алгоритмы E2E Тест')).toBeVisible();

    // 4. Переход в профиль и изменение имени через реальный PATCH /api/profile
    await page.click('a[title="Открыть личный профиль"]');
    await expect(page.getByText('Личный профиль студента')).toBeVisible();

    await page.click('button:has-text("Изменить имя / о себе")');
    const nameInput = page.locator('input[type="text"]').first();
    await nameInput.fill('Николя E2E Обновлённый');
    await page.click('button:has-text("Сохранить изменения")');

    await expect(page.getByText('Профиль успешно обновлён!')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Николя E2E Обновлённый' })).toBeVisible();

    // 5. Перезагружаем страницу и убеждаемся, что изменения сохранились в PostgreSQL
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Николя E2E Обновлённый' })).toBeVisible();
});
