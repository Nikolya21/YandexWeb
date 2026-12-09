import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { registerOnServer } from '../mainAuthStorage';
import '../authPage.css';

export const RegisterPage: React.FC = () => {
    const navigate = useNavigate();

    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError(null);

        const trimmedEmail = email.trim();

        if (username.trim().length < 2) {
            setError('Имя должно содержать минимум 2 символа');
            return;
        }
        if (!trimmedEmail.toLowerCase().endsWith('@phystech.edu')) {
            setError('Используйте физтеховскую почту (@phystech.edu)');
            return;
        }
        if (password.length < 6) {
            setError('Пароль должен быть не короче 6 символов');
            return;
        }

        setIsLoading(true);
        try {
            await registerOnServer(username.trim(), trimmedEmail, password);
            navigate('/');
        } catch (err) {
            setError((err as Error).message || 'Ошибка при регистрации');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="auth-wrapper">
            <div className="auth-card">
                <div className="auth-logo">CampusNode</div>
                <h1 className="auth-title">Создание аккаунта</h1>
                <p className="auth-subtitle">
                    Присоединяйтесь к базе знаний вашего курса
                </p>

                {error && <div className="auth-error">{error}</div>}

                <form className="auth-form" onSubmit={handleSubmit} noValidate>
                    <div className="form-group">
                        <label htmlFor="username">Имя и фамилия</label>
                        <input
                            id="username"
                            type="text"
                            placeholder="Например, Петр Петров"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="email">Учебная или личная почта</label>
                        <input
                            id="email"
                            type="email"
                            placeholder="student@phystech.edu"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="password">Пароль</label>
                        <input
                            id="password"
                            type="password"
                            placeholder="Минимум 6 символов"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                    </div>

                    <button type="submit" className="btn-submit" disabled={isLoading}>
                        {isLoading ? 'Регистрация...' : 'Зарегистрироваться'}
                    </button>
                </form>

                <div className="auth-footer">
          <span>
            Уже есть аккаунт? <Link to="/login">Войти</Link>
          </span>
                </div>
            </div>
        </div>
    );
};
