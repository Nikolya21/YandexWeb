import React, { useState } from 'react';
import { StoredAccount, updateProfileOnServer } from '../authPage/mainAuthStorage';

interface OnboardingModalProps {
    user: StoredAccount;
    onComplete: (updatedUser: StoredAccount) => void;
}

const VALID_FACULTIES = ['ВШПИ', 'ФПМИ', 'ФРКТ', 'ФЭФМ', 'ЛФИ', 'ВШБТ', 'ФАКТ', 'ПИШ ФАЛТ', 'КНТ'];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ user, onComplete }) => {
    const [courseInput, setCourseInput] = useState(user.course ? String(user.course) : '');
    const [facultyInput, setFacultyInput] = useState(user.faculty || '');
    const [error, setError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        const parsedCourse = Number(courseInput.trim());
        if (!/^[1-6]$/.test(courseInput.trim())) {
            setError('Укажите курс одной цифрой от 1 до 6.');
            return;
        }

        const matched = VALID_FACULTIES.find(
            (f) => f.toLowerCase() === facultyInput.trim().toLowerCase()
        );
        if (!matched) {
            setError(`Такого факультета нет в списке (${VALID_FACULTIES.join(', ')}).`);
            return;
        }

        setIsSaving(true);
        try {
            const updated = await updateProfileOnServer({
                course: parsedCourse,
                faculty: matched,
                bio: user.bio || '',
            });
            onComplete(updated);
        } catch (err) {
            setError((err as Error).message || 'Ошибка сохранения данных профиля');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div
            style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: 'rgba(20, 32, 20, 0.65)',
                backdropFilter: 'blur(4px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 9999,
                padding: '16px',
            }}
        >
            <div
                style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '18px',
                    padding: '28px',
                    width: '100%',
                    maxWidth: '460px',
                    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.25)',
                    border: '1px solid #d7e6c4',
                }}
            >
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#6b8e23', marginBottom: '6px' }}>
                    ЗАВЕРШЕНИЕ АВТОРИЗАЦИИ
                </div>
                <h2 style={{ margin: '0 0 8px', fontSize: '22px', color: '#1f2e1f' }}>
                    Укажите ваш курс и факультет
                </h2>
                <p style={{ margin: '0 0 20px', fontSize: '14px', color: '#5a6b5a', lineHeight: 1.45 }}>
                    Чтобы продолжить работу с базой знаний МФТИ, заполните учебные данные.
                </p>

                <form onSubmit={handleSubmit}>
                    <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', marginBottom: '16px' }}>
                        {/* Компактное поле под 1 цифру курса */}
                        <div style={{ width: '88px', flexShrink: 0 }}>
                            <label
                                htmlFor="onb-course"
                                style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px', color: '#2b3d2b' }}
                            >
                                Курс
                            </label>
                            <input
                                id="onb-course"
                                type="text"
                                inputMode="numeric"
                                maxLength={1}
                                placeholder="1–6"
                                value={courseInput}
                                onChange={(e) => {
                                    const val = e.target.value.replace(/[^1-6]/g, '');
                                    setCourseInput(val);
                                    if (error) setError(null);
                                }}
                                style={{
                                    width: '100%',
                                    textAlign: 'center',
                                    fontSize: '18px',
                                    fontWeight: 700,
                                    padding: '10px 8px',
                                    borderRadius: '10px',
                                    border: '1px solid #c5d6b0',
                                    boxSizing: 'border-box',
                                }}
                            />
                        </div>

                        {/* Поле ввода названия факультета справа */}
                        <div style={{ flex: 1 }}>
                            <label
                                htmlFor="onb-faculty"
                                style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px', color: '#2b3d2b' }}
                            >
                                Факультет (Физтех-школа)
                            </label>
                            <input
                                id="onb-faculty"
                                type="text"
                                placeholder="Например: ВШПИ или ФПМИ"
                                value={facultyInput}
                                onChange={(e) => {
                                    setFacultyInput(e.target.value);
                                    if (error) setError(null);
                                }}
                                style={{
                                    width: '100%',
                                    fontSize: '15px',
                                    padding: '11px 14px',
                                    borderRadius: '10px',
                                    border: '1px solid #c5d6b0',
                                    boxSizing: 'border-box',
                                }}
                            />
                        </div>
                    </div>

                    <div style={{ fontSize: '12px', color: '#6c7c6c', marginBottom: '14px' }}>
                        Доступные: {VALID_FACULTIES.join(', ')}
                    </div>

                    {error && (
                        <div
                            style={{
                                backgroundColor: '#fdecea',
                                color: '#842029',
                                border: '1px solid #f5c2c7',
                                borderRadius: '10px',
                                padding: '10px 12px',
                                fontSize: '13px',
                                marginBottom: '14px',
                            }}
                        >
                            ⚠️ {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={isSaving}
                        className="btn-create"
                        style={{ width: '100%', padding: '12px', fontSize: '15px' }}
                    >
                        {isSaving ? 'Проверка и сохранение...' : 'Подтвердить и войти'}
                    </button>
                </form>
            </div>
        </div>
    );
};
