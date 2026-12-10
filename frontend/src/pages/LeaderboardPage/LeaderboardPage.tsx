import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sidebar } from '../../components/Sidebar';
import {
    getCurrentUser,
    getLeaderboardFromServer,
    LeaderboardEntry,
    logoutUser,
} from '../../authPage/mainAuthStorage';
import '../../catalaogPage/css/catalogPage.css';

export const LeaderboardPage: React.FC = () => {
    const navigate = useNavigate();
    const [leaders, setLeaders] = useState<LeaderboardEntry[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        getLeaderboardFromServer()
            .then(setLeaders)
            .catch((err) => setError((err as Error).message || 'Не удалось загрузить рейтинг'))
            .finally(() => setIsLoading(false));
    }, []);

    const handleLogout = () => {
        logoutUser();
        navigate('/login');
    };

    const getMedal = (rank: number) => {
        if (rank === 1) return '🥇';
        if (rank === 2) return '🥈';
        if (rank === 3) return '🥉';
        return `#${rank}`;
    };

    return (
        <div className="app-layout">
            <Sidebar
                currentUser={getCurrentUser()}
                onLogout={handleLogout}
                activeMenu="leaderboard"
            />

            <main className="main-content">
                <header className="top-bar">
                    <div>
                        <Link to="/" className="back-link" style={{ display: 'inline-block', marginBottom: '6px' }}>
                            ← Вернуться в каталог
                        </Link>
                        <h1>Топ-10 авторов CampusNode</h1>
                    </div>
                </header>

                {isLoading && <div className="empty-state">Загрузка рейтинга...</div>}
                {error && <div className="auth-warning-box">⚠️ {error}</div>}

                {!isLoading && !error && (
                    <div
                        style={{
                            backgroundColor: '#ffffff',
                            borderRadius: '16px',
                            border: '1px solid #e2ead7',
                            overflow: 'hidden',
                            maxWidth: '820px',
                            boxShadow: '0 4px 16px rgba(0,0,0,0.03)',
                        }}
                    >
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                            <thead>
                            <tr style={{ backgroundColor: '#f6faf0', borderBottom: '1px solid #e2ead7', fontSize: '13px', color: '#4d614d' }}>
                                <th style={{ padding: '14px 18px', width: '70px' }}>Место</th>
                                <th style={{ padding: '14px 18px' }}>Студент</th>
                                <th style={{ padding: '14px 18px' }}>Факультет и курс</th>
                                <th style={{ padding: '14px 18px', textAlign: 'right' }}>Звёзды</th>
                            </tr>
                            </thead>
                            <tbody>
                            {leaders.map((item) => (
                                <tr key={item.userId} style={{ borderBottom: '1px solid #f0f4eb', fontSize: '15px' }}>
                                    <td style={{ padding: '14px 18px', fontWeight: 700, fontSize: '17px' }}>
                                        {getMedal(item.rank)}
                                    </td>
                                    <td style={{ padding: '14px 18px', fontWeight: 600, color: '#1f2e1f' }}>
                                        {item.username}
                                    </td>
                                    <td style={{ padding: '14px 18px', color: '#5a6b5a', fontSize: '14px' }}>
                                        {item.faculty ? `${item.faculty}${item.course ? ` · ${item.course} курс` : ''}` : 'Не указано'}
                                    </td>
                                    <td style={{ padding: '14px 18px', textAlign: 'right', fontWeight: 700, color: '#b45309' }}>
                                        ★ {item.totalStars}
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </main>
        </div>
    );
};
