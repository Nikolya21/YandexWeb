import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sidebar } from '../../components/Sidebar';
import {
    getCurrentUser,
    getProfileFromServer,
    logoutUser,
    ProfileData, saveCurrentUser,
    updateProfileOnServer,
} from '../../authPage/mainAuthStorage';
import '../../catalaogPage/css/catalogPage.css';

function decodeFileName(raw: string): string {
    try {
        return decodeURIComponent(raw);
    } catch {
        return raw;
    }
}

export const ProfilePage: React.FC = () => {
    const navigate = useNavigate();

    const [profile, setProfile] = useState<ProfileData | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [isEditing, setIsEditing] = useState(false);
    const [editUsername, setEditUsername] = useState('');
    const [editBio, setEditBio] = useState('');
    const [saveNotice, setSaveNotice] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        const local = getCurrentUser();
        if (!local) {
            navigate('/login');
            return;
        }

        getProfileFromServer()
            .then((data) => {
                setProfile(data);
                saveCurrentUser(data.user);
                setEditUsername(data.user.username);
                setEditBio(data.user.bio || '');
            })
            .catch((err) => setError((err as Error).message || 'Не удалось загрузить профиль'))
            .finally(() => setIsLoading(false));
    }, [navigate]);

    const handleLogout = () => {
        logoutUser();
        navigate('/login');
    };

    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaveError(null);
        setSaveNotice(null);

        if (editUsername.trim().length < 2) {
            setSaveError('Имя должно содержать минимум 2 символа.');
            return;
        }

        setIsSaving(true);
        try {
            const updatedUser = await updateProfileOnServer({
                username: editUsername.trim(),
                bio: editBio.trim(),
            });
            setProfile((prev) => (prev ? { ...prev, user: updatedUser } : null));
            setIsEditing(false);
            setSaveNotice('Профиль успешно обновлён!');
            setTimeout(() => setSaveNotice(null), 3000);
        } catch (err) {
            setSaveError((err as Error).message || 'Ошибка сохранения профиля');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="app-layout">
            <Sidebar
                currentUser={profile?.user || getCurrentUser()}
                onLogout={handleLogout}
                activeMenu="profile"
            />

            <main className="main-content">
                <header className="top-bar">
                    <div>
                        <Link to="/" className="back-link" style={{ display: 'inline-block', marginBottom: '6px' }}>
                            ← Вернуться в каталог
                        </Link>
                        <h1>Личный профиль студента</h1>
                    </div>
                </header>

                {isLoading && <div className="empty-state">Загрузка профиля...</div>}
                {error && <div className="auth-warning-box">⚠️ {error}</div>}

                {profile && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '820px' }}>
                        {/* Карточка основной информации */}
                        <section
                            style={{
                                backgroundColor: '#ffffff',
                                borderRadius: '16px',
                                padding: '24px',
                                border: '1px solid #e2ead7',
                                boxShadow: '0 4px 16px rgba(0,0,0,0.03)',
                            }}
                        >
                            <div
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '18px',
                                    marginBottom: '20px',
                                    flexWrap: 'wrap',
                                }}
                            >
                                <div
                                    style={{
                                        width: '68px',
                                        height: '68px',
                                        borderRadius: '50%',
                                        backgroundColor: '#7ca832',
                                        color: '#ffffff',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '28px',
                                        fontWeight: 700,
                                        flexShrink: 0,
                                    }}
                                >
                                    {profile.user.username.trim()?.[0]?.toUpperCase() || 'Ф'}
                                </div>

                                <div style={{ flex: 1, minWidth: '180px' }}>
                                    <h2 style={{ margin: '0 0 4px', fontSize: '22px' }}>{profile.user.username}</h2>
                                    <div style={{ color: '#617261', fontSize: '14px' }}>{profile.user.email}</div>
                                </div>

                                {!isEditing && (
                                    <button
                                        type="button"
                                        className="btn-create"
                                        onClick={() => setIsEditing(true)}
                                    >
                                        ✎ Изменить имя / о себе
                                    </button>
                                )}
                            </div>

                            {/* Сетка: Курс, Факультет, Сумма лайков */}
                            <div
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                                    gap: '12px',
                                    marginBottom: '20px',
                                }}
                            >
                                <div style={{ backgroundColor: '#f6faf0', padding: '14px', borderRadius: '12px' }}>
                                    <div style={{ fontSize: '12px', color: '#657865' }}>Факультет</div>
                                    <div style={{ fontSize: '18px', fontWeight: 700, color: '#243524', marginTop: '4px' }}>
                                        {profile.user.faculty || 'Не указан'}
                                    </div>
                                </div>

                                <div style={{ backgroundColor: '#f6faf0', padding: '14px', borderRadius: '12px' }}>
                                    <div style={{ fontSize: '12px', color: '#657865' }}>Курс</div>
                                    <div style={{ fontSize: '18px', fontWeight: 700, color: '#243524', marginTop: '4px' }}>
                                        {profile.user.course ? `${profile.user.course} курс` : 'Не указан'}
                                    </div>
                                </div>

                                <div style={{ backgroundColor: '#fffbeb', padding: '14px', borderRadius: '12px' }}>
                                    <div style={{ fontSize: '12px', color: '#8a6d1b' }}>Всего лайков</div>
                                    <div style={{ fontSize: '18px', fontWeight: 700, color: '#b45309', marginTop: '4px' }}>
                                        ★ {profile.totalStars}
                                    </div>
                                </div>
                                <div style={{ backgroundColor: '#eff6ff', padding: '14px', borderRadius: '12px' }}>
                                    <div style={{ fontSize: '12px', color: '#1d4ed8' }}>Место в рейтинге</div>
                                    <div style={{ fontSize: '18px', fontWeight: 700, color: '#1e40af', marginTop: '4px' }}>
                                        🏆 #{profile.rank}
                                    </div>
                                </div>
                            </div>

                            {saveNotice && (
                                <div
                                    style={{
                                        color: '#2f6f2f',
                                        backgroundColor: '#eaf7ea',
                                        padding: '10px',
                                        borderRadius: '8px',
                                        marginBottom: '12px',
                                        fontSize: '14px',
                                    }}
                                >
                                    ✅ {saveNotice}
                                </div>
                            )}

                            {isEditing ? (
                                <form
                                    onSubmit={handleSaveProfile}
                                    style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
                                >
                                    <div>
                                        <label
                                            style={{
                                                display: 'block',
                                                fontSize: '13px',
                                                fontWeight: 600,
                                                marginBottom: '4px',
                                            }}
                                        >
                                            Новое имя
                                        </label>
                                        <input
                                            type="text"
                                            value={editUsername}
                                            onChange={(e) => setEditUsername(e.target.value)}
                                            style={{
                                                width: '100%',
                                                padding: '10px',
                                                borderRadius: '8px',
                                                border: '1px solid #c5d6b0',
                                                boxSizing: 'border-box',
                                            }}
                                        />
                                    </div>

                                    <div>
                                        <label
                                            style={{
                                                display: 'block',
                                                fontSize: '13px',
                                                fontWeight: 600,
                                                marginBottom: '4px',
                                            }}
                                        >
                                            О себе
                                        </label>
                                        <textarea
                                            rows={3}
                                            placeholder="Расскажите о своих интересах, кафедре или любимых предметах..."
                                            value={editBio}
                                            onChange={(e) => setEditBio(e.target.value)}
                                            style={{
                                                width: '100%',
                                                padding: '10px',
                                                borderRadius: '8px',
                                                border: '1px solid #c5d6b0',
                                                boxSizing: 'border-box',
                                            }}
                                        />
                                    </div>

                                    {saveError && (
                                        <div style={{ color: '#b91c1c', fontSize: '13px' }}>⚠️ {saveError}</div>
                                    )}

                                    <div style={{ display: 'flex', gap: '10px' }}>
                                        <button type="submit" className="btn-create" disabled={isSaving}>
                                            {isSaving ? 'Сохранение...' : 'Сохранить изменения'}
                                        </button>
                                        <button
                                            type="button"
                                            className="btn-logout"
                                            style={{ width: 'auto', padding: '8px 16px' }}
                                            onClick={() => {
                                                setIsEditing(false);
                                                setEditUsername(profile.user.username);
                                                setEditBio(profile.user.bio || '');
                                            }}
                                        >
                                            Отмена
                                        </button>
                                    </div>
                                </form>
                            ) : (
                                <div>
                                    <div
                                        style={{
                                            fontSize: '13px',
                                            fontWeight: 600,
                                            color: '#536653',
                                            marginBottom: '6px',
                                        }}
                                    >
                                        О себе:
                                    </div>
                                    <p style={{ margin: 0, fontSize: '14px', color: '#2b3a2b', lineHeight: 1.5 }}>
                                        {profile.user.bio
                                            ? profile.user.bio
                                            : 'Пользователь пока ничего не написал о себе.'}
                                    </p>
                                </div>
                            )}
                        </section>

                        {/* Раздел отзывов и опечаток на конспекты автора */}
                        <section
                            style={{
                                backgroundColor: '#ffffff',
                                borderRadius: '16px',
                                padding: '24px',
                                border: '1px solid #e2ead7',
                            }}
                        >
                            <h3 style={{ margin: '0 0 14px', fontSize: '18px' }}>
                                Отзывы и замечания к вашим конспектам ({profile.reviews.length})
                            </h3>

                            {profile.reviews.length === 0 ? (
                                <div style={{ color: '#6c7c6c', fontSize: '14px' }}>
                                    Пока никто не оставлял сообщений об опечатках или жалоб на ваши материалы.
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                    {profile.reviews.map((rev) => (
                                        <div
                                            key={rev.id}
                                            style={{
                                                padding: '12px 14px',
                                                borderRadius: '10px',
                                                backgroundColor: rev.type === 'report' ? '#fef2f2' : '#fffbeb',
                                                border: `1px solid ${rev.type === 'report' ? '#fecaca' : '#fde68a'}`,
                                            }}
                                        >
                                            <div
                                                style={{
                                                    display: 'flex',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    flexWrap: 'wrap',
                                                    gap: '8px',
                                                    fontSize: '12px',
                                                    marginBottom: '6px',
                                                    color: '#555555',
                                                }}
                                            >
                        <span style={{ wordBreak: 'break-word' }}>
                          {rev.type === 'report' ? '🚩 Жалоба' : '✏️ Опечатка'} · Файл:{' '}
                            <strong>{decodeFileName(rev.materialName)}</strong>
                        </span>
                                                <span style={{ fontWeight: 600, color: '#374151', flexShrink: 0 }}>
                          От: {rev.authorName}
                        </span>
                                            </div>
                                            <div style={{ fontSize: '14px', color: '#1f2937' }}>{rev.text}</div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    </div>
                )}
            </main>
        </div>
    );
};

