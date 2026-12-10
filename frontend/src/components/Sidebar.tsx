import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
    requestTelegramLink,
    StoredAccount,
    getProfileFromServer,
    saveCurrentUser,
} from '../authPage/mainAuthStorage';

export type CurrentUser = StoredAccount;

interface SidebarProps {
    currentUser: CurrentUser | null;
    onLogout: () => void;
    onResetNavigation?: () => void;
    activeMenu?: 'catalog' | 'subject' | 'profile' | 'leaderboard';
}

export const Sidebar: React.FC<SidebarProps> = ({
                                                    currentUser,
                                                    onLogout,
                                                    onResetNavigation,
                                                    activeMenu = 'catalog',
                                                }) => {
    const [isLinkingTg, setIsLinkingTg] = useState(false);
    const [user, setUser] = useState<CurrentUser | null>(currentUser);

    useEffect(() => {
        setUser(currentUser);
    }, [currentUser]);

    useEffect(() => {
        if (currentUser && !currentUser.telegramLinked) {
            getProfileFromServer()
                .then((data) => {
                    setUser(data.user);
                    saveCurrentUser(data.user);
                })
                .catch(() => {});
        }
    }, [currentUser]);

    const handleLinkTelegram = async () => {
        setIsLinkingTg(true);
        try {
            const url = await requestTelegramLink();
            window.open(url, '_blank', 'noopener,noreferrer');
        } catch (err) {
            alert((err as Error).message || 'Не удалось получить ссылку для привязки Telegram');
        } finally {
            setIsLinkingTg(false);
        }
    };

    const avatarLetter = user?.username?.trim()?.[0]?.toUpperCase() || 'Ф';

    return (
        <aside className="sidebar">
            <div className="sidebar-header">
                <div className="sidebar-brand">CampusNode</div>
                <span className="sidebar-badge">База знаний МФТИ</span>
            </div>

            <nav className="sidebar-nav">
                {onResetNavigation ? (
                    <button
                        type="button"
                        className={`nav-item ${activeMenu === 'catalog' ? 'active' : ''}`}
                        onClick={onResetNavigation}
                    >
                        <span>🏛️</span> Все факультеты
                    </button>
                ) : (
                    <Link to="/" className={`nav-item ${activeMenu === 'catalog' ? 'active' : ''}`}>
                        <span>🏛️</span> Все факультеты
                    </Link>
                )}

                <Link to="/leaderboard" className={`nav-item ${activeMenu === 'leaderboard' ? 'active' : ''}`}>
                    <span>🏆</span> Топ-10 авторов
                </Link>

                <a href="./lending/index.html" className="nav-item">
                    <span>🌐</span> На лендинг
                </a>
            </nav>

            <div className="sidebar-footer">
                {user ? (
                    <div className="user-box">
                        <Link
                            to="/profile"
                            title="Открыть личный профиль"
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                textDecoration: 'none',
                                color: 'inherit',
                                padding: '6px',
                                borderRadius: '10px',
                                backgroundColor: activeMenu === 'profile' ? '#e7f2d6' : 'transparent',
                                marginBottom: '6px',
                            }}
                        >
                            <div
                                style={{
                                    width: '40px',
                                    height: '40px',
                                    borderRadius: '50%',
                                    backgroundColor: '#7ca832',
                                    color: '#ffffff',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontWeight: 700,
                                    fontSize: '17px',
                                    flexShrink: 0,
                                    boxShadow: '0 2px 6px rgba(124, 168, 50, 0.35)',
                                }}
                            >
                                {avatarLetter}
                            </div>
                            <div style={{ overflow: 'hidden' }}>
                                <div
                                    className="user-name"
                                    style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                                >
                                    {user.username}
                                </div>
                                <div className="user-email" style={{ fontSize: '11px' }}>
                                    {user.faculty && user.course
                                        ? `${user.faculty} · ${user.course} курс`
                                        : user.email}
                                </div>
                            </div>
                        </Link>

                        {!user.telegramLinked ? (
                            <button
                                type="button"
                                onClick={handleLinkTelegram}
                                disabled={isLinkingTg}
                                className="btn-login-link"
                                style={{ width: '100%', marginTop: '4px', marginBottom: '6px', cursor: 'pointer' }}
                            >
                                {isLinkingTg ? 'Генерация ссылки...' : '✈️ Привязать Telegram'}
                            </button>
                        ) : (
                            <div
                                style={{
                                    fontSize: '12px',
                                    color: '#4d7c0f',
                                    textAlign: 'center',
                                    margin: '6px 0',
                                    fontWeight: 600,
                                }}
                            >
                                ✅ Telegram привязан
                            </div>
                        )}

                        <button type="button" onClick={onLogout} className="btn-logout">
                            Выйти
                        </button>
                    </div>
                ) : (
                    <Link to="/login" className="btn-login-link">
                        Войти / Регистрация
                    </Link>
                )}
            </div>
        </aside>
    );
};
