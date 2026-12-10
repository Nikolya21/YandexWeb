import { apiFetch, setAuthToken, clearAuthToken } from '../api/client';

export interface StoredAccount {
    id?: number;
    username: string;
    email: string;
    course?: number | null;
    faculty?: string;
    bio?: string;
    telegramLinked?: boolean;
}

export interface ProfileReview {
    id: string;
    materialName: string;
    type: 'typo' | 'report';
    authorName: string;
    text: string;
    createdAt: string;
}

export interface ProfileData {
    user: StoredAccount;
    totalStars: number;
    rank: number;
    reviews: ProfileReview[];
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

export const saveCurrentUser = (user: StoredAccount): void => {
    localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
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
    saveCurrentUser(data.user);
    return data.user;
};

export const loginOnServer = async (email: string, password: string) => {
    const data = await apiFetch<{ token: string; user: StoredAccount }>('/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
    });
    setAuthToken(data.token);
    saveCurrentUser(data.user);
    return data.user;
};

export const getProfileFromServer = async (): Promise<ProfileData> => {
    return apiFetch<ProfileData>('/profile');
};

export const updateProfileOnServer = async (payload: {
    username?: string;
    course?: number | null;
    faculty?: string;
    bio?: string;
}): Promise<StoredAccount> => {
    const updated = await apiFetch<StoredAccount>('/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
    });
    saveCurrentUser(updated);
    return updated;
};

export const requestTelegramLink = async (): Promise<string> => {
    const data = await apiFetch<{ url: string }>('/auth/telegram-link', { method: 'POST' });
    return data.url;
};

export interface LeaderboardEntry {
    rank: number;
    userId: number;
    username: string;
    faculty: string;
    course?: number | null;
    totalStars: number;
}

export const getLeaderboardFromServer = async (): Promise<LeaderboardEntry[]> => {
    return apiFetch<LeaderboardEntry[]>('/leaderboard');
};