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
});
