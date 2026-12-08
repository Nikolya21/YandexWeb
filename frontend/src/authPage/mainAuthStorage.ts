import { apiFetch, setAuthToken, clearAuthToken } from '../api/client';

export interface StoredAccount {
    id?: number;
    username: string;
    email: string;
}

const CURRENT_USER_KEY = 'campusnode_current_user';

export const getCurrentUser = (): StoredAccount | null => {
    const raw = localStorage.getItem(CURRENT_USER_KEY);
    if (!raw) return null;
    try {
        return JSON.parse(raw) as StoredAccount;
    } catch {
        return null;
    }
};

export const logoutUser = (): void => {
    clearAuthToken();
    localStorage.removeItem(CURRENT_USER_KEY);
};

export const registerOnServer = async (username: string, email: string, password: string) => {
    const data = await apiFetch<{ token: string; user: StoredAccount }>('/register', {
        method: 'POST',
        body: JSON.stringify({ username, email, password }),
    });
    setAuthToken(data.token);
    localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(data.user));
    return data.user;
};

export const loginOnServer = async (email: string, password: string) => {
    const data = await apiFetch<{ token: string; user: StoredAccount }>('/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
    });
    setAuthToken(data.token);
    localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(data.user));
    return data.user;
};

export const requestTelegramLink = async (): Promise<string> => {
    const data = await apiFetch<{ url: string }>('/auth/telegram-link', { method: 'POST' });
    return data.url;
};
