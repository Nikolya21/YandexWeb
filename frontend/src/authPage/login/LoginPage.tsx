import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { loginOnServer } from '../mainAuthStorage';
import '../authPage.css';
import './css/loginPage.css';

export const LoginPage: React.FC = () => {
    const navigate = useNavigate();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError(null);

        const trimmedEmail = email.trim();

        if (!trimmedEmail.toLowerCase().endsWith('@phystech.edu')) {
            setError('Используйте физтеховскую почту (@phystech.edu)');
            return;
        }

        if (!password) {
            setError('Введите пароль');
            return;
        }

        setIsLoading(true);
        try {
            await loginOnServer(trimmedEmail, password);
            navigate('/');
        } catch (err) {
            setError((err as Error).message || 'Ошибка при входе в систему');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="auth-wrapper">
            <div className="auth-card">
                <div className="auth-logo">CampusNode</div>
                <h1 className="auth-title">Вход в систему</h1>
                <p className="auth-subtitle">
                    Введите вашу учебную или личную почту и пароль
                </p>

                {error && <div className="auth-error">{error}</div>}

                <form className="auth-form" onSubmit={handleSubmit} noValidate>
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
                        {isLoading ? 'Вход...' : 'Войти'}
                    </button>
                </form>

                <div className="auth-footer">
          <span>
            Еще нет аккаунта? <Link to="/register">Зарегистрироваться</Link>
          </span>
                </div>
            </div>
        </div>
    );
};
